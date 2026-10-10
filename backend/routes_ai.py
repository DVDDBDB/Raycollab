import re
import json
import socket
import ipaddress
from typing import Optional, List
from datetime import timedelta
from urllib.parse import urlparse

import httpx
from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from core import (db, new_id, now, now_iso, insert, clean, get_current_user, get_optional_user, get_settings,
                  rate_limit, client_ip, user_stats, notify, NO_ID, USER_SAFE, logger)
from ai import ai_text, ai_json, prepare, stream
from matching import score, user_ctx, campaign_ctx
from routes_deals import load_collab, build_analytics

router = APIRouter(prefix="/api/ai", tags=["ai"])
SSE_HEADERS = {"Cache-Control": "no-cache", "X-Accel-Buffering": "no"}


def _facts(u):
    p = u.get("profile") or {}
    loc = u.get("location") or {}
    socials = [{"platform": a["platform"], "followers_self_reported": a.get("followers"),
                "engagement_rate_self_reported": a.get("avg_engagement_rate"), "verification": a.get("source")}
               for a in p.get("social_accounts", [])]
    return {"name": u.get("name"), "role": u.get("role"), "city": loc.get("city"), "country": loc.get("country"),
            "headline": p.get("headline"), "bio": (p.get("bio") or "")[:800], "categories": p.get("categories"),
            "industry": p.get("industry"), "company": p.get("company_name"), "languages": u.get("languages"),
            "rate_card": p.get("rate_card"), "budget_range": p.get("budget_range"), "social_accounts": socials,
            "remote_available": p.get("remote_available"), "travel_available": p.get("travel_available"),
            "verified": u.get("verified", False)}


def _campaign_facts(c):
    return {k: c.get(k) for k in ("title", "type", "description", "categories", "platforms", "deliverables", "budget_min",
                                   "budget_max", "currency", "remote_ok", "deadline", "brief", "target_industries")} | {
        "target_cities": [x.get("city") for x in c.get("target_cities", [])]}


def _safe_public_url(url):
    p = urlparse(url if url.startswith("http") else "https://" + url)
    if p.scheme not in ("http", "https") or not p.hostname:
        raise HTTPException(422, "Please enter a valid website URL")
    try:
        for info in socket.getaddrinfo(p.hostname, None):
            ip = ipaddress.ip_address(info[4][0])
            if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved or ip.is_multicast:
                raise HTTPException(422, "This website address is not allowed")
    except socket.gaierror:
        raise HTTPException(422, "Could not resolve this website")
    return p.geturl()


async def _fetch_site_text(url):
    url = _safe_public_url(url)
    try:
        async with httpx.AsyncClient(timeout=6, follow_redirects=True, headers={"User-Agent": "RayCollabBot/1.0 (+onboarding assistant)"}) as c:
            r = await c.get(url)
        html = r.text[:300_000]
    except httpx.HTTPError:
        return None, url
    title = re.search(r"<title[^>]*>(.*?)</title>", html, re.S | re.I)
    desc = re.search(r'<meta[^>]+name=["\']description["\'][^>]+content=["\'](.*?)["\']', html, re.S | re.I)
    body = re.sub(r"<(script|style|noscript)[^>]*>.*?</\1>", " ", html, flags=re.S | re.I)
    body = re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", body)).strip()
    text = f"Title: {title.group(1).strip() if title else ''}\nMeta description: {desc.group(1).strip() if desc else ''}\nPage text: {body[:3500]}"
    return text, url


class BrandOnboardIn(BaseModel):
    website: str = Field(min_length=4, max_length=300)
    company_name: Optional[str] = Field(default=None, max_length=120)
    consent_public_fetch: bool = True


