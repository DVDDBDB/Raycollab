import json
import re
from typing import Optional, List, Literal
from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field

from core import (db, new_id, now, now_iso, insert, clean, admin_only, audit, notify, get_settings, user_stats,
                  briefs_for, NO_ID, USER_SAFE)
from routes_ai import risk_scan_user

router = APIRouter(prefix="/api/admin", tags=["admin"])


@router.get("/stats")
async def stats(admin=Depends(admin_only)):
    users = {r["_id"]: r["n"] async for r in db.users.aggregate([{"$group": {"_id": "$role", "n": {"$sum": 1}}}])}
    cols = {r["_id"]: r["n"] async for r in db.collaborations.aggregate([{"$group": {"_id": "$status", "n": {"$sum": 1}}}])}
    since = (now() - timedelta(days=30)).isoformat()
    ai_cost = [r async for r in db.ai_usage.aggregate([{"$match": {"created_at": {"$gte": since}}},
                                                        {"$group": {"_id": None, "cost": {"$sum": "$est_cost_usd"}, "calls": {"$sum": 1}}}])]
    signups = []
    for d in range(13, -1, -1):
        day = (now() - timedelta(days=d)).date().isoformat()
        signups.append({"day": day, "count": await db.users.count_documents({"created_at": {"$regex": f"^{day}"}})})
    return {
        "users": users, "collaborations": cols,
        "campaigns_active": await db.campaigns.count_documents({"status": "active"}),
        "campaigns_pending": await db.campaigns.count_documents({"status": "pending_review"}),
        "negotiations_open": await db.negotiations.count_documents({"status": "open"}),
        "verification_pending": await db.verification_requests.count_documents({"status": "pending"}),
        "disputes_open": await db.disputes.count_documents({"status": {"$in": ["open", "under_review"]}}),
        "flags_open": await db.flags.count_documents({"status": "open"}),
        "reviews_pending": await db.reviews.count_documents({"status": "pending_moderation"}),
        "tickets_open": await db.support_tickets.count_documents({"status": {"$in": ["open", "escalated"]}}),
        "appeals_open": await db.appeals.count_documents({"status": "open"}),
        "ai_30d": ai_cost[0] if ai_cost else {"cost": 0, "calls": 0}, "signups": signups,
    }


@router.get("/users")
async def list_users(role: Optional[str] = None, q: Optional[str] = None, status: Optional[str] = None,
                     skip: int = 0, admin=Depends(admin_only)):
    query = {}
    if role:
        query["role"] = role
    if status:
        query["status"] = status
    if q:
        rx = {"$regex": re.escape(q), "$options": "i"}
        query["$or"] = [{"name": rx}, {"email": rx}, {"location.city": rx}]
    total = await db.users.count_documents(query)
    items = await db.users.find(query, {**USER_SAFE, "geo_points": 0}).sort("created_at", -1).skip(skip).limit(50).to_list(50)
    return {"items": clean(items), "total": total}


@router.get("/users/{uid}")
async def user_detail(uid: str, admin=Depends(admin_only)):
    u = await db.users.find_one({"id": uid}, {**USER_SAFE, "geo_points": 0})
    if not u:
        raise HTTPException(404, "User not found")
    return clean({"user": u, "stats": await user_stats(uid),
                  "flags": await db.flags.find({"user_id": uid}, NO_ID).sort("created_at", -1).to_list(50),
                  "verification": await db.verification_requests.find({"user_id": uid}, NO_ID).to_list(20),
                  "campaigns": await db.campaigns.count_documents({"owner_id": uid})})


class UserStatusIn(BaseModel):
    status: Literal["active", "suspended"]
    reason: str = Field(default="", max_length=500)


@router.post("/users/{uid}/status")
async def set_user_status(uid: str, body: UserStatusIn, request: Request, admin=Depends(admin_only)):
    if uid == admin["id"]:
        raise HTTPException(400, "You cannot change your own status")
    await db.users.update_one({"id": uid}, {"$set": {"status": body.status}})
    if body.status == "suspended":
        await db.user_sessions.delete_many({"user_id": uid})
    await audit(admin, f"user.{body.status}", "user", uid, {"reason": body.reason}, request)
    return {"ok": True}


class VerifiedIn(BaseModel):
    verified: bool
    reason: str = Field(min_length=3, max_length=500)


