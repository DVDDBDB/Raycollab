from typing import Optional, List, Literal

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field

from core import (db, new_id, now_iso, insert, clean, get_current_user, get_optional_user, normalize_location,
                  geo_point, notify, audit, get_settings, briefs_for, NO_ID, USER_SAFE)
from matching import discover_campaigns, discover_users
from moderation import detect_contact, max_severity, mask_text, summarize_types
from routes_profile import discover_params
from routes_deals import create_negotiation

router = APIRouter(prefix="/api", tags=["campaigns"])
BRIEF_KEYS = ("objectives", "target_audience", "key_messages", "dos", "donts", "hashtags", "disclosure")


class CampaignIn(BaseModel):
    title: str = Field(min_length=3, max_length=140)
    description: str = Field(default="", max_length=5000)
    categories: List[str] = []
    platforms: List[str] = []
    deliverables: List[str] = []
    budget_min: Optional[float] = Field(default=None, ge=0)
    budget_max: Optional[float] = Field(default=None, ge=0)
    currency: str = Field(default="USD", min_length=3, max_length=3)
    target_cities: List[dict] = []
    target_countries: List[str] = []
    target_industries: List[str] = []
    remote_ok: bool = True
    start_date: Optional[str] = None
    deadline: Optional[str] = None
    brief: dict = {}
    on_behalf_of: Optional[str] = None


def _strs(items, n=20, size=200):
    return [str(x).strip()[:size] for x in (items or []) if str(x).strip()][:n]


def campaign_fields(body: CampaignIn, owner):
    if body.budget_min is not None and body.budget_max is not None and body.budget_max < body.budget_min:
        raise HTTPException(422, "Maximum budget must be greater than minimum budget")
    cities = [normalize_location(c) for c in body.target_cities[:20] if c]
    brief = {}
    for k in BRIEF_KEYS:
        v = body.brief.get(k)
        brief[k] = _strs(v, 20, 300) if isinstance(v, list) else (str(v or "").strip()[:2000])
    owner_loc = owner.get("location")
    pts = [geo_point(x) for x in cities + ([owner_loc] if owner_loc else [])]
    return {
        "title": body.title.strip(), "description": body.description.strip(),
        "categories": _strs(body.categories, 10, 40), "platforms": _strs(body.platforms, 10, 30),
        "deliverables": _strs(body.deliverables, 20, 200), "budget_min": body.budget_min, "budget_max": body.budget_max,
        "currency": body.currency.upper(), "target_cities": cities,
        "target_countries": [c.upper()[:2] for c in body.target_countries[:30]],
        "target_industries": _strs(body.target_industries, 10, 60), "remote_ok": body.remote_ok,
        "start_date": body.start_date, "deadline": body.deadline, "brief": brief,
        "owner_location": owner_loc, "geo_points": pts, "updated_at": now_iso(),
    }


async def resolve_owner(user, on_behalf_of):
    if user.get("role") == "agency":
        if not on_behalf_of:
            raise HTTPException(422, "Choose the client this campaign is for")
        link = await db.agency_links.find_one({"agency_id": user["id"], "member_id": on_behalf_of, "status": "active"}, NO_ID)
        if not link or "manage_campaigns" not in link.get("permissions", []):
            raise HTTPException(403, "You are not authorized to manage campaigns for this client")
        owner = await db.users.find_one({"id": on_behalf_of}, USER_SAFE)
        return owner, user["id"]
    if user.get("role") in ("brand", "creator"):
        return user, None
    raise HTTPException(403, "Only brands, creators and agencies can create campaigns")


async def load_manageable(cid, user):
    c = await db.campaigns.find_one({"id": cid}, NO_ID)
    if not c:
        raise HTTPException(404, "Campaign not found")
    if c["owner_id"] != user["id"] and c.get("managed_by") != user["id"] and user.get("role") != "admin":
        raise HTTPException(403, "You cannot manage this campaign")
    return c


def campaign_text(c):
    brief = c.get("brief") or {}
    parts = [c.get("title", ""), c.get("description", "")] + [
        " ".join(v) if isinstance(v, list) else str(v) for v in brief.values()]
    return "\n".join(parts)