@router.post("/onboarding/brand")
async def onboarding_brand(body: BrandOnboardIn, user=Depends(get_current_user)):
    rate_limit(f"ai:{user['id']}", 30, 60)
    site_text, url = (await _fetch_site_text(body.website)) if body.consent_public_fetch else (None, body.website)
    prompt = (f"Company name provided: {body.company_name or 'not provided'}\nWebsite: {url}\n"
              f"Public homepage content (fetched with the user's approval):\n{site_text or 'Could not fetch the website; use only the name and URL.'}\n\n"
              "Suggest profile fields for this brand on an influencer marketplace.")
    data = await ai_json("onboarding", user, prompt,
                         '{"company_name": "", "headline": "<=120 chars", "bio": "<=600 chars", "industry": "", "categories": ["max 5"], "campaign_ideas": ["3 short ideas"]}')
    return {"suggestions": data, "source": url, "fetched": bool(site_text)}


@router.post("/onboarding/creator")
async def onboarding_creator(user=Depends(get_current_user)):
    rate_limit(f"ai:{user['id']}", 30, 60)
    prompt = f"Creator profile data:\n{json.dumps(_facts(user), default=str)}\n\nSuggest improvements to make this a professional portfolio."
    data = await ai_json("onboarding", user, prompt,
                         '{"headline": "<=120 chars", "bio": "<=600 chars, first person", "categories": ["max 5"], "missing_items": ["..."], "tips": ["max 4 short tips"]}')
    return {"suggestions": data}


class BriefIn(BaseModel):
    instruction: str = Field(min_length=10, max_length=3000)


@router.post("/campaign-brief")
async def campaign_brief(body: BriefIn, user=Depends(get_current_user)):
    rate_limit(f"ai:{user['id']}", 30, 60)
    kind = "creator collaboration proposal seeking brand sponsors" if user.get("role") == "creator" else "brand influencer campaign"
    prompt = (f"Write an editable {kind} brief from this instruction:\n{body.instruction}\n\n"
              f"Author context: {json.dumps({'role': user.get('role'), 'city': (user.get('location') or {}).get('city'), 'country': (user.get('location') or {}).get('country')})}\n"
              "Do not set budget numbers; leave pricing to the user.")
    data = await ai_json("campaign_brief", user, prompt,
                         '{"title": "", "description": "", "categories": [""], "platforms": ["instagram|youtube|tiktok|x|linkedin|facebook|other"], "deliverables": [""], '
                         '"objectives": "", "target_audience": "", "key_messages": [""], "dos": [""], "donts": [""], "hashtags": ["#..."], '
                         '"disclosure": "", "suggested_cities": ["city names mentioned or implied"], "target_industries": [""]}')
    return {"brief": data}


class ProposalIn(BaseModel):
    campaign_id: Optional[str] = None
    target_user_id: Optional[str] = None
    tone: str = Field(default="professional", max_length=40)
    notes: str = Field(default="", max_length=1500)


@router.post("/proposal")
async def proposal(body: ProposalIn, user=Depends(get_current_user)):
    rate_limit(f"ai:{user['id']}", 30, 60)
    camp = await db.campaigns.find_one({"id": body.campaign_id}, NO_ID) if body.campaign_id else None
    target = await db.users.find_one({"id": body.target_user_id}, USER_SAFE) if body.target_user_id else None
    prompt = (f"Write a {body.tone} pitch (120-200 words) from the sender to the recipient.\n"
              f"Sender: {json.dumps(_facts(user), default=str)}\n"
              f"Recipient: {json.dumps(_facts(target), default=str) if target else 'campaign owner'}\n"
              f"Campaign: {json.dumps(_campaign_facts(camp), default=str) if camp else 'general collaboration'}\n"
              f"Extra notes from sender: {body.notes or 'none'}\nNo contact details, no placeholders for phone/email.")
    return {"text": await ai_text("proposal_writer", user, prompt)}


class PricingIn(BaseModel):
    negotiation_id: Optional[str] = None
    campaign_id: Optional[str] = None
    creator_id: Optional[str] = None
    deliverables: List[str] = []
    notes: str = Field(default="", max_length=1000)