@router.post("/users/{uid}/verified")
async def set_verified(uid: str, body: VerifiedIn, request: Request, admin=Depends(admin_only)):
    await db.users.update_one({"id": uid}, {"$set": {"verified": body.verified, "verified_override": True}})
    await audit(admin, "user.verified_override", "user", uid, body.model_dump(), request)
    return {"ok": True}


@router.post("/risk-scan/{uid}")
async def risk_scan(uid: str, request: Request, admin=Depends(admin_only)):
    u = await db.users.find_one({"id": uid}, USER_SAFE)
    if not u:
        raise HTTPException(404, "User not found")
    result = await risk_scan_user(u, admin)
    await audit(admin, "user.risk_scan", "user", uid, {"risk_level": result.get("risk_level")}, request)
    return result


@router.get("/verification")
async def verification_queue(status: str = "pending", admin=Depends(admin_only)):
    items = await db.verification_requests.find({"status": status}, NO_ID).sort("created_at", 1).to_list(300)
    people = await briefs_for([i["user_id"] for i in items])
    for i in items:
        i["user"] = people.get(i["user_id"])
    return clean(items)


class DecideIn(BaseModel):
    decision: Literal["approved", "rejected"]
    notes: str = Field(default="", max_length=1000)


@router.post("/verification/{vid}/decide")
async def decide_verification(vid: str, body: DecideIn, request: Request, admin=Depends(admin_only)):
    req = await db.verification_requests.find_one({"id": vid}, NO_ID)
    if not req or req["status"] != "pending":
        raise HTTPException(400, "Request is not pending")
    await db.verification_requests.update_one({"id": vid}, {"$set": {"status": body.decision, "notes": body.notes,
                                                                      "reviewer_id": admin["id"], "decided_at": now_iso()}})
    user = await db.users.find_one({"id": req["user_id"]}, USER_SAFE)
    ver = dict(user.get("verification") or {})
    ver[req["type"]] = body.decision
    sets = {"verification": ver}
    if req["type"] == "social" and body.decision == "approved" and req["details"].get("social_account_id"):
        profile = dict(user.get("profile") or {})
        for a in profile.get("social_accounts", []):
            if a["id"] == req["details"]["social_account_id"]:
                a["source"] = "admin_verified"
        sets["profile"] = profile
    settings = await get_settings()
    required = (settings.get("verification_required_checks") or {}).get(user["role"], [])
    if not user.get("verified_override"):
        sets["verified"] = bool(required) and all(ver.get(t) == "approved" for t in required)
    await db.users.update_one({"id": user["id"]}, {"$set": sets})
    await notify(user["id"], "verification_decided", "/app/verification", check=req["type"], decision=body.decision)
    await audit(admin, f"verification.{body.decision}", "verification_request", vid, {"type": req["type"]}, request)
    return {"ok": True, "verified": sets.get("verified", user.get("verified"))}


@router.get("/campaigns")
async def admin_campaigns(status: Optional[str] = None, admin=Depends(admin_only)):
    q = {"status": status} if status else {}
    items = await db.campaigns.find(q, {"_id": 0, "geo_points": 0}).sort("created_at", -1).to_list(300)
    owners = await briefs_for([c["owner_id"] for c in items])
    for c in items:
        c["owner"] = owners.get(c["owner_id"])
    return clean(items)


class ModerateIn(BaseModel):
    action: Literal["approve", "reject", "pause"]
    notes: str = Field(default="", max_length=1000)


@router.post("/campaigns/{cid}/moderate")
async def moderate_campaign(cid: str, body: ModerateIn, request: Request, admin=Depends(admin_only)):
    c = await db.campaigns.find_one({"id": cid}, NO_ID)
    if not c:
        raise HTTPException(404, "Campaign not found")
    status = {"approve": "active", "reject": "rejected", "pause": "paused"}[body.action]
    await db.campaigns.update_one({"id": cid}, {"$set": {"status": status, "moderation": {"action": body.action, "notes": body.notes,
                                                                                         "by": admin["id"], "at": now_iso()}}})
    await notify(c["owner_id"], "campaign_status", f"/app/campaigns/{cid}", campaign=c["title"], status=status)
    await audit(admin, f"campaign.moderate.{body.action}", "campaign", cid, {"notes": body.notes}, request)
    return {"status": status}


