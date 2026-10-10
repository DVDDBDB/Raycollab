from typing import Optional, Literal

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field

from core import (db, new_id, now_iso, insert, clean, get_current_user, notify, get_settings, briefs_for, rate_limit,
                  NO_ID, USER_SAFE)
from moderation import detect_contact, max_severity, mask_text, summarize_types, SUSPICIOUS, MASK_TYPES

router = APIRouter(prefix="/api", tags=["chat"])


async def get_or_create_conversation(participants, campaign_id=None, negotiation_id=None, title=None):
    participants = sorted(set(participants))
    q = {"participants": {"$all": participants, "$size": len(participants)}, "negotiation_id": negotiation_id}
    if not negotiation_id:
        q["campaign_id"] = campaign_id
    existing = await db.conversations.find_one(q, NO_ID)
    if existing:
        return clean(existing)
    conv = {"id": new_id("conv"), "participants": participants, "campaign_id": campaign_id,
            "negotiation_id": negotiation_id, "title": title, "last_message": None, "last_message_at": now_iso(),
            "unread": {p: 0 for p in participants}, "created_at": now_iso()}
    await insert("conversations", conv)
    return conv


async def has_agreement(participants):
    return bool(await db.agreements.find_one({"brand_id": {"$in": participants}, "creator_id": {"$in": participants}}))


async def load_conv(cid, user):
    conv = await db.conversations.find_one({"id": cid}, NO_ID)
    if not conv or (user["id"] not in conv["participants"] and user.get("role") != "admin"):
        raise HTTPException(404, "Conversation not found")
    return clean(conv)


class StartIn(BaseModel):
    user_id: str
    campaign_id: Optional[str] = None


@router.post("/conversations/start")
async def start_conversation(body: StartIn, user=Depends(get_current_user)):
    target = await db.users.find_one({"id": body.user_id}, USER_SAFE)
    roles = {user.get("role"), (target or {}).get("role")}
    if not target or target["id"] == user["id"] or "admin" in roles or roles in ({"brand"}, {"creator"}):
        raise HTTPException(400, "You can message brands, creators or agencies you may collaborate with")
    title = None
    if body.campaign_id:
        c = await db.campaigns.find_one({"id": body.campaign_id}, NO_ID)
        title = c["title"] if c else None
    conv = await get_or_create_conversation([user["id"], target["id"]], body.campaign_id, None, title)
    return clean(conv)


@router.get("/conversations")
async def list_conversations(user=Depends(get_current_user)):
    convs = await db.conversations.find({"participants": user["id"]}, NO_ID).sort("last_message_at", -1).to_list(300)
    people = await briefs_for([p for c in convs for p in c["participants"]])
    for c in convs:
        c["others"] = [people.get(p) for p in c["participants"] if p != user["id"]]
        c["my_unread"] = (c.get("unread") or {}).get(user["id"], 0)
        c["agreement_in_place"] = await has_agreement(c["participants"])
    return clean(convs)


def _visible(m, user):
    m = dict(m)
    m.pop("original_text", None)
    if m["status"] == "held" and m["sender_id"] != user["id"]:
        return None
    return m


@router.get("/conversations/{cid}/messages")
async def get_messages(cid: str, after: Optional[str] = None, user=Depends(get_current_user)):
    conv = await load_conv(cid, user)
    q = {"conversation_id": cid}
    if after:
        q["created_at"] = {"$gt": after}
    msgs = await db.messages.find(q, NO_ID).sort("created_at", 1).to_list(500)
    if user["id"] in conv["participants"]:
        await db.conversations.update_one({"id": cid}, {"$set": {f"unread.{user['id']}": 0}})
    people = await briefs_for(conv["participants"])
    out = [v for v in (_visible(m, user) for m in msgs) if v]
    return clean({"conversation": {**conv, "people": people, "agreement_in_place": await has_agreement(conv["participants"])},
                  "messages": out})


class MessageIn(BaseModel):
    text: str = Field(min_length=1, max_length=4000)


async def _ai_contact_check(text):
    try:
        from ai import ai_json
        res = await ai_json("contact_detection", None,
                            f"Message: {text}\nDoes it share contact details or try to move the deal or payment off-platform?",
                            '{"contains_contact": true|false, "types": ["phone|email|messaging_app|payment_link|off_platform"], "confidence": 0.0-1.0}')
        if res.get("contains_contact") and float(res.get("confidence", 0)) >= 0.7:
            return [{"type": t, "severity": "medium", "span": None, "ai": True} for t in (res.get("types") or ["contact"])]
    except Exception:
        return []
    return []


