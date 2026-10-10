from typing import Optional, List, Literal

from fastapi import APIRouter, Depends, HTTPException, Request, Query
from pydantic import BaseModel, Field

from core import (db, new_id, now_iso, insert, get_current_user, get_optional_user, normalize_location, geo_point,
                  public_user, user_stats, get_settings, clean, USER_SAFE, NO_ID, audit)
from matching import discover_users

router = APIRouter(prefix="/api", tags=["profiles"])

COMMON_FIELDS = {"headline", "bio", "avatar_url", "website", "categories"}
ROLE_FIELDS = {
    "creator": {"platforms", "rate_card", "travel_available", "remote_available", "service_cities",
                "preferred_locations", "audience_locations", "audience_note", "content_formats"},
    "brand": {"company_name", "industry", "company_size", "branches", "budget_range", "remote_ok"},
    "agency": {"company_name", "services", "company_size"},
    "admin": set(),
}
LIMITS = {"headline": 160, "bio": 2000, "website": 300, "audience_note": 500, "company_name": 120,
          "industry": 80, "company_size": 40, "avatar_url": 1000}


def _money(r):
    if not isinstance(r, dict):
        return None
    lo, hi = r.get("min"), r.get("max")
    lo = float(lo) if lo not in (None, "") else None
    hi = float(hi) if hi not in (None, "") else None
    if (lo is not None and lo < 0) or (hi is not None and hi < 0) or (lo is not None and hi is not None and hi < lo):
        raise HTTPException(422, "Please enter a valid min/max range")
    return {"min": lo, "max": hi, "currency": (r.get("currency") or "USD").upper()[:3]}


def clean_profile(role, data):
    allowed = COMMON_FIELDS | ROLE_FIELDS.get(role, set())
    out = {k: v for k, v in (data or {}).items() if k in allowed}
    for k, n in LIMITS.items():
        if k in out and isinstance(out[k], str):
            out[k] = out[k].strip()[:n]
    for k in ("service_cities", "branches"):
        if k in out:
            out[k] = [normalize_location(x) for x in (out[k] or [])[:15] if x]
    for k in ("categories", "platforms", "preferred_locations", "content_formats", "services"):
        if k in out:
            out[k] = [str(x).strip()[:40] for x in (out[k] or []) if str(x).strip()][:15]
    for k in ("rate_card", "budget_range"):
        if k in out:
            out[k] = _money(out[k])
    if "audience_locations" in out:
        out["audience_locations"] = [{"country": str(a.get("country", ""))[:60], "pct": max(0, min(100, float(a.get("pct") or 0)))}
                                     for a in (out["audience_locations"] or [])[:10] if a.get("country")]
    for k in ("travel_available", "remote_available", "remote_ok"):
        if k in out:
            out[k] = bool(out[k])
    return out


def geo_points(location, profile):
    pts = [location] if location else []
    pts += profile.get("service_cities", []) + profile.get("branches", [])
    return [geo_point(p) for p in pts if p]


def completeness(u):
    p = u.get("profile") or {}
    has = lambda k: bool(p.get(k))  # noqa: E731
    checks = {
        "creator": [("Profile photo", bool(u.get("picture") or p.get("avatar_url"))), ("Headline", has("headline")),
                    ("Bio (60+ characters)", len(p.get("bio") or "") >= 60), ("Categories", has("categories")),
                    ("City", bool(u.get("location"))), ("Languages", bool(u.get("languages"))),
                    ("Social account", has("social_accounts")), ("Portfolio item", has("portfolio")),
                    ("Rate card", bool((p.get("rate_card") or {}).get("min")))],
        "brand": [("Logo", bool(u.get("picture") or p.get("avatar_url"))), ("Company name", has("company_name")),
                  ("About", len(p.get("bio") or "") >= 40), ("Industry", has("industry")), ("Website", has("website")),
                  ("City", bool(u.get("location"))), ("Categories", has("categories")),
                  ("Budget range", bool((p.get("budget_range") or {}).get("max")))],
        "agency": [("Logo", bool(u.get("picture") or p.get("avatar_url"))), ("Agency name", has("company_name")),
                   ("About", has("bio")), ("City", bool(u.get("location"))), ("Website", has("website"))],
    }.get(u.get("role"), [])
    done = sum(1 for _, ok in checks if ok)
    return {"percent": round(done * 100 / len(checks)) if checks else 100, "missing": [n for n, ok in checks if not ok]}