@router.get("/reviews")
async def admin_reviews(status: str = "pending_moderation", admin=Depends(admin_only)):
    items = await db.reviews.find({"status": status}, NO_ID).sort("created_at", -1).to_list(300)
    people = await briefs_for([r["reviewer_id"] for r in items] + [r["reviewee_id"] for r in items])
    for r in items:
        r["reviewer"], r["reviewee"] = people.get(r["reviewer_id"]), people.get(r["reviewee_id"])
    return clean(items)


class ReviewModIn(BaseModel):
    action: Literal["publish", "hide"]
    notes: str = Field(default="", max_length=500)


@router.post("/reviews/{rid}/moderate")
async def moderate_review(rid: str, body: ReviewModIn, request: Request, admin=Depends(admin_only)):
    status = "published" if body.action == "publish" else "hidden"
    await db.reviews.update_one({"id": rid}, {"$set": {"status": status, "moderated_by": admin["id"], "moderated_at": now_iso()}})
    await db.flags.update_many({"target_id": rid, "status": "open"}, {"$set": {"status": "resolved", "resolution": body.action}})
    await audit(admin, f"review.{body.action}", "review", rid, {"notes": body.notes}, request)
    return {"status": status}


@router.get("/disputes")
async def admin_disputes(admin=Depends(admin_only)):
    items = await db.disputes.find({}, NO_ID).sort("created_at", -1).to_list(300)
    people = await briefs_for([d["brand_id"] for d in items] + [d["creator_id"] for d in items])
    for d in items:
        d["brand"], d["creator"] = people.get(d["brand_id"]), people.get(d["creator_id"])
    return clean(items)


class DisputeResolveIn(BaseModel):
    status: Literal["under_review", "resolved", "rejected"]
    resolution: str = Field(default="", max_length=2000)
    collaboration_action: Literal["none", "resume", "cancel", "complete"] = "none"


@router.post("/disputes/{did}/resolve")
async def resolve_dispute(did: str, body: DisputeResolveIn, request: Request, admin=Depends(admin_only)):
    d = await db.disputes.find_one({"id": did}, NO_ID)
    if not d:
        raise HTTPException(404, "Dispute not found")
    await db.disputes.update_one({"id": did}, {"$set": {"status": body.status, "resolution": body.resolution,
                                                         "resolved_by": admin["id"], "updated_at": now_iso()}})
    target = {"resume": "active", "cancel": "cancelled", "complete": "completed"}.get(body.collaboration_action)
    if target:
        sets = {"status": target}
        if target == "completed":
            sets["completed_at"] = now_iso()
        await db.collaborations.update_one({"id": d["collaboration_id"]}, {"$set": sets})
    if body.status != "under_review":
        for uid in (d["brand_id"], d["creator_id"]):
            await notify(uid, "dispute_resolved", f"/app/collaborations/{d['collaboration_id']}", campaign=d["collaboration_title"])
    await audit(admin, f"dispute.{body.status}", "dispute", did, body.model_dump(), request)
    return {"ok": True}


@router.post("/disputes/{did}/ai-summary")
async def dispute_ai_summary(did: str, admin=Depends(admin_only)):
    d = await db.disputes.find_one({"id": did}, NO_ID)
    if not d:
        raise HTTPException(404, "Dispute not found")
    col = await db.collaborations.find_one({"id": d["collaboration_id"]}, NO_ID) or {}
    msgs = []
    if col.get("conversation_id"):
        msgs = await db.messages.find({"conversation_id": col["conversation_id"]}, NO_ID).sort("created_at", -1).to_list(40)
    facts = {"dispute": {k: d.get(k) for k in ("reason", "description", "opened_by_side", "created_at", "status")},
             "collaboration": {k: col.get(k) for k in ("title", "amount", "currency", "deadline", "deliverables", "payment_status", "created_at")},
             "milestones": [{k: m.get(k) for k in ("title", "status", "due_date", "approved_at")} for m in col.get("milestones", [])],
             "submissions": [{k: s.get(k) for k in ("milestone_title", "status", "feedback", "created_at")} for s in col.get("submissions", [])],
             "recent_chat": [{"side": "brand" if m["sender_id"] == col.get("brand_id") else "creator", "text": m["text"][:300], "at": m["created_at"]} for m in reversed(msgs)]}
    from ai import ai_text
    text = await ai_text("dispute_summary", admin, f"Dispute facts:\n{json.dumps(facts, default=str)}\n\nWrite the neutral summary in markdown.")
    await db.disputes.update_one({"id": did}, {"$set": {"ai_summary": {"text": text, "generated_at": now_iso()}}})
    return {"text": text}