@router.post("/campaigns")
async def create_campaign(body: CampaignIn, request: Request, user=Depends(get_current_user)):
    owner, managed_by = await resolve_owner(user, body.on_behalf_of)
    doc = {
        "id": new_id("cmp"), "type": "brand_campaign" if owner["role"] == "brand" else "creator_proposal",
        "owner_id": owner["id"], "owner_role": owner["role"], "managed_by": managed_by,
        **campaign_fields(body, owner), "status": "draft", "sponsored": False,
        "stats": {"views": 0, "interests": 0, "invites": 0, "saves": 0}, "moderation": {}, "created_at": now_iso(),
    }
    await insert("campaigns", doc)
    await audit(user, "campaign.create", "campaign", doc["id"], {"title": doc["title"]}, request)
    doc.pop("geo_points", None)
    return clean(doc)


@router.get("/campaigns/mine")
async def my_campaigns(user=Depends(get_current_user)):
    q = {"$or": [{"owner_id": user["id"]}, {"managed_by": user["id"]}]}
    items = await db.campaigns.find(q, {"_id": 0, "geo_points": 0}).sort("created_at", -1).to_list(500)
    for c in items:
        c["pending_responses"] = await db.invitations.count_documents({"campaign_id": c["id"], "status": "pending", "to_user_id": c["owner_id"]})
    return clean(items)


@router.get("/campaigns/{cid}")
async def get_campaign(cid: str, user=Depends(get_optional_user)):
    c = await db.campaigns.find_one({"id": cid}, {"_id": 0, "geo_points": 0})
    if not c:
        raise HTTPException(404, "Campaign not found")
    manage = bool(user) and (c["owner_id"] == user["id"] or c.get("managed_by") == user["id"] or user.get("role") == "admin")
    if c["status"] != "active" and not manage:
        raise HTTPException(404, "Campaign not found")
    if user and not manage:
        res = await db.campaign_views.update_one({"campaign_id": cid, "viewer_id": user["id"]},
                                                 {"$setOnInsert": {"created_at": now_iso()}}, upsert=True)
        if res.upserted_id is not None:
            await db.campaigns.update_one({"id": cid}, {"$inc": {"stats.views": 1}})
    owners = await briefs_for([c["owner_id"]])
    out = {**c, "owner": owners.get(c["owner_id"]), "can_manage": manage}
    if user:
        out["saved"] = bool(await db.saved_campaigns.find_one({"user_id": user["id"], "campaign_id": cid}))
        out["my_invitations"] = clean(await db.invitations.find(
            {"campaign_id": cid, "$or": [{"from_user_id": user["id"]}, {"to_user_id": user["id"]}]}, NO_ID).to_list(20))
    if manage:
        invs = await db.invitations.find({"campaign_id": cid}, NO_ID).sort("created_at", -1).to_list(500)
        people = await briefs_for([i["from_user_id"] for i in invs] + [i["to_user_id"] for i in invs])
        for i in invs:
            i["from_user"], i["to_user"] = people.get(i["from_user_id"]), people.get(i["to_user_id"])
        out["invitations"] = invs
    return clean(out)


@router.put("/campaigns/{cid}")
async def update_campaign(cid: str, body: CampaignIn, request: Request, user=Depends(get_current_user)):
    c = await load_manageable(cid, user)
    if c["status"] == "closed":
        raise HTTPException(400, "Closed campaigns cannot be edited")
    owner = await db.users.find_one({"id": c["owner_id"]}, USER_SAFE)
    fields = campaign_fields(body, owner)
    if c["status"] == "active":
        found = detect_contact(campaign_text(fields))
        if max_severity(found) in ("medium", "high"):
            fields["status"] = "pending_review"
            fields["moderation"] = {"reason": "Contact details or off-platform terms detected: " + ", ".join(summarize_types(found)), "at": now_iso()}
    await db.campaigns.update_one({"id": cid}, {"$set": fields})
    await audit(user, "campaign.update", "campaign", cid, request=request)
    return clean(await db.campaigns.find_one({"id": cid}, {"_id": 0, "geo_points": 0}))