class ProfileUpdate(BaseModel):
    name: Optional[str] = Field(default=None, max_length=80)
    picture: Optional[str] = Field(default=None, max_length=1000)
    location: Optional[dict] = None
    languages: Optional[List[str]] = None
    timezone: Optional[str] = Field(default=None, max_length=64)
    profile: Optional[dict] = None
    privacy: Optional[dict] = None


class OnboardingIn(ProfileUpdate):
    role: Optional[Literal["brand", "creator", "agency"]] = None


async def apply_update(user, body: ProfileUpdate, role):
    sets = {}
    if body.name is not None and body.name.strip():
        sets["name"] = body.name.strip()
    if body.picture is not None:
        sets["picture"] = body.picture.strip() or None
    if body.languages is not None:
        sets["languages"] = [x.strip()[:30] for x in body.languages if x.strip()][:10]
    if body.timezone is not None:
        sets["timezone"] = body.timezone
    location = user.get("location")
    if body.location is not None:
        location = normalize_location(body.location)
        settings = await get_settings()
        if location and location["country_code"] in settings.get("disabled_countries", []):
            raise HTTPException(400, "RayCollab is not yet available in this country")
        sets["location"] = location
    profile = dict(user.get("profile") or {})
    if body.profile is not None:
        profile.update(clean_profile(role, body.profile))
        sets["profile"] = profile
    if body.privacy is not None:
        priv = dict(user.get("privacy") or {})
        priv.update({k: bool(v) for k, v in body.privacy.items() if k in ("profile_public", "show_city", "location_detection")})
        sets["privacy"] = priv
    pts = geo_points(location, profile)
    update = {"$set": {**sets, "updated_at": now_iso()}}
    if pts:
        update["$set"]["geo_points"] = pts
    else:
        update["$unset"] = {"geo_points": ""}
    await db.users.update_one({"id": user["id"]}, update)
    fresh = await db.users.find_one({"id": user["id"]}, USER_SAFE)
    return clean(fresh)


@router.post("/onboarding")
async def onboarding(body: OnboardingIn, user=Depends(get_current_user)):
    role = user.get("role") or body.role
    if not role:
        raise HTTPException(422, "Please choose whether you are a brand, creator or agency")
    if not body.location and not user.get("location"):
        raise HTTPException(422, "Please select your city")
    if not user.get("role"):
        await db.users.update_one({"id": user["id"]}, {"$set": {"role": role}})
        user["role"] = role
    updated = await apply_update(user, body, role)
    await db.users.update_one({"id": user["id"]}, {"$set": {"onboarded": True}})
    updated["onboarded"] = True
    return updated


@router.get("/me/profile")
async def my_profile(user=Depends(get_current_user)):
    return {"user": user, "stats": await user_stats(user["id"]), "completeness": completeness(user)}


@router.put("/me/profile")
async def update_profile(body: ProfileUpdate, user=Depends(get_current_user)):
    updated = await apply_update(user, body, user.get("role"))
    return {"user": updated, "completeness": completeness(updated)}


PLATFORMS = ["instagram", "youtube", "tiktok", "x", "linkedin", "facebook", "twitch", "snapchat", "pinterest", "threads", "podcast", "blog", "other"]


class SocialIn(BaseModel):
    platform: Literal[tuple(PLATFORMS)]
    handle: str = Field(min_length=1, max_length=80)
    url: Optional[str] = Field(default=None, max_length=300)
    followers: Optional[int] = Field(default=None, ge=0, le=2_000_000_000)
    avg_engagement_rate: Optional[float] = Field(default=None, ge=0, le=100)