@router.get("/flags")
async def admin_flags(status: str = "open", type: Optional[str] = None, admin=Depends(admin_only)):
    q = {"status": status}
    if type:
        q["type"] = type
    items = await db.flags.find(q, NO_ID).sort("created_at", -1).to_list(300)
    people = await briefs_for([f["user_id"] for f in items])
    for f in items:
        f["user"] = people.get(f["user_id"])
    return clean(items)


class FlagDecideIn(BaseModel):
    action: Literal["dismiss", "confirm", "release"]
    notes: str = Field(default="", max_length=1000)


async def _release_message(flag):
    if flag.get("source") == "message":
        m = await db.messages.find_one({"id": flag["target_id"]}, NO_ID)
        if m and m.get("original_text"):
            await db.messages.update_one({"id": m["id"]}, {"$set": {"text": m["original_text"], "status": "delivered",
                                                                     "released_by_admin": True}})


@router.post("/flags/{fid}/decide")
async def decide_flag(fid: str, body: FlagDecideIn, request: Request, admin=Depends(admin_only)):
    flag = await db.flags.find_one({"id": fid}, NO_ID)
    if not flag:
        raise HTTPException(404, "Flag not found")
    status = {"dismiss": "dismissed", "confirm": "confirmed", "release": "released"}[body.action]
    if body.action == "release":
        await _release_message(flag)
    if body.action == "confirm":
        await notify(flag["user_id"], "flag_warning", "/app/settings", type=flag["type"])
    await db.flags.update_one({"id": fid}, {"$set": {"status": status, "notes": body.notes, "decided_by": admin["id"], "decided_at": now_iso()}})
    await audit(admin, f"flag.{body.action}", "flag", fid, {"notes": body.notes}, request)
    return {"status": status}


@router.get("/reports")
async def admin_reports(status: str = "open", admin=Depends(admin_only)):
    items = await db.reports.find({"status": status}, NO_ID).sort("created_at", -1).to_list(300)
    people = await briefs_for([r["reporter_id"] for r in items])
    for r in items:
        r["reporter"] = people.get(r["reporter_id"])
    return clean(items)


class SimpleDecideIn(BaseModel):
    action: str = Field(min_length=3, max_length=20)
    notes: str = Field(default="", max_length=1000)


@router.post("/reports/{rid}/decide")
async def decide_report(rid: str, body: SimpleDecideIn, request: Request, admin=Depends(admin_only)):
    if body.action not in ("dismissed", "actioned"):
        raise HTTPException(422, "Invalid action")
    await db.reports.update_one({"id": rid}, {"$set": {"status": body.action, "notes": body.notes, "decided_at": now_iso()}})
    await audit(admin, f"report.{body.action}", "report", rid, {"notes": body.notes}, request)
    return {"ok": True}


@router.get("/appeals")
async def admin_appeals(status: str = "open", admin=Depends(admin_only)):
    items = await db.appeals.find({"status": status}, NO_ID).sort("created_at", -1).to_list(300)
    flags = {f["id"]: f for f in await db.flags.find({"id": {"$in": [a["flag_id"] for a in items]}}, NO_ID).to_list(300)}
    people = await briefs_for([a["user_id"] for a in items])
    for a in items:
        a["flag"], a["user"] = flags.get(a["flag_id"]), people.get(a["user_id"])
    return clean(items)


@router.post("/appeals/{aid}/decide")
async def decide_appeal(aid: str, body: SimpleDecideIn, request: Request, admin=Depends(admin_only)):
    if body.action not in ("upheld", "rejected"):
        raise HTTPException(422, "Invalid action")
    appeal = await db.appeals.find_one({"id": aid}, NO_ID)
    if not appeal:
        raise HTTPException(404, "Appeal not found")
    await db.appeals.update_one({"id": aid}, {"$set": {"status": body.action, "notes": body.notes, "decided_at": now_iso()}})
    if body.action == "upheld":
        flag = await db.flags.find_one({"id": appeal["flag_id"]}, NO_ID)
        await _release_message(flag)
        await db.flags.update_one({"id": appeal["flag_id"]}, {"$set": {"status": "overturned"}})
        await db.users.update_one({"id": appeal["user_id"], "warnings": {"$gt": 0}}, {"$inc": {"warnings": -1}})
    await audit(admin, f"appeal.{body.action}", "appeal", aid, {"notes": body.notes}, request)
    return {"ok": True}