@router.post("/campaigns/{cid}/publish")
async def publish_campaign(cid: str, request: Request, user=Depends(get_current_user)):
    c = await load_manageable(cid, user)
    if c["status"] not in ("draft", "rejected", "paused"):
        raise HTTPException(400, "Only drafts, paused or rejected campaigns can be published")
    settings = await get_settings()
    found = detect_contact(campaign_text(c))
    status, moderation = "active", {}
    if max_severity(found) in ("medium", "high"):
        status = "pending_review"
        moderation = {"reason": "Contact details or off-platform terms detected: " + ", ".join(summarize_types(found)), "at": now_iso()}
        await insert("flags", {"id": new_id("flg"), "type": "contact_sharing", "source": "campaign", "user_id": c["owner_id"],
                               "target_id": cid, "detected": summarize_types(found), "severity": max_severity(found),
                               "excerpt": campaign_text(c)[:400], "status": "open", "created_at": now_iso()})
    elif settings.get("campaign_moderation_required"):
        status, moderation = "pending_review", {"reason": "Awaiting moderation", "at": now_iso()}
    await db.campaigns.update_one({"id": cid}, {"$set": {"status": status, "moderation": moderation, "published_at": now_iso()}})
    await audit(user, "campaign.publish", "campaign", cid, {"status": status}, request)
    return {"status": status, "moderation": moderation}


class StatusIn(BaseModel):
    status: Literal["active", "paused", "closed"]


@router.post("/campaigns/{cid}/status")
async def campaign_status(cid: str, body: StatusIn, request: Request, user=Depends(get_current_user)):
    c = await load_manageable(cid, user)
    allowed = {"active": ["paused"], "paused": ["active", "closed"], "draft": ["closed"], "pending_review": ["closed"],
               "rejected": ["closed"]}
    if body.status not in allowed.get(c["status"], []) and not (c["status"] == "active" and body.status == "closed"):
        raise HTTPException(400, f"Cannot change status from {c['status']} to {body.status}")
    await db.campaigns.update_one({"id": cid}, {"$set": {"status": body.status, "updated_at": now_iso()}})
    await audit(user, "campaign.status", "campaign", cid, {"from": c["status"], "to": body.status}, request)
    return {"status": body.status}


@router.delete("/campaigns/{cid}")
async def delete_campaign(cid: str, request: Request, user=Depends(get_current_user)):
    c = await load_manageable(cid, user)
    if c["status"] != "draft":
        raise HTTPException(400, "Only unpublished drafts can be deleted. Close the campaign instead.")
    await db.campaigns.delete_one({"id": cid})
    await audit(user, "campaign.delete", "campaign", cid, request=request)
    return {"ok": True}


@router.get("/discover/campaigns")
async def discover_campaigns_route(type: Optional[str] = None, p=Depends(discover_params), viewer=Depends(get_optional_user)):
    if not type:
        type = "creator_proposal" if (viewer or {}).get("role") == "brand" else "brand_campaign"
    return await discover_campaigns(viewer, {**p, "type": type})


@router.get("/campaigns/{cid}/matches")
async def campaign_matches(cid: str, user=Depends(get_current_user)):
    c = await load_manageable(cid, user)
    role = "creator" if c["type"] == "brand_campaign" else "brand"
    res = await discover_users(user, role, {"scope": "smart", "limit": 60}, c)
    invited = {i["to_user_id"] for i in await db.invitations.find({"campaign_id": cid}, NO_ID).to_list(1000)}
    invited |= {i["from_user_id"] for i in await db.invitations.find({"campaign_id": cid}, NO_ID).to_list(1000)}
    res["items"] = [x for x in res["items"] if x["id"] not in invited and x["id"] != c["owner_id"]][:12]
    return res