async def _save_profile_list(user, key, items):
    profile = dict(user.get("profile") or {})
    profile[key] = items
    if key == "social_accounts":
        profile["total_followers"] = sum(a.get("followers") or 0 for a in items)
        profile["platforms"] = sorted({a["platform"] for a in items} | set(profile.get("platforms") or []))
    await db.users.update_one({"id": user["id"]}, {"$set": {"profile": profile}})
    return items


@router.post("/me/social-accounts")
async def add_social(body: SocialIn, user=Depends(get_current_user)):
    if user.get("role") != "creator":
        raise HTTPException(403, "Only creators can add social accounts")
    items = list((user.get("profile") or {}).get("social_accounts", []))
    if len(items) >= 12:
        raise HTTPException(400, "You can add up to 12 social accounts")
    items.append({"id": new_id("soc"), **body.model_dump(), "source": "self_reported", "added_at": now_iso()})
    return await _save_profile_list(user, "social_accounts", items)


@router.delete("/me/social-accounts/{sid}")
async def delete_social(sid: str, user=Depends(get_current_user)):
    items = [a for a in (user.get("profile") or {}).get("social_accounts", []) if a["id"] != sid]
    return await _save_profile_list(user, "social_accounts", items)


class PortfolioIn(BaseModel):
    title: str = Field(min_length=1, max_length=120)
    url: Optional[str] = Field(default=None, max_length=500)
    image_url: Optional[str] = Field(default=None, max_length=1000)
    description: str = Field(default="", max_length=1000)
    brand_name: Optional[str] = Field(default=None, max_length=100)
    platform: Optional[str] = Field(default=None, max_length=30)


@router.post("/me/portfolio")
async def add_portfolio(body: PortfolioIn, user=Depends(get_current_user)):
    if user.get("role") not in ("creator", "agency", "brand"):
        raise HTTPException(403, "Not allowed")
    items = list((user.get("profile") or {}).get("portfolio", []))
    if len(items) >= 30:
        raise HTTPException(400, "Portfolio limit reached (30 items)")
    items.insert(0, {"id": new_id("pf"), **body.model_dump(), "added_at": now_iso()})
    return await _save_profile_list(user, "portfolio", items)


@router.delete("/me/portfolio/{pid}")
async def delete_portfolio(pid: str, user=Depends(get_current_user)):
    items = [a for a in (user.get("profile") or {}).get("portfolio", []) if a["id"] != pid]
    return await _save_profile_list(user, "portfolio", items)


@router.get("/users/{uid}/public")
async def public_profile(uid: str, viewer=Depends(get_optional_user)):
    u = await db.users.find_one({"id": uid, "role": {"$in": ["brand", "creator", "agency"]}}, USER_SAFE)
    if not u or u.get("status") != "active" or (u.get("privacy") or {}).get("profile_public") is False:
        raise HTTPException(404, "Profile not found")
    reviews = await db.reviews.find({"reviewee_id": uid, "status": "published"}, NO_ID).sort("created_at", -1).to_list(20)
    reviewer_ids = [r["reviewer_id"] for r in reviews]
    reviewers = {x["id"]: x for x in await db.users.find({"id": {"$in": reviewer_ids}}, {"_id": 0, "id": 1, "name": 1, "role": 1}).to_list(50)}
    for r in reviews:
        r["reviewer"] = reviewers.get(r["reviewer_id"])
    campaigns = await db.campaigns.find({"owner_id": uid, "status": "active"}, {"_id": 0, "geo_points": 0}).to_list(20)
    return {"user": public_user(u), "stats": await user_stats(uid), "reviews": clean(reviews), "campaigns": clean(campaigns)}


def _base_from_query(lat, lng, city, state, country, country_code, place_id):
    if lat is None or lng is None:
        return None
    return {"lat": lat, "lng": lng, "city": city, "state": state, "country": country,
            "country_code": (country_code or "").upper(), "place_id": place_id}