@router.get("/ai/features")
async def ai_features(admin=Depends(admin_only)):
    return clean(await db.ai_features.find({}, NO_ID).to_list(50))


class FeatureIn(BaseModel):
    enabled: bool
    provider: Literal["openai", "anthropic", "gemini"]
    model: str = Field(min_length=2, max_length=60)
    system_prompt: str = Field(min_length=10, max_length=4000)
    daily_limit_per_user: int = Field(ge=0, le=10000)
    input_cost_per_m: float = Field(ge=0)
    output_cost_per_m: float = Field(ge=0)


@router.put("/ai/features/{key}")
async def update_feature(key: str, body: FeatureIn, request: Request, admin=Depends(admin_only)):
    old = await db.ai_features.find_one({"key": key}, NO_ID)
    if not old:
        raise HTTPException(404, "Feature not found")
    await insert("ai_feature_history", {"id": new_id("aih"), "key": key, "previous": old, "changed_by": admin["id"], "at": now_iso()})
    await db.ai_features.update_one({"key": key}, {"$set": {**body.model_dump(), "updated_at": now_iso()}})
    await audit(admin, "ai.feature.update", "ai_feature", key, {"model": body.model, "enabled": body.enabled}, request)
    return {"ok": True}


@router.get("/ai/usage")
async def ai_usage(days: int = 30, admin=Depends(admin_only)):
    since = (now() - timedelta(days=days)).isoformat()
    rows = [r async for r in db.ai_usage.aggregate([
        {"$match": {"created_at": {"$gte": since}}},
        {"$group": {"_id": {"feature": "$feature", "model": "$model"}, "calls": {"$sum": 1},
                    "errors": {"$sum": {"$cond": ["$ok", 0, 1]}}, "tokens_in": {"$sum": "$est_input_tokens"},
                    "tokens_out": {"$sum": "$est_output_tokens"}, "cost": {"$sum": "$est_cost_usd"}}},
        {"$sort": {"cost": -1}}])]
    return [{"feature": r["_id"]["feature"], "model": r["_id"]["model"], **{k: v for k, v in r.items() if k != "_id"}} for r in rows]


@router.get("/audit-logs")
async def audit_logs(action: Optional[str] = None, actor: Optional[str] = None, skip: int = 0, admin=Depends(admin_only)):
    q = {}
    if action:
        q["action"] = {"$regex": re.escape(action), "$options": "i"}
    if actor:
        q["actor_email"] = {"$regex": re.escape(actor), "$options": "i"}
    total = await db.audit_logs.count_documents(q)
    items = await db.audit_logs.find(q, NO_ID).sort("created_at", -1).skip(skip).limit(100).to_list(100)
    return {"items": clean(items), "total": total}


SETTINGS_KEYS = {"anti_circumvention_mode", "ai_contact_detection", "circumvention_warning_text", "nca_text",
                 "campaign_moderation_required", "verification_required_checks", "default_commission_pct",
                 "disabled_countries", "support_faq", "compliance_rules", "default_currency"}


@router.get("/settings")
async def get_platform_settings(admin=Depends(admin_only)):
    s = await get_settings()
    history = await db.settings_history.find({}, {"_id": 0, "snapshot": 0}).sort("version", -1).to_list(20)
    return clean({"settings": s, "history": history})


@router.put("/settings")
async def update_settings(body: dict, request: Request, admin=Depends(admin_only)):
    updates = {k: v for k, v in body.items() if k in SETTINGS_KEYS}
    if "anti_circumvention_mode" in updates and updates["anti_circumvention_mode"] not in ("mask", "warn", "block"):
        raise HTTPException(422, "Invalid anti-circumvention mode")
    if "default_commission_pct" in updates:
        pct = float(updates["default_commission_pct"])
        if not 0 <= pct <= 50:
            raise HTTPException(422, "Commission must be between 0 and 50%")
        updates["default_commission_pct"] = pct
    if "disabled_countries" in updates:
        updates["disabled_countries"] = [str(c).upper()[:2] for c in updates["disabled_countries"]]
    current = await get_settings()
    if "nca_text" in updates and updates["nca_text"] != current.get("nca_text"):
        updates["nca_version"] = current.get("nca_version", 1) + 1
    version = current.get("version", 1) + 1
    await insert("settings_history", {"version": current.get("version", 1), "snapshot": current, "replaced_at": now_iso(),
                                      "changed_by": admin["email"], "changed_keys": sorted(updates)})
    await db.platform_settings.update_one({"id": "global"}, {"$set": {**updates, "version": version, "updated_at": now_iso()}})
    await audit(admin, "settings.update", "platform_settings", "global", {"keys": sorted(updates), "version": version}, request)
    return {"ok": True, "version": version}