@router.post("/conversations/{cid}/messages")
async def send_message(cid: str, body: MessageIn, user=Depends(get_current_user)):
    rate_limit(f"msg:{user['id']}", 30, 60)
    conv = await load_conv(cid, user)
    if user["id"] not in conv["participants"]:
        raise HTTPException(403, "Only participants can send messages")
    settings = await get_settings()
    text = body.text.strip()
    found = detect_contact(text)
    if not found and settings.get("ai_contact_detection", True) and SUSPICIOUS.search(text):
        found = await _ai_contact_check(text)
    agreed = await has_agreement(conv["participants"])
    severity = max_severity(found)
    status, shown, warning = "delivered", text, None
    if found and severity in ("medium", "high"):
        if not agreed:
            mode = settings.get("anti_circumvention_mode", "mask")
            if mode == "block":
                status = "held"
            elif mode == "mask" and any(f["type"] in MASK_TYPES and f.get("span") for f in found):
                status, shown = "masked", mask_text(text, [f for f in found if f.get("span")])
            warning = settings.get("circumvention_warning_text")
        elif any(f["type"] in ("payment_link", "off_platform") for f in found):
            warning = "Reminder: payments for RayCollab collaborations must stay on the platform to remain protected."
    msg = {"id": new_id("msg"), "conversation_id": cid, "sender_id": user["id"], "text": shown,
           "original_text": text if shown != text or status == "held" else None, "status": status,
           "flag": {"types": summarize_types(found), "severity": severity, "warning": warning} if found else None,
           "created_at": now_iso()}
    await insert("messages", msg)
    if found and severity in ("medium", "high"):
        await insert("flags", {"id": new_id("flg"), "type": "contact_sharing", "source": "message", "user_id": user["id"],
                               "conversation_id": cid, "target_id": msg["id"], "detected": summarize_types(found),
                               "severity": severity, "excerpt": text[:400], "pre_agreement": not agreed,
                               "message_status": status, "status": "open", "created_at": now_iso()})
        await db.users.update_one({"id": user["id"]}, {"$inc": {"warnings": 1}})
    others = [p for p in conv["participants"] if p != user["id"]]
    incs = {f"unread.{p}": 1 for p in others} if status != "held" else {}
    await db.conversations.update_one({"id": cid}, {"$set": {"last_message": shown[:140] if status != "held" else conv.get("last_message"),
                                                             "last_message_at": msg["created_at"]}, **({"$inc": incs} if incs else {})})
    if status != "held":
        for p in others:
            if not (conv.get("unread") or {}).get(p):
                await notify(p, "new_message", f"/app/chat/{cid}", sender=user.get("name"))
    out = dict(msg)
    out.pop("original_text", None)
    return clean(out)


class ReportIn(BaseModel):
    target_type: Literal["user", "message", "campaign", "review"]
    target_id: str
    reason: Literal["spam", "scam", "off_platform", "harassment", "fake_profile", "inappropriate", "other"]
    details: str = Field(default="", max_length=2000)


@router.post("/reports")
async def create_report(body: ReportIn, user=Depends(get_current_user)):
    rate_limit(f"report:{user['id']}", 20, 3600)
    doc = {"id": new_id("rpt"), "reporter_id": user["id"], **body.model_dump(), "status": "open", "created_at": now_iso()}
    await insert("reports", doc)
    return clean(doc)


class AppealIn(BaseModel):
    flag_id: str
    reason: str = Field(min_length=10, max_length=2000)


@router.post("/appeals")
async def create_appeal(body: AppealIn, user=Depends(get_current_user)):
    flag = await db.flags.find_one({"id": body.flag_id, "user_id": user["id"]}, NO_ID)
    if not flag:
        raise HTTPException(404, "Flag not found")
    if await db.appeals.find_one({"flag_id": body.flag_id, "status": "open"}):
        raise HTTPException(400, "An appeal is already under review")
    doc = {"id": new_id("apl"), "flag_id": body.flag_id, "user_id": user["id"], "reason": body.reason.strip(),
           "status": "open", "created_at": now_iso()}
    await insert("appeals", doc)
    await db.flags.update_one({"id": body.flag_id}, {"$set": {"appealed": True}})
    return clean(doc)


@router.get("/me/flags")
async def my_flags(user=Depends(get_current_user)):
    flags = await db.flags.find({"user_id": user["id"]}, {"_id": 0, "excerpt": 0}).sort("created_at", -1).to_list(200)
    appeals = {a["flag_id"]: a for a in await db.appeals.find({"user_id": user["id"]}, NO_ID).to_list(200)}
    for f in flags:
        f["appeal"] = appeals.get(f["id"])
    return clean(flags)
