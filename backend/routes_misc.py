from typing import Optional, List, Literal

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field, EmailStr

from core import (db, new_id, now_iso, insert, clean, get_current_user, get_optional_user, notify, audit, get_settings,
                  user_stats, briefs_for, public_user, rate_limit, client_ip, NO_ID, USER_SAFE)
from places import mode as places_mode
from routes_profile import completeness

router = APIRouter(prefix="/api", tags=["misc"])

CATEGORIES = ["Fashion", "Beauty", "Lifestyle", "Food", "Travel", "Fitness", "Wellness", "Technology", "Gaming", "Finance",
              "Education", "Parenting", "Home & Decor", "Automotive", "Sports", "Music", "Comedy", "Photography", "Pets",
              "Sustainability", "Business", "Luxury", "Art & Design", "Entertainment"]
PLATFORMS = ["instagram", "youtube", "tiktok", "x", "linkedin", "facebook", "twitch", "snapchat", "pinterest", "threads", "podcast", "blog"]


@router.get("/public/config")
async def public_config():
    s = await get_settings()
    from payments import configured, key_id
    return {"places_mode": places_mode(), "categories": CATEGORIES, "platforms": PLATFORMS,
            "nca_text": s.get("nca_text"), "nca_version": s.get("nca_version", 1),
            "circumvention_warning_text": s.get("circumvention_warning_text"),
            "disabled_countries": s.get("disabled_countries", []), "default_currency": s.get("default_currency", "INR"),
            "verification_required_checks": s.get("verification_required_checks", {}),
            "payments_enabled": configured(), "razorpay_key_id": key_id() or None}