@router.get("/locations")
async def locations(admin=Depends(admin_only)):
    by_country = [r async for r in db.users.aggregate([
        {"$match": {"location.country_code": {"$exists": True}}},
        {"$group": {"_id": {"cc": "$location.country_code", "country": "$location.country", "role": "$role"}, "n": {"$sum": 1}}}])]
    by_city = [r async for r in db.users.aggregate([
        {"$match": {"location.city": {"$exists": True}}},
        {"$group": {"_id": {"city": "$location.city", "country": "$location.country"}, "n": {"$sum": 1}}},
        {"$sort": {"n": -1}}, {"$limit": 30}])]
    camp_cities = [r async for r in db.campaigns.aggregate([
        {"$unwind": "$target_cities"}, {"$group": {"_id": "$target_cities.city", "n": {"$sum": 1}}}, {"$sort": {"n": -1}}, {"$limit": 20}])]
    countries = {}
    for r in by_country:
        c = countries.setdefault(r["_id"]["cc"], {"country_code": r["_id"]["cc"], "country": r["_id"]["country"], "total": 0})
        c[r["_id"]["role"] or "pending"] = r["n"]
        c["total"] += r["n"]
    return {"countries": sorted(countries.values(), key=lambda x: -x["total"]),
            "cities": [{"city": r["_id"]["city"], "country": r["_id"]["country"], "users": r["n"]} for r in by_city],
            "campaign_target_cities": [{"city": r["_id"], "campaigns": r["n"]} for r in camp_cities]}


@router.get("/notification-templates")
async def templates(admin=Depends(admin_only)):
    return clean(await db.notification_templates.find({}, NO_ID).sort("key", 1).to_list(100))


class TemplateIn(BaseModel):
    title: str = Field(min_length=2, max_length=120)
    body: str = Field(default="", max_length=500)
    enabled: bool = True


@router.put("/notification-templates/{key}")
async def update_template(key: str, body: TemplateIn, request: Request, admin=Depends(admin_only)):
    res = await db.notification_templates.update_one({"key": key}, {"$set": {**body.model_dump(), "updated_at": now_iso()}})
    if not res.matched_count:
        raise HTTPException(404, "Template not found")
    await audit(admin, "template.update", "notification_template", key, request=request)
    return {"ok": True}


class BroadcastIn(BaseModel):
    role: Literal["all", "brand", "creator", "agency"]
    title: str = Field(min_length=2, max_length=120)
    body: str = Field(default="", max_length=500)


@router.post("/notifications/broadcast")
async def broadcast(body: BroadcastIn, request: Request, admin=Depends(admin_only)):
    q = {"status": "active", "role": {"$in": ["brand", "creator", "agency"]} if body.role == "all" else body.role}
    users = await db.users.find(q, {"_id": 0, "id": 1}).to_list(100000)
    docs = [{"id": new_id("ntf"), "user_id": u["id"], "type": "broadcast", "title": body.title, "body": body.body,
             "link": None, "read": False, "created_at": now_iso()} for u in users]
    if docs:
        await db.notifications.insert_many([dict(d) for d in docs])
    await audit(admin, "notification.broadcast", "notification", None, {"role": body.role, "count": len(docs)}, request)
    return {"sent": len(docs)}


@router.get("/support/tickets")
async def admin_tickets(status: Optional[str] = None, admin=Depends(admin_only)):
    q = {"status": status} if status else {}
    return clean(await db.support_tickets.find(q, NO_ID).sort("created_at", -1).to_list(300))


class TicketReplyIn(BaseModel):
    message: str = Field(default="", max_length=3000)
    status: Literal["open", "escalated", "resolved", "closed"]