@router.post("/campaigns/{cid}/save")
async def toggle_save(cid: str, user=Depends(get_current_user)):
    existing = await db.saved_campaigns.find_one({"user_id": user["id"], "campaign_id": cid})
    if existing:
        await db.saved_campaigns.delete_one({"user_id": user["id"], "campaign_id": cid})
        await db.campaigns.update_one({"id": cid}, {"$inc": {"stats.saves": -1}})
        return {"saved": False}
    if not await db.campaigns.find_one({"id": cid, "status": "active"}):
        raise HTTPException(404, "Campaign not found")
    await insert("saved_campaigns", {"user_id": user["id"], "campaign_id": cid, "created_at": now_iso()})
    await db.campaigns.update_one({"id": cid}, {"$inc": {"stats.saves": 1}})
    return {"saved": True}


@router.get("/saved-campaigns")
async def saved_campaigns(user=Depends(get_current_user)):
    ids = [s["campaign_id"] for s in await db.saved_campaigns.find({"user_id": user["id"]}, NO_ID).to_list(500)]
    items = await db.campaigns.find({"id": {"$in": ids}}, {"_id": 0, "geo_points": 0}).to_list(500)
    owners = await briefs_for([c["owner_id"] for c in items])
    for c in items:
        c["owner"], c["saved"] = owners.get(c["owner_id"]), True
    return clean(items)


class InviteIn(BaseModel):
    campaign_id: str
    to_user_id: str
    message: str = Field(default="", max_length=2000)
    proposed_fee: Optional[float] = Field(default=None, gt=0)


class InterestIn(BaseModel):
    message: str = Field(default="", max_length=2000)
    proposed_fee: Optional[float] = Field(default=None, gt=0)


def _clean_message(text):
    found = detect_contact(text)
    return (mask_text(text, found), summarize_types(found)) if found else (text, [])


@router.post("/invitations")
async def send_invitation(body: InviteIn, request: Request, user=Depends(get_current_user)):
    c = await load_manageable(body.campaign_id, user)
    if c["status"] != "active":
        raise HTTPException(400, "Publish the campaign before sending invitations")
    target = await db.users.find_one({"id": body.to_user_id}, USER_SAFE)
    want = "creator" if c["type"] == "brand_campaign" else "brand"
    if not target or target.get("role") != want or target.get("status") != "active":
        raise HTTPException(400, f"You can only invite {want}s to this campaign")
    if await db.invitations.find_one({"campaign_id": c["id"], "to_user_id": target["id"], "status": "pending"}):
        raise HTTPException(400, "An invitation is already pending for this user")
    msg, flags = _clean_message(body.message)
    inv = {"id": new_id("inv"), "kind": "invite", "campaign_id": c["id"], "campaign_title": c["title"],
           "campaign_type": c["type"], "from_user_id": c["owner_id"], "sent_by": user["id"], "to_user_id": target["id"],
           "message": msg, "contact_flags": flags, "proposed_fee": body.proposed_fee, "currency": c["currency"],
           "status": "pending", "created_at": now_iso()}
    await insert("invitations", inv)
    await db.campaigns.update_one({"id": c["id"]}, {"$inc": {"stats.invites": 1}})
    await notify(target["id"], "invitation_received", "/app/invitations", campaign=c["title"], sender=user.get("name"))
    await audit(user, "invitation.send", "invitation", inv["id"], {"to": target["id"]}, request)
    return clean(inv)


@router.post("/campaigns/{cid}/interest")
async def express_interest(cid: str, body: InterestIn, user=Depends(get_current_user)):
    c = await db.campaigns.find_one({"id": cid, "status": "active"}, NO_ID)
    if not c:
        raise HTTPException(404, "Campaign not found")
    want = "creator" if c["type"] == "brand_campaign" else "brand"
    if user.get("role") != want:
        raise HTTPException(403, f"Only {want}s can respond to this campaign")
    if await db.invitations.find_one({"campaign_id": cid, "from_user_id": user["id"], "status": "pending"}):
        raise HTTPException(400, "You already expressed interest in this campaign")
    msg, flags = _clean_message(body.message)
    inv = {"id": new_id("inv"), "kind": "interest", "campaign_id": cid, "campaign_title": c["title"],
           "campaign_type": c["type"], "from_user_id": user["id"], "sent_by": user["id"], "to_user_id": c["owner_id"],
           "message": msg, "contact_flags": flags, "proposed_fee": body.proposed_fee, "currency": c["currency"],
           "status": "pending", "created_at": now_iso()}
    await insert("invitations", inv)
    await db.campaigns.update_one({"id": cid}, {"$inc": {"stats.interests": 1}})
    await notify(c["owner_id"], "interest_received", f"/app/campaigns/{cid}", campaign=c["title"], sender=user.get("name"))
    return clean(inv)