@router.post("/pricing")
async def pricing(body: PricingIn, user=Depends(get_current_user)):
    rate_limit(f"ai:{user['id']}", 30, 60)
    neg = await db.negotiations.find_one({"id": body.negotiation_id}, NO_ID) if body.negotiation_id else None
    cid = (neg or {}).get("campaign_id") or body.campaign_id
    camp = await db.campaigns.find_one({"id": cid}, NO_ID) if cid else None
    creator_id = (neg or {}).get("creator_id") or body.creator_id or (user["id"] if user.get("role") == "creator" else None)
    creator = await db.users.find_one({"id": creator_id}, USER_SAFE) if creator_id else None
    similar = []
    if camp and camp.get("categories"):
        async for a in db.agreements.find({"currency": camp.get("currency")}, NO_ID).sort("created_at", -1).limit(200):
            c2 = await db.campaigns.find_one({"id": a["campaign_id"]}, {"_id": 0, "categories": 1})
            if c2 and set(c2.get("categories", [])) & set(camp["categories"]):
                similar.append(a["amount"])
    evidence = {"creator": _facts(creator) if creator else None, "campaign": _campaign_facts(camp) if camp else None,
                "deliverables": body.deliverables or (camp or {}).get("deliverables"),
                "platform_agreements_in_similar_categories": {"count": len(similar),
                                                              "amounts": sorted(similar)[:30]} if similar else "none on record",
                "creator_completed_projects": (await user_stats(creator_id))["successful_projects"] if creator_id else None,
                "notes": body.notes}
    prompt = f"Evidence:\n{json.dumps(evidence, default=str)}\n\nSuggest a fair fee range for this collaboration."
    data = await ai_json("pricing", user, prompt,
                         '{"suggested_min": 0, "suggested_max": 0, "currency": "ISO code", "confidence": "low|medium|high", '
                         '"rationale": "", "evidence_used": [""], "missing_data": [""]}')
    data["disclaimer"] = "AI suggestion only. Final pricing is agreed by both parties."
    return data


class ConvIn(BaseModel):
    conversation_id: str
    intent: str = Field(default="", max_length=500)


async def _conversation_text(cid, user):
    conv = await db.conversations.find_one({"id": cid}, NO_ID)
    if not conv or user["id"] not in conv["participants"]:
        raise HTTPException(404, "Conversation not found")
    msgs = await db.messages.find({"conversation_id": cid, "status": {"$ne": "held"}}, NO_ID).sort("created_at", -1).to_list(30)
    names = {u["id"]: u["name"] for u in await db.users.find({"id": {"$in": conv["participants"]}}, {"_id": 0, "id": 1, "name": 1}).to_list(10)}
    return "\n".join(f"{names.get(m['sender_id'], 'User')}: {m['text']}" for m in reversed(msgs)), names


@router.post("/chat/draft")
async def chat_draft(body: ConvIn, user=Depends(get_current_user)):
    rate_limit(f"ai:{user['id']}", 30, 60)
    text, _ = await _conversation_text(body.conversation_id, user)
    prompt = f"I am {user.get('name')} ({user.get('role')}). Conversation:\n{text or '(no messages yet)'}\n\nDraft my next reply. Goal: {body.intent or 'move the collaboration forward politely'}. Reply text only."
    return {"text": await ai_text("chat_tools", user, prompt)}


@router.post("/chat/summarize")
async def chat_summarize(body: ConvIn, user=Depends(get_current_user)):
    rate_limit(f"ai:{user['id']}", 30, 60)
    text, _ = await _conversation_text(body.conversation_id, user)
    if not text:
        return {"text": "No messages to summarize yet."}
    return {"text": await ai_text("chat_tools", user, f"Summarize this conversation in 3-5 bullets, then list open action items:\n{text}")}


class TranslateIn(BaseModel):
    text: str = Field(min_length=1, max_length=4000)
    target_language: str = Field(min_length=2, max_length=40)


@router.post("/chat/translate")
async def chat_translate(body: TranslateIn, user=Depends(get_current_user)):
    rate_limit(f"ai:{user['id']}", 60, 60)
    return {"text": await ai_text("chat_tools", user, f"Translate into {body.target_language}. Output only the translation:\n{body.text}")}