@router.post("/support/tickets/{tid}/reply")
async def reply_ticket(tid: str, body: TicketReplyIn, request: Request, admin=Depends(admin_only)):
    t = await db.support_tickets.find_one({"id": tid}, NO_ID)
    if not t:
        raise HTTPException(404, "Ticket not found")
    update = {"$set": {"status": body.status, "updated_at": now_iso()}}
    if body.message.strip():
        update["$push"] = {"replies": {"by": "admin", "admin_email": admin["email"], "message": body.message.strip(), "at": now_iso()}}
    await db.support_tickets.update_one({"id": tid}, update)
    if t.get("user_id") and body.message.strip():
        await notify(t["user_id"], "support_reply", "/help", subject=t["subject"])
    await audit(admin, "support.reply", "support_ticket", tid, {"status": body.status}, request)
    return {"ok": True}


class BlogIn(BaseModel):
    title: str = Field(min_length=3, max_length=160)
    excerpt: str = Field(default="", max_length=400)
    body: str = Field(min_length=10, max_length=20000)
    cover_url: Optional[str] = Field(default=None, max_length=1000)
    published: bool = True


def _slugify(t):
    return re.sub(r"[^a-z0-9]+", "-", t.lower()).strip("-")[:80]


@router.get("/blog")
async def admin_blog(admin=Depends(admin_only)):
    return clean(await db.blog_posts.find({}, NO_ID).sort("created_at", -1).to_list(200))


@router.post("/blog")
async def create_post(body: BlogIn, request: Request, admin=Depends(admin_only)):
    slug = _slugify(body.title)
    if await db.blog_posts.find_one({"slug": slug}):
        slug = f"{slug}-{new_id('p')[-4:]}"
    post = {"id": new_id("post"), "slug": slug, **body.model_dump(), "author": "RayCollab Team", "created_at": now_iso()}
    await insert("blog_posts", post)
    await audit(admin, "blog.create", "blog_post", post["id"], request=request)
    return clean(post)


@router.put("/blog/{pid}")
async def update_post(pid: str, body: BlogIn, request: Request, admin=Depends(admin_only)):
    await db.blog_posts.update_one({"id": pid}, {"$set": {**body.model_dump(), "updated_at": now_iso()}})
    await audit(admin, "blog.update", "blog_post", pid, request=request)
    return {"ok": True}


@router.delete("/blog/{pid}")
async def delete_post(pid: str, request: Request, admin=Depends(admin_only)):
    await db.blog_posts.delete_one({"id": pid})
    await audit(admin, "blog.delete", "blog_post", pid, request=request)
    return {"ok": True}


@router.post("/demo/purge")
async def purge_demo(request: Request, admin=Depends(admin_only)):
    ids = [u["id"] for u in await db.users.find({"is_demo": True}, {"_id": 0, "id": 1}).to_list(1000)]
    either = {"$or": [{"brand_id": {"$in": ids}}, {"creator_id": {"$in": ids}}]}
    counts = {
        "users": (await db.users.delete_many({"id": {"$in": ids}})).deleted_count,
        "campaigns": (await db.campaigns.delete_many({"owner_id": {"$in": ids}})).deleted_count,
        "invitations": (await db.invitations.delete_many({"$or": [{"from_user_id": {"$in": ids}}, {"to_user_id": {"$in": ids}}]})).deleted_count,
        "negotiations": (await db.negotiations.delete_many(either)).deleted_count,
        "collaborations": (await db.collaborations.delete_many(either)).deleted_count,
        "agreements": (await db.agreements.delete_many(either)).deleted_count,
        "reviews": (await db.reviews.delete_many({"$or": [{"reviewer_id": {"$in": ids}}, {"reviewee_id": {"$in": ids}}]})).deleted_count,
    }
    convs = [c["id"] for c in await db.conversations.find({"participants": {"$in": ids}}, {"_id": 0, "id": 1}).to_list(10000)]
    await db.messages.delete_many({"conversation_id": {"$in": convs}})
    await db.conversations.delete_many({"id": {"$in": convs}})
    await db.notifications.delete_many({"user_id": {"$in": ids}})
    await db.seed_meta.update_one({"id": "demo_v1"}, {"$set": {"purged_at": now_iso()}}, upsert=True)
    await audit(admin, "demo.purge", "platform", None, counts, request)
    return counts