@router.get("/invitations")
async def list_invitations(box: Literal["received", "sent"] = "received", kind: Optional[str] = None,
                           user=Depends(get_current_user)):
    field = "to_user_id" if box == "received" else "from_user_id"
    ids = [user["id"]]
    if user.get("role") == "agency":
        ids += [c["owner_id"] for c in await db.campaigns.find({"managed_by": user["id"]}, NO_ID).to_list(500)]
    q = {field: {"$in": ids}}
    if kind:
        q["kind"] = kind
    items = await db.invitations.find(q, NO_ID).sort("created_at", -1).to_list(500)
    people = await briefs_for([i["from_user_id"] for i in items] + [i["to_user_id"] for i in items])
    for i in items:
        i["from_user"], i["to_user"] = people.get(i["from_user_id"]), people.get(i["to_user_id"])
    return clean(items)


class RespondIn(BaseModel):
    action: Literal["accept", "decline"]


@router.post("/invitations/{iid}/respond")
async def respond_invitation(iid: str, body: RespondIn, request: Request, user=Depends(get_current_user)):
    inv = await db.invitations.find_one({"id": iid}, NO_ID)
    if not inv:
        raise HTTPException(404, "Invitation not found")
    c = await db.campaigns.find_one({"id": inv["campaign_id"]}, NO_ID)
    allowed = inv["to_user_id"] == user["id"] or (c and c.get("managed_by") == user["id"] and inv["to_user_id"] == c["owner_id"])
    if not allowed:
        raise HTTPException(403, "You cannot respond to this invitation")
    if inv["status"] != "pending":
        raise HTTPException(400, f"This invitation is already {inv['status']}")
    await db.invitations.update_one({"id": iid}, {"$set": {"status": body.action + "ed" if body.action == "accept" else "declined",
                                                           "responded_at": now_iso()}})
    await audit(user, f"invitation.{body.action}", "invitation", iid, request=request)
    if body.action == "decline":
        await notify(inv["from_user_id"], "invitation_declined", "/app/invitations", campaign=inv["campaign_title"])
        return {"status": "declined"}
    parties = await briefs_for([inv["from_user_id"], inv["to_user_id"]])
    brand_id = next(i for i in (inv["from_user_id"], inv["to_user_id"]) if parties[i]["role"] == "brand")
    creator_id = next(i for i in (inv["from_user_id"], inv["to_user_id"]) if parties[i]["role"] == "creator")
    opener_side = parties[inv["from_user_id"]]["role"]
    neg = await create_negotiation(c, brand_id, creator_id, opener_side, inv["from_user_id"], inv.get("proposed_fee"), inv.get("message", ""))
    await db.invitations.update_one({"id": iid}, {"$set": {"negotiation_id": neg["id"]}})
    await notify(inv["from_user_id"], "invitation_accepted", f"/app/negotiations/{neg['id']}", campaign=inv["campaign_title"])
    return {"status": "accepted", "negotiation_id": neg["id"]}


@router.post("/invitations/{iid}/withdraw")
async def withdraw_invitation(iid: str, user=Depends(get_current_user)):
    inv = await db.invitations.find_one({"id": iid}, NO_ID)
    if not inv or user["id"] not in (inv["from_user_id"], inv.get("sent_by")):
        raise HTTPException(404, "Invitation not found")
    if inv["status"] != "pending":
        raise HTTPException(400, "Only pending invitations can be withdrawn")
    await db.invitations.update_one({"id": iid}, {"$set": {"status": "withdrawn"}})
    return {"status": "withdrawn"}