@router.post("/content-check/{cid}/{sid}")
async def content_check(cid: str, sid: str, user=Depends(get_current_user)):
    rate_limit(f"ai:{user['id']}", 20, 60)
    col, side = await load_collab(cid, user)
    if not side:
        raise HTTPException(403, "Only collaboration parties can run checks")
    sub = next((s for s in col["submissions"] if s["id"] == sid), None)
    if not sub:
        raise HTTPException(404, "Submission not found")
    camp = await db.campaigns.find_one({"id": col["campaign_id"]}, NO_ID) or {}
    brand = await db.users.find_one({"id": col["brand_id"]}, USER_SAFE) or {}
    settings = await get_settings()
    cc = (brand.get("location") or {}).get("country_code")
    rule = next((r for r in settings.get("compliance_rules", []) if r.get("country_code") == cc), None)
    prompt = (f"Campaign requirements:\n{json.dumps(_campaign_facts(camp), default=str)}\n"
              f"Agreed deliverables: {col.get('deliverables')}\nMilestone: {sub['milestone_title']}\n"
              f"Sponsorship disclosure rule for brand country ({cc}): {rule or 'none configured; check for a clear #ad or paid partnership label'}\n\n"
              f"Submission:\nLink: {sub['content_url']}\nCaption: {sub.get('caption')}\nCreator notes: {sub.get('notes')}\n\n"
              "You can only see the link text, caption and notes, not the media itself. Check requirements and flag issues.")
    result = await ai_json("content_checker", user, prompt,
                           '{"overall": "pass|needs_attention|fail", "checks": [{"requirement": "", "status": "met|missing|unclear", "note": ""}], '
                           '"disclosure_ok": true, "flags": [""], "summary": ""}')
    result["checked_at"] = now_iso()
    result["scope_note"] = "AI reviewed the caption, notes and link text only. A human must review the actual content."
    for s in col["submissions"]:
        if s["id"] == sid:
            s["ai_check"] = result
    await db.collaborations.update_one({"id": cid}, {"$set": {"submissions": col["submissions"]}})
    return result


@router.post("/analytics")
async def analytics_report(user=Depends(get_current_user)):
    rate_limit(f"ai:{user['id']}", 10, 60)
    data = await build_analytics(user)
    prompt = (f"Role: {user.get('role')}. Metrics (genuine platform data):\n{json.dumps(data, default=str)}\n\n"
              "Write a short performance report in markdown: headline insight, what is working, what to improve, 3 next actions. "
              "If data is sparse, say so and suggest how to gather more.")
    return {"text": await ai_text("analytics", user, prompt), "metrics": data}


class MatchIn(BaseModel):
    target_user_id: Optional[str] = None
    campaign_id: Optional[str] = None


@router.post("/match-explain")
async def match_explain(body: MatchIn, user=Depends(get_current_user)):
    rate_limit(f"ai:{user['id']}", 30, 60)
    camp = await db.campaigns.find_one({"id": body.campaign_id}, NO_ID) if body.campaign_id else None
    target = await db.users.find_one({"id": body.target_user_id}, USER_SAFE) if body.target_user_id else None
    if not camp and not target:
        raise HTTPException(422, "Choose a profile or campaign")
    if target:
        ctx = campaign_ctx(camp) if camp else user_ctx(user)
        result = score(ctx, user_ctx(target), await user_stats(target["id"]), target.get("verified"))
        facts = {"viewer": _facts(user), "candidate": _facts(target), "campaign": _campaign_facts(camp) if camp else None, "score": result}
    else:
        result = score(user_ctx(user), campaign_ctx(camp))
        facts = {"viewer": _facts(user), "campaign": _campaign_facts(camp), "score": result}
    text = await ai_text("matching", user, f"Facts:\n{json.dumps(facts, default=str)}\n\nExplain this match in 3 short bullets plus one caution.")
    return {"text": text, "match": result}


class AssistantIn(BaseModel):
    message: str = Field(min_length=1, max_length=4000)
    conversation_id: Optional[str] = None


async def _user_context(user):
    pending = await db.invitations.count_documents({"to_user_id": user["id"], "status": "pending"})
    negs = await db.negotiations.count_documents({"$or": [{"brand_id": user["id"]}, {"creator_id": user["id"]}], "status": "open"})
    cols = await db.collaborations.count_documents({"$or": [{"brand_id": user["id"]}, {"creator_id": user["id"]}], "status": "active"})
    loc = user.get("location") or {}
    return f"{user.get('name')} is a {user.get('role')} in {loc.get('city')}, {loc.get('country')}. Pending invitations: {pending}. Open negotiations: {negs}. Active collaborations: {cols}."


