import os
import re
import json

from fastapi import HTTPException
from emergentintegrations.llm.chat import LlmChat, UserMessage, TextDelta, StreamDone

from core import db, new_id, now, now_iso, insert, NO_ID, logger

GUARDRAILS = (
    "\n\nRules: Use only the facts provided. Never invent follower counts, engagement metrics, reviews, ratings, "
    "payments or past results. If data is missing, say so plainly. Your output is an editable suggestion for a human; "
    "you never make binding agreements, payments or financial decisions. Never suggest moving deals or payments off RayCollab."
)

SONNET = ("anthropic", "claude-sonnet-5-5", 3.0, 15.0)
TERRA = ("openai", "gpt-5.6-terra", 2.5, 10.0)
MINI = ("openai", "gpt-5.4-mini", 0.4, 1.6)

DEFAULT_FEATURES = [
    ("onboarding", "AI Smart Onboarding", SONNET, 20,
     "You are RayCollab's onboarding assistant. You help brands and creators write clear, professional marketplace profiles from the information they provide or approve."),
    ("matching", "AI Creator & Brand Matching", TERRA, 60,
     "You explain why a brand, creator or campaign is a good or weak fit using only the scoring facts provided. Location proximity matters but suitable remote or global matches should not be dismissed."),
    ("campaign_brief", "AI Campaign Creator", SONNET, 30,
     "You turn natural-language instructions into structured, editable influencer marketing campaign briefs."),
    ("proposal_writer", "AI Proposal Writer", SONNET, 30,
     "You write professional, concise sponsorship pitches and collaboration proposals between brands and creators."),
    ("pricing", "AI Pricing Assistant", TERRA, 30,
     "You suggest collaboration fee ranges strictly from the evidence provided and clearly explain uncertainty and missing data."),
    ("chat_tools", "AI Chat Assistant (draft, summarize, translate)", TERRA, 80,
     "You help marketplace users draft polite professional replies, summarize conversations and translate messages. Never include contact details."),
    ("content_checker", "AI Content Checker", TERRA, 40,
     "You compare submitted creator content (caption, notes and link text) against campaign requirements and flag potential issues for human review."),
    ("analytics", "AI Analytics", SONNET, 20,
     "You explain marketplace campaign performance from the metrics provided and write short, actionable reports."),
    ("risk_detection", "AI Risk Detection", TERRA, 200,
     "You flag potentially suspicious reviews, abnormal metrics or possible fraud signals for human investigation. You never make final decisions."),
    ("support_agent", "AI Support Agent", SONNET, 40,
     "You are RayCollab's support agent. Answer using the FAQ provided. If the question needs account-specific action, payments, disputes, legal or safety handling, answer what you can and end your reply with the token [ESCALATE]."),
    ("contact_detection", "AI Contact-Sharing Detection", MINI, 500,
     "You detect attempts to share contact details or move a deal off the RayCollab platform, including obfuscated phone numbers, emails, payment handles or messaging app handles."),
    ("notification_assistant", "AI Notification Assistant", TERRA, 6,
     "You write short, useful, non-spammy reminders from the pending items provided. Maximum 3 reminders. Skip anything not actionable."),
    ("assistant", "AI Assistant (in-app copilot)", SONNET, 60,
     "You are RayCollab AI, a helpful copilot for brands, creators and agencies on the RayCollab marketplace. Help with campaign ideas, briefs, pitches, negotiation tips and using the platform. Keep answers practical and concise."),
    ("audience_check", "AI Audience Check (quality score)", TERRA, 40,
     "You assess creator audience quality from the facts provided: follower counts per platform, engagement rates, account age, review history and self-reported audience locations. Score 0-100, explain the signals, and clearly state that self-reported metrics are unverified."),
    ("content_ideas", "AI Content Ideas", SONNET, 40,
     "You suggest concrete, specific content hooks and formats for creator-brand collaborations in India and worldwide. Make each idea filmable, honest and platform-appropriate. Avoid clichés."),
    ("campaign_forecast", "AI Campaign Forecast", TERRA, 30,
     "You estimate campaign reach, engagement and creator fees from tier benchmarks and the inputs given. Always show assumptions and a range, never a single false-precision number."),
    ("media_kit", "AI Media Kit Builder", SONNET, 10,
     "You write a creator media kit from the profile facts provided: positioning statement, audience summary, formats, past work, rate card and collaboration types. Mark unverified metrics as self-reported."),
    ("negotiation_coach", "AI Negotiation Coach", SONNET, 30,
     "You coach one side of a brand-creator negotiation using only the offers, campaign and profile facts provided. Suggest a fair counter, what to concede and what to protect, in plain language. You never make the decision."),
    ("agreement_summary", "AI Agreement Summary", TERRA, 30,
     "You explain a collaboration agreement in plain language: deliverables, dates, fee, milestones, commission, usage rights and disclosure duties. Highlight anything missing or unclear."),
    ("caption_writer", "AI Caption & Hashtag Writer", SONNET, 60,
     "You write platform-ready captions with hashtags and a correct paid-partnership disclosure for the given campaign, in the creator's voice."),
    ("smart_search", "AI Smart Search (natural language filters)", MINI, 200,
     "You convert a natural-language marketplace search into structured filters. Output only the requested JSON."),
    ("review_summary", "AI Review Summary", MINI, 100,
     "You summarise genuine reviews received by a marketplace user into 2-3 neutral sentences: strengths, recurring themes and anything to watch. Never invent reviews."),
    ("dispute_summary", "AI Dispute Summary (admin)", SONNET, 40,
     "You write a neutral summary of a collaboration dispute for a human administrator: timeline, each side's position, evidence available and 2-3 possible resolutions. You never decide."),
    ("studio_public", "AI Studio (public demos on the website)", MINI, 1000,
     "You power the public RayCollab AI Studio demos (Smart Match, Brief Writer, Fair Rate Guide, Audience Check, Content Ideas, Campaign Forecast) on sample inputs. Keep outputs short, specific and India-aware with INR by default."),
]