class ContactIn(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    phone: Optional[str] = Field(default=None, max_length=30)
    role: Literal["brand", "creator", "agency", "other"] = "brand"
    topic: str = Field(default="Something else", max_length=80)
    message: str = Field(min_length=10, max_length=4000)


@router.post("/contact")
async def contact(body: ContactIn, request: Request, user=Depends(get_optional_user)):
    rate_limit(f"contact:{client_ip(request)}", 6, 3600)
    doc = {"id": new_id("tkt"), "user_id": (user or {}).get("id"), "email": body.email, "subject": f"[Contact · {body.role}] {body.topic}",
           "message": f"{body.name} ({body.role}){' · ' + body.phone if body.phone else ''}\n\n{body.message.strip()}",
           "transcript": [], "status": "open", "kind": "contact", "replies": [], "created_at": now_iso()}
    await insert("support_tickets", doc)
    if user:
        await notify(user["id"], "contact_received", "/help")
    return {"ok": True, "ticket_id": doc["id"], "message": f"Thank you, {body.name}. Your {body.role} enquiry about \"{body.topic}\" has been received. We reply to {body.email} within one working day."}


class PreferencesIn(BaseModel):
    theme: Optional[Literal["dark", "light"]] = None
    side: Optional[Literal["brand", "creator"]] = None


@router.patch("/me/preferences")
async def set_preferences(body: PreferencesIn, user=Depends(get_current_user)):
    prefs = {**(user.get("preferences") or {}), **{k: v for k, v in body.model_dump().items() if v is not None}}
    await db.users.update_one({"id": user["id"]}, {"$set": {"preferences": prefs}})
    return prefs


@router.get("/notifications")
async def list_notifications(user=Depends(get_current_user)):
    return clean(await db.notifications.find({"user_id": user["id"]}, NO_ID).sort("created_at", -1).to_list(100))


@router.get("/notifications/unread-count")
async def unread_count(user=Depends(get_current_user)):
    n = await db.notifications.count_documents({"user_id": user["id"], "read": False})
    convs = await db.conversations.find({"participants": user["id"]}, {"_id": 0, "unread": 1}).to_list(500)
    return {"notifications": n, "messages": sum((c.get("unread") or {}).get(user["id"], 0) for c in convs)}


@router.post("/notifications/{nid}/read")
async def read_notification(nid: str, user=Depends(get_current_user)):
    await db.notifications.update_one({"id": nid, "user_id": user["id"]}, {"$set": {"read": True}})
    return {"ok": True}


@router.post("/notifications/read-all")
async def read_all(user=Depends(get_current_user)):
    await db.notifications.update_many({"user_id": user["id"], "read": False}, {"$set": {"read": True}})
    return {"ok": True}


class VerificationIn(BaseModel):
    type: Literal["identity", "business", "social"]
    details: dict


@router.post("/verification/requests")
async def submit_verification(body: VerificationIn, request: Request, user=Depends(get_current_user)):
    if user.get("role") not in ("brand", "creator", "agency"):
        raise HTTPException(403, "Not available for your role")
    if await db.verification_requests.find_one({"user_id": user["id"], "type": body.type, "status": "pending"}):
        raise HTTPException(400, "You already have a pending request for this check")
    allowed = {"full_name", "document_type", "document_reference", "business_name", "registration_number", "tax_id",
               "website", "social_account_id", "profile_url", "notes", "country"}
    details = {k: str(v).strip()[:500] for k, v in body.details.items() if k in allowed and str(v).strip()}
    if not details:
        raise HTTPException(422, "Please provide verification details")
    doc = {"id": new_id("ver"), "user_id": user["id"], "role": user["role"], "type": body.type, "details": details,
           "status": "pending", "created_at": now_iso()}
    await insert("verification_requests", doc)
    ver = dict(user.get("verification") or {})
    ver[body.type] = "pending"
    await db.users.update_one({"id": user["id"]}, {"$set": {"verification": ver}})
    await audit(user, "verification.submit", "verification_request", doc["id"], {"type": body.type}, request)
    return clean(doc)


@router.get("/verification/mine")
async def my_verification(user=Depends(get_current_user)):
    s = await get_settings()
    reqs = await db.verification_requests.find({"user_id": user["id"]}, NO_ID).sort("created_at", -1).to_list(50)
    return clean({"requests": reqs, "required": (s.get("verification_required_checks") or {}).get(user.get("role"), []),
                  "verified": user.get("verified", False), "status": user.get("verification", {})})


class TicketIn(BaseModel):
    subject: str = Field(min_length=3, max_length=160)
    message: str = Field(min_length=5, max_length=4000)
    email: Optional[EmailStr] = None
    transcript: List[dict] = []


@router.post("/support/tickets")
async def create_ticket(body: TicketIn, request: Request, user=Depends(get_optional_user)):
    rate_limit(f"ticket:{client_ip(request)}", 10, 3600)
    if not user and not body.email:
        raise HTTPException(422, "Please provide your email so we can reply")
    doc = {"id": new_id("tkt"), "user_id": (user or {}).get("id"), "email": (user or {}).get("email") or body.email,
           "subject": body.subject.strip(), "message": body.message.strip(),
           "transcript": [{"role": str(m.get("role"))[:20], "content": str(m.get("content"))[:1500]} for m in body.transcript[-12:]],
           "status": "escalated" if body.transcript else "open", "replies": [], "created_at": now_iso()}
    await insert("support_tickets", doc)
    return clean(doc)


@router.get("/support/tickets/mine")
async def my_tickets(user=Depends(get_current_user)):
    return clean(await db.support_tickets.find({"user_id": user["id"]}, NO_ID).sort("created_at", -1).to_list(100))


@router.get("/blog")
async def blog_list():
    return clean(await db.blog_posts.find({"published": True}, {"_id": 0, "body": 0}).sort("created_at", -1).to_list(100))


@router.get("/blog/{slug}")
async def blog_post(slug: str):
    post = await db.blog_posts.find_one({"slug": slug, "published": True}, NO_ID)
    if not post:
        raise HTTPException(404, "Post not found")
    return clean(post)


@router.get("/dashboard/summary")
async def dashboard_summary(user=Depends(get_current_user)):
    uid = user["id"]
    either = {"$or": [{"brand_id": uid}, {"creator_id": uid}, {"managed_by": uid}]}
    cols = await db.collaborations.find({**either, "status": {"$in": ["active", "disputed"]}}, NO_ID).to_list(200)
    upcoming = sorted([{"title": m["title"], "collab": c["title"], "due_date": m["due_date"], "link": f"/app/collaborations/{c['id']}"}
                       for c in cols for m in c["milestones"] if m.get("due_date") and m["status"] != "approved"],
                      key=lambda x: x["due_date"])[:5]
    return {
        "campaigns_active": await db.campaigns.count_documents({"$or": [{"owner_id": uid}, {"managed_by": uid}], "status": "active"}),
        "campaigns_total": await db.campaigns.count_documents({"$or": [{"owner_id": uid}, {"managed_by": uid}]}),
        "invitations_pending": await db.invitations.count_documents({"to_user_id": uid, "status": "pending"}),
        "invitations_sent_pending": await db.invitations.count_documents({"from_user_id": uid, "status": "pending"}),
        "negotiations_open": await db.negotiations.count_documents({**either, "status": "open"}),
        "collaborations_active": len([c for c in cols if c["status"] == "active"]),
        "approvals_pending": await db.collaborations.count_documents({"brand_id": uid, "submissions.status": "pending_review"}),
        "unread_notifications": await db.notifications.count_documents({"user_id": uid, "read": False}),
        "upcoming": upcoming, "completeness": completeness(user), "stats": await user_stats(uid),
        "verified": user.get("verified", False), "verification": user.get("verification", {}),
    }


class AgencyLinkIn(BaseModel):
    email: EmailStr
    permissions: List[Literal["view", "manage_campaigns", "negotiate"]] = ["view"]


@router.post("/agency/links")
async def agency_invite(body: AgencyLinkIn, request: Request, user=Depends(get_current_user)):
    if user.get("role") != "agency":
        raise HTTPException(403, "Only agencies can add clients")
    member = await db.users.find_one({"email": body.email.lower()}, USER_SAFE)
    if not member or member.get("role") not in ("brand", "creator"):
        raise HTTPException(404, "No brand or creator account found with this email")
    if await db.agency_links.find_one({"agency_id": user["id"], "member_id": member["id"], "status": {"$in": ["pending", "active"]}}):
        raise HTTPException(400, "This account is already linked or invited")
    perms = sorted(set(body.permissions) | {"view"})
    link = {"id": new_id("agl"), "agency_id": user["id"], "agency_name": user.get("name"), "member_id": member["id"],
            "member_role": member["role"], "permissions": perms, "status": "pending", "created_at": now_iso()}
    await insert("agency_links", link)
    await notify(member["id"], "agency_request", "/app/settings", agency=user.get("name"))
    await audit(user, "agency.link_request", "agency_link", link["id"], {"member": member["id"], "permissions": perms}, request)
    return clean(link)


@router.get("/agency/links")
async def agency_links(user=Depends(get_current_user)):
    field = "agency_id" if user.get("role") == "agency" else "member_id"
    links = await db.agency_links.find({field: user["id"], "status": {"$in": ["pending", "active"]}}, NO_ID).to_list(200)
    people = await briefs_for([lk["member_id"] for lk in links] + [lk["agency_id"] for lk in links])
    for lk in links:
        lk["member"], lk["agency"] = people.get(lk["member_id"]), people.get(lk["agency_id"])
    return clean(links)


class LinkRespondIn(BaseModel):
    action: Literal["accept", "decline", "revoke"]


@router.post("/agency/links/{lid}/respond")
async def agency_respond(lid: str, body: LinkRespondIn, request: Request, user=Depends(get_current_user)):
    link = await db.agency_links.find_one({"id": lid}, NO_ID)
    if not link or user["id"] not in (link["member_id"], link["agency_id"]):
        raise HTTPException(404, "Link not found")
    if body.action in ("accept", "decline") and (user["id"] != link["member_id"] or link["status"] != "pending"):
        raise HTTPException(400, "Only the invited account can respond to a pending request")
    status = {"accept": "active", "decline": "declined", "revoke": "revoked"}[body.action]
    await db.agency_links.update_one({"id": lid}, {"$set": {"status": status, "updated_at": now_iso()}})
    await audit(user, f"agency.link_{body.action}", "agency_link", lid, request=request)
    return {"status": status}


@router.get("/agency/overview")
async def agency_overview(user=Depends(get_current_user)):
    if user.get("role") != "agency":
        raise HTTPException(403, "Agency only")
    links = await db.agency_links.find({"agency_id": user["id"], "status": "active"}, NO_ID).to_list(200)
    ids = [lk["member_id"] for lk in links]
    members = await db.users.find({"id": {"$in": ids}}, USER_SAFE).to_list(200)
    out = []
    for m in members:
        link = next(lk for lk in links if lk["member_id"] == m["id"])
        out.append({**public_user(m), "permissions": link["permissions"], "link_id": link["id"], "stats": await user_stats(m["id"]),
                    "campaigns_active": await db.campaigns.count_documents({"owner_id": m["id"], "status": "active"}),
                    "collaborations_active": await db.collaborations.count_documents(
                        {"$or": [{"brand_id": m["id"]}, {"creator_id": m["id"]}], "status": "active"})})
    campaigns = await db.campaigns.find({"$or": [{"owner_id": {"$in": ids}}, {"managed_by": user["id"]}]},
                                        {"_id": 0, "geo_points": 0}).sort("created_at", -1).to_list(300)
    owners = await briefs_for([c["owner_id"] for c in campaigns])
    for c in campaigns:
        c["owner"] = owners.get(c["owner_id"])
    return clean({"members": out, "campaigns": campaigns})