def _sse(obj):
    return f"data: {json.dumps(obj)}\n\n"


@router.post("/assistant/stream")
async def assistant_stream(body: AssistantIn, user=Depends(get_current_user)):
    rate_limit(f"ai:{user['id']}", 30, 60)
    conv = None
    if body.conversation_id:
        conv = await db.ai_conversations.find_one({"id": body.conversation_id, "user_id": user["id"]}, NO_ID)
    if not conv:
        conv = {"id": new_id("aic"), "user_id": user["id"], "title": body.message[:60], "messages": [], "created_at": now_iso()}
        await insert("ai_conversations", conv)
    f, chat = await prepare("assistant", user)
    history = "\n".join(f"{m['role']}: {m['content']}" for m in conv["messages"][-10:])
    prompt = f"User context: {await _user_context(user)}\n\nConversation so far:\n{history}\nuser: {body.message}\nassistant:"

    async def events():
        full = ""
        try:
            async for chunk in stream(f, chat, user, prompt):
                full += chunk
                yield _sse({"delta": chunk})
        except Exception:
            yield _sse({"error": "The AI service is temporarily unavailable. Please try again."})
        msgs = conv["messages"] + [{"role": "user", "content": body.message, "created_at": now_iso()}]
        if full:
            msgs.append({"role": "assistant", "content": full, "created_at": now_iso()})
        await db.ai_conversations.update_one({"id": conv["id"]}, {"$set": {"messages": msgs, "updated_at": now_iso()}})
        yield _sse({"done": True, "conversation_id": conv["id"]})

    return StreamingResponse(events(), media_type="text/event-stream", headers=SSE_HEADERS)


@router.get("/assistant/conversations")
async def assistant_conversations(user=Depends(get_current_user)):
    items = await db.ai_conversations.find({"user_id": user["id"]}, {"_id": 0, "messages": 0}).sort("created_at", -1).to_list(50)
    return clean(items)


@router.get("/assistant/conversations/{aid}")
async def assistant_conversation(aid: str, user=Depends(get_current_user)):
    conv = await db.ai_conversations.find_one({"id": aid, "user_id": user["id"]}, NO_ID)
    if not conv:
        raise HTTPException(404, "Conversation not found")
    return clean(conv)


@router.delete("/assistant/conversations/{aid}")
async def delete_assistant_conversation(aid: str, user=Depends(get_current_user)):
    await db.ai_conversations.delete_one({"id": aid, "user_id": user["id"]})
    return {"ok": True}


class SupportIn(BaseModel):
    message: str = Field(min_length=1, max_length=2000)
    history: List[dict] = []


@router.post("/support/stream")
async def support_stream(body: SupportIn, request: Request, user=Depends(get_optional_user)):
    rate_limit(f"support:{client_ip(request)}", 15, 60)
    settings = await get_settings()
    f, chat = await prepare("support_agent", user, f"\n\nFAQ:\n{settings.get('support_faq', '')}")
    hist = "\n".join(f"{m.get('role')}: {str(m.get('content'))[:800]}" for m in body.history[-8:])
    prompt = f"{hist}\nuser: {body.message}\nassistant:"

    async def events():
        try:
            async for chunk in stream(f, chat, user, prompt):
                yield _sse({"delta": chunk})
        except Exception:
            yield _sse({"error": "Support assistant is unavailable. You can contact a human below."})
        yield _sse({"done": True})

    return StreamingResponse(events(), media_type="text/event-stream", headers=SSE_HEADERS)