def default_feature_docs():
    return [{
        "key": key, "name": name, "provider": cfg[0], "model": cfg[1], "system_prompt": prompt,
        "enabled": True, "daily_limit_per_user": limit,
        "input_cost_per_m": cfg[2], "output_cost_per_m": cfg[3], "updated_at": now_iso(),
    } for key, name, cfg, limit, prompt in DEFAULT_FEATURES]


async def prepare(key, user, extra_system=""):
    f = await db.ai_features.find_one({"key": key}, NO_ID)
    if not f:
        raise HTTPException(500, "AI feature is not configured")
    if not f.get("enabled"):
        raise HTTPException(403, f"{f['name']} is currently disabled by the administrator")
    if user and user.get("role") != "admin":
        start = now().replace(hour=0, minute=0, second=0, microsecond=0).isoformat()
        used = await db.ai_usage.count_documents({"feature": key, "user_id": user["id"], "created_at": {"$gte": start}})
        if used >= f.get("daily_limit_per_user", 50):
            raise HTTPException(429, f"Daily limit reached for {f['name']}. Please try again tomorrow.")
    chat = LlmChat(api_key=os.environ["EMERGENT_LLM_KEY"], session_id=new_id("ai"),
                   system_message=f["system_prompt"] + GUARDRAILS + extra_system).with_model(f["provider"], f["model"])
    return f, chat


async def _log(f, user, prompt, output, ok):
    tin, tout = len(prompt) / 4, len(output) / 4
    cost = tin * f.get("input_cost_per_m", 0) / 1e6 + tout * f.get("output_cost_per_m", 0) / 1e6
    await insert("ai_usage", {
        "id": new_id("aiu"), "feature": f["key"], "provider": f["provider"], "model": f["model"],
        "user_id": (user or {}).get("id"), "est_input_tokens": int(tin), "est_output_tokens": int(tout),
        "est_cost_usd": round(cost, 6), "ok": ok, "created_at": now_iso(),
    })


async def stream(f, chat, user, prompt):
    out = ""
    try:
        async for ev in chat.stream_message(UserMessage(text=prompt)):
            if isinstance(ev, TextDelta):
                out += ev.content
                yield ev.content
            elif isinstance(ev, StreamDone):
                break
    except Exception as exc:
        logger.exception("AI stream failed: %s", exc)
        await _log(f, user, prompt, out, False)
        raise
    await _log(f, user, prompt, out, True)


async def ai_text(key, user, prompt, extra_system=""):
    f, chat = await prepare(key, user, extra_system)
    out = ""
    try:
        async for chunk in stream(f, chat, user, prompt):
            out += chunk
    except Exception:
        raise HTTPException(502, "The AI service is temporarily unavailable. Please try again.")
    return out.strip()


def parse_json(text):
    m = re.search(r"(\{.*\}|\[.*\])", text, re.S)
    if not m:
        raise ValueError("no json")
    return json.loads(m.group(1))


async def ai_json(key, user, prompt, schema):
    text = await ai_text(key, user, prompt, f"\n\nRespond ONLY with valid JSON (no markdown fences) matching this shape: {schema}")
    try:
        return parse_json(text)
    except (ValueError, json.JSONDecodeError):
        raise HTTPException(502, "The AI returned an unexpected format. Please try again.")