def discover_params(scope: str = "smart", radius_km: float = Query(50, ge=1, le=1000), q: str = None,
                    category: str = None, platform: str = None, verified: bool = False, min_followers: int = None,
                    max_rate: float = None, lat: float = None, lng: float = None, city: str = None, state: str = None,
                    country: str = None, country_code: str = None, place_id: str = None, limit: int = 48,
                    campaign_id: str = None):
    return {"scope": scope, "radius_km": radius_km, "q": q, "category": category, "platform": platform,
            "verified": verified, "min_followers": min_followers, "max_rate": max_rate, "limit": limit,
            "campaign_id": campaign_id,
            "base": _base_from_query(lat, lng, city, state, country, country_code, place_id)}


@router.get("/discover/creators")
async def discover_creators(p=Depends(discover_params), viewer=Depends(get_optional_user)):
    campaign = None
    if p["campaign_id"] and viewer:
        campaign = await db.campaigns.find_one({"id": p["campaign_id"]}, NO_ID)
    return await discover_users(viewer, "creator", p, campaign)


@router.get("/discover/brands")
async def discover_brands(p=Depends(discover_params), viewer=Depends(get_optional_user)):
    campaign = None
    if p["campaign_id"] and viewer:
        campaign = await db.campaigns.find_one({"id": p["campaign_id"]}, NO_ID)
    return await discover_users(viewer, "brand", p, campaign)


class ShortlistIn(BaseModel):
    name: str = Field(min_length=1, max_length=60)


@router.get("/shortlists")
async def list_shortlists(user=Depends(get_current_user)):
    lists = await db.shortlists.find({"owner_id": user["id"]}, NO_ID).sort("created_at", -1).to_list(100)
    ids = {i for sl in lists for i in sl.get("user_ids", [])}
    users = {u["id"]: u for u in await db.users.find({"id": {"$in": list(ids)}}, USER_SAFE).to_list(1000)}
    for sl in lists:
        sl["members"] = [public_user(users[i]) for i in sl.get("user_ids", []) if i in users]
    return clean(lists)


@router.post("/shortlists")
async def create_shortlist(body: ShortlistIn, user=Depends(get_current_user)):
    doc = {"id": new_id("sl"), "owner_id": user["id"], "name": body.name.strip(), "user_ids": [], "created_at": now_iso()}
    await insert("shortlists", doc)
    return doc


@router.post("/shortlists/{sid}/items/{uid}")
async def shortlist_add(sid: str, uid: str, user=Depends(get_current_user)):
    res = await db.shortlists.update_one({"id": sid, "owner_id": user["id"]}, {"$addToSet": {"user_ids": uid}})
    if not res.matched_count:
        raise HTTPException(404, "Shortlist not found")
    return {"ok": True}


@router.delete("/shortlists/{sid}/items/{uid}")
async def shortlist_remove(sid: str, uid: str, user=Depends(get_current_user)):
    await db.shortlists.update_one({"id": sid, "owner_id": user["id"]}, {"$pull": {"user_ids": uid}})
    return {"ok": True}


@router.delete("/shortlists/{sid}")
async def shortlist_delete(sid: str, user=Depends(get_current_user)):
    await db.shortlists.delete_one({"id": sid, "owner_id": user["id"]})
    return {"ok": True}


@router.get("/public/stats")
async def public_stats():
    base = {"onboarded": True, "status": "active"}
    cities = await db.users.distinct("location.city", base)
    return {
        "creators": await db.users.count_documents({**base, "role": "creator"}),
        "brands": await db.users.count_documents({**base, "role": "brand"}),
        "active_campaigns": await db.campaigns.count_documents({"status": "active"}),
        "cities": len([c for c in cities if c]),
        "completed_collaborations": await db.collaborations.count_documents({"status": "completed"}),
    }


@router.delete("/me/account")
async def request_deletion(request: Request, user=Depends(get_current_user)):
    await db.users.update_one({"id": user["id"]}, {"$set": {"deletion_requested_at": now_iso(),
                                                            "privacy.profile_public": False}})
    await audit(user, "account.deletion_requested", "user", user["id"], request=request)
    return {"ok": True, "message": "Deletion requested. Your profile is now hidden and an administrator will process the request."}