@router.post("/notifications/digest")
async def notification_digest(user=Depends(get_current_user)):
    last = await db.notifications.find_one({"user_id": user["id"], "type": "ai_digest"}, NO_ID, sort=[("created_at", -1)])
    if last and last["created_at"] > (now() - timedelta(hours=12)).isoformat():
        return {"created": 0, "message": "You already received AI reminders in the last 12 hours."}
    uid = user["id"]
    soon = (now() + timedelta(days=7)).date().isoformat()
    items = {
        "pending_invitations": await db.invitations.count_documents({"to_user_id": uid, "status": "pending"}),
        "open_negotiations_awaiting_you": 0,
        "content_awaiting_your_approval": await db.collaborations.count_documents({"brand_id": uid, "submissions.status": "pending_review"}),
        "milestones_due_within_7_days": 0,
        "reviews_to_write": 0,
    }
    for n in await db.negotiations.find({"$or": [{"brand_id": uid}, {"creator_id": uid}], "status": "open"}, NO_ID).to_list(200):
        side = "brand" if n["brand_id"] == uid else "creator"
        pend = [o for o in n["offers"] if o["status"] == "pending"]
        if pend and pend[-1]["by_side"] != side:
            items["open_negotiations_awaiting_you"] += 1
    for c in await db.collaborations.find({"creator_id": uid, "status": "active"}, NO_ID).to_list(200):
        items["milestones_due_within_7_days"] += sum(1 for m in c["milestones"] if m.get("due_date") and m["due_date"][:10] <= soon and m["status"] in ("pending", "revision_requested"))
    done = await db.collaborations.find({"$or": [{"brand_id": uid}, {"creator_id": uid}], "status": "completed"}, NO_ID).to_list(200)
    reviewed = {r["collaboration_id"] for r in await db.reviews.find({"reviewer_id": uid}, NO_ID).to_list(500)}
    items["reviews_to_write"] = sum(1 for c in done if c["id"] not in reviewed)
    if not any(items.values()):
        return {"created": 0, "message": "Nothing needs your attention right now."}
    links = {"pending_invitations": "/app/invitations", "open_negotiations_awaiting_you": "/app/negotiations",
             "content_awaiting_your_approval": "/app/approvals", "milestones_due_within_7_days": "/app/calendar",
             "reviews_to_write": "/app/reviews"}
    data = await ai_json("notification_assistant", user,
                         f"User: {user.get('name')} ({user.get('role')}). Pending items: {json.dumps(items)}. Allowed links: {json.dumps(links)}",
                         '[{"title": "<=60 chars", "body": "<=140 chars", "link": "one of the allowed links"}]')
    created = 0
    for r in (data if isinstance(data, list) else [])[:3]:
        link = r.get("link") if r.get("link") in links.values() else "/app"
        await insert("notifications", {"id": new_id("ntf"), "user_id": uid, "type": "ai_digest", "title": str(r.get("title", ""))[:80],
                                       "body": str(r.get("body", ""))[:200], "link": link, "read": False, "created_at": now_iso()})
        created += 1
    return {"created": created, "message": f"Created {created} AI reminder(s)."}


async def risk_scan_user(target, actor):
    p = target.get("profile") or {}
    reviews = await db.reviews.find({"reviewee_id": target["id"]}, NO_ID).sort("created_at", -1).to_list(30)
    flags = await db.flags.count_documents({"user_id": target["id"]})
    facts = {"profile": _facts(target), "account_created": target.get("created_at"), "warnings": target.get("warnings", 0),
             "flags_count": flags, "social_accounts": p.get("social_accounts", []),
             "reviews_received": [{"rating": r["rating"], "text": r["text"][:300], "reviewer": r["reviewer_id"], "at": r["created_at"]} for r in reviews]}
    result = await ai_json("risk_detection", actor,
                           f"Assess this account for abnormal metrics (e.g. follower/engagement inconsistencies), suspicious review patterns or fraud signals:\n{json.dumps(facts, default=str)}",
                           '{"risk_level": "low|medium|high", "signals": [""], "recommendation": ""}')
    if result.get("risk_level") in ("medium", "high"):
        await insert("flags", {"id": new_id("flg"), "type": "risk", "source": "ai_risk_scan", "user_id": target["id"],
                               "target_id": target["id"], "detected": result.get("signals", []), "severity": result["risk_level"],
                               "excerpt": result.get("recommendation", "")[:400], "status": "open", "created_at": now_iso()})
    return result
