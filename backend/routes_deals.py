from typing import Optional, List, Literal
from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field

from core import (db, new_id, now, now_iso, insert, clean, get_current_user, notify, audit, get_settings, briefs_for,
                  NO_ID, USER_SAFE)
from routes_chat import get_or_create_conversation

router = APIRouter(prefix="/api", tags=["deals"])


def other(side):
    return "creator" if side == "brand" else "brand"


async def get_side(user, doc):
    if user["id"] == doc.get("brand_id"):
        return "brand"
    if user["id"] == doc.get("creator_id"):
        return "creator"
    if doc.get("managed_by") == user["id"] and doc.get("managed_side"):
        member = doc.get(f"{doc['managed_side']}_id")
        link = await db.agency_links.find_one({"agency_id": user["id"], "member_id": member, "status": "active"}, NO_ID)
        if link and "negotiate" in link.get("permissions", []):
            return doc["managed_side"]
    return None


def offer_doc(side, user_id, amount, currency, deliverables, deadline, milestones, notes):
    return {"id": new_id("ofr"), "by_side": side, "by_user_id": user_id, "amount": float(amount), "currency": currency,
            "deliverables": deliverables or [], "deadline": deadline, "milestones": milestones or [],
            "notes": notes or "", "status": "pending", "created_at": now_iso()}


async def create_negotiation(campaign, brand_id, creator_id, opener_side, opener_id, fee=None, message=""):
    existing = await db.negotiations.find_one({"campaign_id": campaign["id"], "brand_id": brand_id,
                                               "creator_id": creator_id, "status": "open"}, NO_ID)
    if existing:
        return existing
    managed_by = campaign.get("managed_by")
    neg = {"id": new_id("neg"), "campaign_id": campaign["id"], "campaign_title": campaign["title"],
           "campaign_type": campaign["type"], "brand_id": brand_id, "creator_id": creator_id,
           "managed_by": managed_by, "managed_side": campaign["owner_role"] if managed_by else None,
           "status": "open", "offers": [], "nca": {}, "created_at": now_iso(), "updated_at": now_iso()}
    if fee:
        neg["offers"].append(offer_doc(opener_side, opener_id, fee, campaign.get("currency", "USD"),
                                       campaign.get("deliverables", []), campaign.get("deadline"), [], message))
    participants = [brand_id, creator_id] + ([managed_by] if managed_by else [])
    conv = await get_or_create_conversation(participants, campaign["id"], neg["id"], campaign["title"])
    neg["conversation_id"] = conv["id"]
    await insert("negotiations", neg)
    for uid in (brand_id, creator_id):
        await notify(uid, "nca_required", f"/app/negotiations/{neg['id']}", campaign=campaign["title"])
    return neg


async def load_neg(nid, user):
    neg = await db.negotiations.find_one({"id": nid}, NO_ID)
    if not neg:
        raise HTTPException(404, "Negotiation not found")
    side = await get_side(user, neg)
    if not side and user.get("role") != "admin":
        raise HTTPException(403, "You are not part of this negotiation")
    return neg, side


async def _enrich(items):
    people = await briefs_for([x["brand_id"] for x in items] + [x["creator_id"] for x in items])
    for x in items:
        x["brand"], x["creator"] = people.get(x["brand_id"]), people.get(x["creator_id"])
    return items


def party_query(user):
    return {"$or": [{"brand_id": user["id"]}, {"creator_id": user["id"]}, {"managed_by": user["id"]}]}


@router.get("/negotiations")
async def list_negotiations(user=Depends(get_current_user)):
    items = await db.negotiations.find(party_query(user), NO_ID).sort("updated_at", -1).to_list(500)
    return clean(await _enrich(items))


@router.get("/negotiations/{nid}")
async def get_negotiation(nid: str, user=Depends(get_current_user)):
    neg, side = await load_neg(nid, user)
    settings = await get_settings()
    campaign = await db.campaigns.find_one({"id": neg["campaign_id"]}, {"_id": 0, "geo_points": 0})
    await _enrich([neg])
    return clean({**neg, "my_side": side, "campaign": campaign,
                  "nca_text": settings.get("nca_text"), "nca_version": settings.get("nca_version", 1)})


@router.post("/negotiations/{nid}/nca")
async def accept_nca(nid: str, request: Request, user=Depends(get_current_user)):
    neg, side = await load_neg(nid, user)
    if not side:
        raise HTTPException(403, "Only negotiation parties can accept")
    settings = await get_settings()
    rec = {"user_id": user["id"], "accepted_at": now_iso(), "version": settings.get("nca_version", 1)}
    await db.negotiations.update_one({"id": nid}, {"$set": {f"nca.{side}": rec, "updated_at": now_iso()}})
    await audit(user, "nca.accept", "negotiation", nid, rec, request)
    return {"ok": True, "side": side}


class MilestoneIn(BaseModel):
    title: str = Field(min_length=1, max_length=120)
    amount: float = Field(ge=0)
    due_date: Optional[str] = None


class OfferIn(BaseModel):
    amount: float = Field(gt=0, le=100_000_000)
    currency: str = Field(default="INR", min_length=3, max_length=3)
    deliverables: List[str] = []
    milestones: List[MilestoneIn] = []
    deadline: Optional[str] = None
    notes: str = Field(default="", max_length=2000)


@router.post("/negotiations/{nid}/offers")
async def make_offer(nid: str, body: OfferIn, request: Request, user=Depends(get_current_user)):
    neg, side = await load_neg(nid, user)
    if not side:
        raise HTTPException(403, "Only negotiation parties can make offers")
    if neg["status"] != "open":
        raise HTTPException(400, "This negotiation is closed")
    milestones = [m.model_dump() for m in body.milestones[:10]]
    if milestones and abs(sum(m["amount"] for m in milestones) - body.amount) > 0.01:
        raise HTTPException(422, "Milestone amounts must add up to the total offer amount")
    offers = neg["offers"]
    for o in offers:
        if o["status"] == "pending":
            o["status"] = "superseded"
    offer = offer_doc(side, user["id"], body.amount, body.currency.upper(), [d.strip()[:200] for d in body.deliverables if d.strip()][:20],
                      body.deadline, milestones, body.notes)
    offers.append(offer)
    await db.negotiations.update_one({"id": nid}, {"$set": {"offers": offers, "updated_at": now_iso()}})
    await notify(neg[f"{other(side)}_id"], "offer_received", f"/app/negotiations/{nid}", campaign=neg["campaign_title"],
                 amount=f"{body.currency.upper()} {body.amount:,.0f}")
    await audit(user, "offer.create", "negotiation", nid, {"amount": body.amount, "currency": body.currency}, request)
    return clean(offer)


@router.post("/negotiations/{nid}/offers/{oid}/reject")
async def reject_offer(nid: str, oid: str, user=Depends(get_current_user)):
    neg, side = await load_neg(nid, user)
    offer = next((o for o in neg["offers"] if o["id"] == oid and o["status"] == "pending"), None)
    if not side or not offer or offer["by_side"] == side:
        raise HTTPException(400, "This offer cannot be rejected")
    offer["status"] = "rejected"
    await db.negotiations.update_one({"id": nid}, {"$set": {"offers": neg["offers"], "updated_at": now_iso()}})
    return {"ok": True}


@router.post("/negotiations/{nid}/offers/{oid}/accept")
async def accept_offer(nid: str, oid: str, request: Request, user=Depends(get_current_user)):
    neg, side = await load_neg(nid, user)
    if not side:
        raise HTTPException(403, "Only negotiation parties can accept offers")
    if neg["status"] != "open":
        raise HTTPException(400, "This negotiation is closed")
    offer = next((o for o in neg["offers"] if o["id"] == oid and o["status"] == "pending"), None)
    if not offer:
        raise HTTPException(400, "Offer is no longer available")
    if offer["by_side"] == side:
        raise HTTPException(400, "You cannot accept your own offer")
    if not (neg["nca"].get("brand") and neg["nca"].get("creator")):
        raise HTTPException(400, "Both parties must accept the RayCollab non-circumvention agreement before agreeing terms")
    settings = await get_settings()
    brand_user = await db.users.find_one({"id": neg["brand_id"]}, USER_SAFE) or {"id": neg["brand_id"]}
    creator_user = await db.users.find_one({"id": neg["creator_id"]}, USER_SAFE) or {"id": neg["creator_id"]}
    from payments import resolve_commission
    commission = await resolve_commission(brand_user, creator_user)
    milestones = offer["milestones"] or [{"title": "Final delivery", "amount": offer["amount"], "due_date": offer.get("deadline")}]
    agreement = {
        "id": new_id("agr"), "negotiation_id": nid, "campaign_id": neg["campaign_id"], "campaign_title": neg["campaign_title"],
        "brand_id": neg["brand_id"], "creator_id": neg["creator_id"], "managed_by": neg.get("managed_by"),
        "amount": offer["amount"], "currency": offer["currency"], "deliverables": offer["deliverables"],
        "milestones": milestones, "deadline": offer.get("deadline"), "notes": offer.get("notes"),
        "commission_pct": commission["pct"], "commission_fixed": commission["fixed"],
        "commission_rule": {**commission["rule"], "settings_version": settings.get("version", 1)},
        "nca": neg["nca"], "offer_id": oid,
        "consent": {"offered_by": offer["by_user_id"], "offered_at": offer["created_at"],
                    "accepted_by": user["id"], "accepted_at": now_iso()},
        "created_at": now_iso(),
    }
    collab = {
        "id": new_id("col"), "agreement_id": agreement["id"], "negotiation_id": nid, "campaign_id": neg["campaign_id"],
        "title": neg["campaign_title"], "brand_id": neg["brand_id"], "creator_id": neg["creator_id"],
        "managed_by": neg.get("managed_by"), "managed_side": neg.get("managed_side"),
        "amount": offer["amount"], "currency": offer["currency"], "deadline": offer.get("deadline"),
        "deliverables": offer["deliverables"], "status": "active", "payment_status": "awaiting_funding",
        "milestones": [{"id": new_id("ms"), **m, "status": "pending"} for m in milestones],
        "submissions": [], "conversation_id": neg.get("conversation_id"), "created_at": now_iso(), "completed_at": None,
    }
    offer["status"] = "accepted"
    await insert("agreements", agreement)
    await insert("collaborations", collab)
    await db.negotiations.update_one({"id": nid}, {"$set": {"offers": neg["offers"], "status": "agreed",
                                                            "agreement_id": agreement["id"], "collaboration_id": collab["id"],
                                                            "updated_at": now_iso()}})
    for uid in (neg["brand_id"], neg["creator_id"]):
        await notify(uid, "agreement_created", f"/app/collaborations/{collab['id']}", campaign=neg["campaign_title"])
    await audit(user, "agreement.create", "agreement", agreement["id"], {"amount": offer["amount"], "currency": offer["currency"]}, request)
    return {"agreement": clean(agreement), "collaboration_id": collab["id"]}


@router.post("/negotiations/{nid}/cancel")
async def cancel_negotiation(nid: str, user=Depends(get_current_user)):
    neg, side = await load_neg(nid, user)
    if not side or neg["status"] != "open":
        raise HTTPException(400, "This negotiation cannot be cancelled")
    await db.negotiations.update_one({"id": nid}, {"$set": {"status": "cancelled", "updated_at": now_iso()}})
    return {"ok": True}


async def load_collab(cid, user):
    col = await db.collaborations.find_one({"id": cid}, NO_ID)
    if not col:
        raise HTTPException(404, "Collaboration not found")
    side = await get_side(user, col)
    if not side and user.get("role") != "admin":
        raise HTTPException(403, "You are not part of this collaboration")
    return col, side


@router.get("/collaborations")
async def list_collaborations(user=Depends(get_current_user)):
    items = await db.collaborations.find(party_query(user), NO_ID).sort("created_at", -1).to_list(500)
    return clean(await _enrich(items))


@router.get("/collaborations/{cid}")
async def get_collaboration(cid: str, user=Depends(get_current_user)):
    col, side = await load_collab(cid, user)
    agreement = await db.agreements.find_one({"id": col["agreement_id"]}, NO_ID)
    campaign = await db.campaigns.find_one({"id": col["campaign_id"]}, {"_id": 0, "geo_points": 0})
    my_review = await db.reviews.find_one({"collaboration_id": cid, "reviewer_id": user["id"]}, NO_ID)
    disputes = await db.disputes.find({"collaboration_id": cid}, NO_ID).to_list(20)
    payment = await db.payments.find_one({"collaboration_id": cid, "kind": "collaboration", "status": {"$in": ["secured", "settled"]}}, NO_ID)
    payouts = await db.payouts.find({"collaboration_id": cid}, NO_ID).to_list(20)
    await _enrich([col])
    return clean({**col, "my_side": side, "agreement": agreement, "campaign": campaign, "my_review": my_review,
                  "disputes": disputes, "payment": payment, "payouts": payouts})


class SubmissionIn(BaseModel):
    content_url: str = Field(min_length=8, max_length=1000)
    caption: str = Field(default="", max_length=5000)
    notes: str = Field(default="", max_length=2000)


@router.post("/collaborations/{cid}/milestones/{mid}/submit")
async def submit_content(cid: str, mid: str, body: SubmissionIn, request: Request, user=Depends(get_current_user)):
    col, side = await load_collab(cid, user)
    if side != "creator":
        raise HTTPException(403, "Only the creator can submit content")
    if col["status"] != "active":
        raise HTTPException(400, "This collaboration is not active")
    if not body.content_url.startswith(("http://", "https://")):
        raise HTTPException(422, "Content link must start with http:// or https://")
    ms = next((m for m in col["milestones"] if m["id"] == mid), None)
    if not ms or ms["status"] not in ("pending", "revision_requested"):
        raise HTTPException(400, "This milestone is not awaiting content")
    sub = {"id": new_id("sub"), "milestone_id": mid, "milestone_title": ms["title"], **body.model_dump(),
           "status": "pending_review", "feedback": None, "ai_check": None, "created_at": now_iso()}
    ms["status"] = "submitted"
    await db.collaborations.update_one({"id": cid}, {"$set": {"milestones": col["milestones"]}, "$push": {"submissions": sub}})
    await notify(col["brand_id"], "content_submitted", f"/app/collaborations/{cid}", campaign=col["title"], milestone=ms["title"])
    await audit(user, "content.submit", "collaboration", cid, {"milestone": mid}, request)
    return clean(sub)


class SubmissionReviewIn(BaseModel):
    action: Literal["approve", "revision"]
    feedback: str = Field(default="", max_length=2000)


@router.post("/collaborations/{cid}/submissions/{sid}/review")
async def review_submission(cid: str, sid: str, body: SubmissionReviewIn, request: Request, user=Depends(get_current_user)):
    col, side = await load_collab(cid, user)
    if side != "brand":
        raise HTTPException(403, "Only the brand can approve content")
    sub = next((s for s in col["submissions"] if s["id"] == sid), None)
    if not sub or sub["status"] != "pending_review":
        raise HTTPException(400, "Submission is not awaiting review")
    if body.action == "revision" and not body.feedback.strip():
        raise HTTPException(422, "Please describe the revision needed")
    ms = next(m for m in col["milestones"] if m["id"] == sub["milestone_id"])
    sub["status"] = "approved" if body.action == "approve" else "revision_requested"
    sub["feedback"], sub["reviewed_at"] = body.feedback.strip() or None, now_iso()
    ms["status"] = "approved" if body.action == "approve" else "revision_requested"
    if body.action == "approve":
        ms["approved_at"] = now_iso()
    sets = {"milestones": col["milestones"], "submissions": col["submissions"]}
    completed = all(m["status"] == "approved" for m in col["milestones"])
    if completed:
        sets.update(status="completed", completed_at=now_iso())
    await db.collaborations.update_one({"id": cid}, {"$set": sets})
    if body.action == "approve":
        from payments import release_milestone_payout
        await release_milestone_payout({**col, **sets}, ms)
    key = "milestone_approved" if body.action == "approve" else "revision_requested"
    await notify(col["creator_id"], key, f"/app/collaborations/{cid}", campaign=col["title"], milestone=ms["title"])
    if completed:
        for uid in (col["brand_id"], col["creator_id"]):
            await notify(uid, "collaboration_completed", f"/app/collaborations/{cid}", campaign=col["title"])
    await audit(user, f"content.{body.action}", "collaboration", cid, {"submission": sid}, request)
    return {"ok": True, "completed": completed}


@router.get("/content-approvals")
async def content_approvals(user=Depends(get_current_user)):
    cols = await db.collaborations.find({"$or": [{"brand_id": user["id"]}, {"managed_by": user["id"], "managed_side": "brand"}],
                                         "submissions.status": "pending_review"}, NO_ID).to_list(200)
    await _enrich(cols)
    out = []
    for c in cols:
        for s in c["submissions"]:
            if s["status"] == "pending_review":
                out.append({**s, "collaboration_id": c["id"], "collaboration_title": c["title"], "creator": c["creator"]})
    return clean(out)


class ReviewIn(BaseModel):
    rating: int = Field(ge=1, le=5)
    text: str = Field(default="", max_length=2000)


@router.post("/collaborations/{cid}/review")
async def leave_review(cid: str, body: ReviewIn, request: Request, user=Depends(get_current_user)):
    col, side = await load_collab(cid, user)
    if side not in ("brand", "creator") or user["id"] not in (col["brand_id"], col["creator_id"]):
        raise HTTPException(403, "Only collaboration parties can review")
    if col["status"] != "completed":
        raise HTTPException(400, "Reviews open once the collaboration is completed")
    if await db.reviews.find_one({"collaboration_id": cid, "reviewer_id": user["id"]}):
        raise HTTPException(400, "You already reviewed this collaboration")
    reviewee = col[f"{other(side)}_id"]
    status, risk = "published", None
    try:
        from ai import ai_json
        risk = await ai_json("risk_detection", None,
                             f"Assess this marketplace review for signs of fake, coerced, abusive or off-platform-solicitation content.\n"
                             f"Rating: {body.rating}/5\nText: {body.text}\nCollaboration completed on: {col.get('completed_at')}",
                             '{"risk_score": 0-100, "signals": ["..."], "summary": "..."}')
        if int(risk.get("risk_score", 0)) >= 70:
            status = "pending_moderation"
    except Exception:
        risk = None
    review = {"id": new_id("rev"), "collaboration_id": cid, "campaign_title": col["title"], "reviewer_id": user["id"],
              "reviewer_side": side, "reviewee_id": reviewee, "rating": body.rating, "text": body.text.strip(),
              "status": status, "ai_risk": risk, "created_at": now_iso()}
    await insert("reviews", review)
    if status == "pending_moderation":
        await insert("flags", {"id": new_id("flg"), "type": "suspicious_review", "source": "review", "user_id": user["id"],
                               "target_id": review["id"], "detected": (risk or {}).get("signals", []), "severity": "medium",
                               "excerpt": body.text[:400], "status": "open", "created_at": now_iso()})
    else:
        await notify(reviewee, "review_received", "/app/reviews", campaign=col["title"], rating=body.rating)
    await audit(user, "review.create", "review", review["id"], {"status": status}, request)
    return clean(review)


@router.get("/reviews/mine")
async def my_reviews(user=Depends(get_current_user)):
    given = await db.reviews.find({"reviewer_id": user["id"]}, NO_ID).sort("created_at", -1).to_list(200)
    received = await db.reviews.find({"reviewee_id": user["id"], "status": "published"}, NO_ID).sort("created_at", -1).to_list(200)
    people = await briefs_for([r["reviewee_id"] for r in given] + [r["reviewer_id"] for r in received])
    for r in given:
        r["reviewee"] = people.get(r["reviewee_id"])
    for r in received:
        r["reviewer"] = people.get(r["reviewer_id"])
    pending = await db.collaborations.find({**party_query(user), "status": "completed"}, NO_ID).to_list(200)
    reviewed = {r["collaboration_id"] for r in given}
    to_review = [{"id": c["id"], "title": c["title"]} for c in pending if c["id"] not in reviewed
                 and user["id"] in (c["brand_id"], c["creator_id"])]
    return clean({"given": given, "received": received, "to_review": to_review})


class DisputeIn(BaseModel):
    collaboration_id: str
    reason: Literal["quality", "deadline", "non_delivery", "scope", "payment", "conduct", "other"]
    description: str = Field(min_length=10, max_length=3000)


@router.post("/disputes")
async def open_dispute(body: DisputeIn, request: Request, user=Depends(get_current_user)):
    col, side = await load_collab(body.collaboration_id, user)
    if not side:
        raise HTTPException(403, "Only parties can open disputes")
    if await db.disputes.find_one({"collaboration_id": col["id"], "status": {"$in": ["open", "under_review"]}}):
        raise HTTPException(400, "A dispute is already open for this collaboration")
    d = {"id": new_id("dsp"), "collaboration_id": col["id"], "collaboration_title": col["title"], "opened_by": user["id"],
         "opened_by_side": side, "brand_id": col["brand_id"], "creator_id": col["creator_id"], "reason": body.reason,
         "description": body.description.strip(), "status": "open", "previous_status": col["status"],
         "resolution": None, "created_at": now_iso()}
    await insert("disputes", d)
    await db.collaborations.update_one({"id": col["id"]}, {"$set": {"status": "disputed"}})
    await notify(col[f"{other(side)}_id"], "dispute_opened", f"/app/collaborations/{col['id']}", campaign=col["title"])
    await audit(user, "dispute.open", "dispute", d["id"], {"reason": body.reason}, request)
    return clean(d)


@router.get("/disputes/mine")
async def my_disputes(user=Depends(get_current_user)):
    items = await db.disputes.find({"$or": [{"brand_id": user["id"]}, {"creator_id": user["id"]}]}, NO_ID).sort("created_at", -1).to_list(200)
    return clean(items)


@router.get("/calendar")
async def calendar(user=Depends(get_current_user)):
    events = []
    for c in await db.collaborations.find({**party_query(user), "status": {"$in": ["active", "disputed"]}}, NO_ID).to_list(300):
        for m in c["milestones"]:
            if m.get("due_date") and m["status"] != "approved":
                events.append({"date": m["due_date"][:10], "title": f"{m['title']} — {c['title']}", "type": "milestone",
                               "status": m["status"], "link": f"/app/collaborations/{c['id']}"})
        if c.get("deadline"):
            events.append({"date": c["deadline"][:10], "title": f"Final deadline — {c['title']}", "type": "deadline",
                           "status": c["status"], "link": f"/app/collaborations/{c['id']}"})
    for cp in await db.campaigns.find({"$or": [{"owner_id": user["id"]}, {"managed_by": user["id"]}],
                                       "status": {"$in": ["active", "paused"]}}, NO_ID).to_list(300):
        if cp.get("deadline"):
            events.append({"date": cp["deadline"][:10], "title": f"Campaign deadline — {cp['title']}", "type": "campaign",
                           "status": cp["status"], "link": f"/app/campaigns/{cp['id']}"})
    events.sort(key=lambda e: e["date"])
    return events


@router.get("/earnings")
async def earnings(user=Depends(get_current_user)):
    agreements = await db.agreements.find({"creator_id": user["id"]}, NO_ID).sort("created_at", -1).to_list(500)
    cols = {c["agreement_id"]: c for c in await db.collaborations.find({"creator_id": user["id"]}, NO_ID).to_list(500)}
    payouts = await db.payouts.find({"creator_id": user["id"]}, NO_ID).sort("created_at", -1).to_list(500)
    account = await db.payout_accounts.find_one({"user_id": user["id"]}, NO_ID)
    totals = {}
    rows = []
    for a in agreements:
        c = cols.get(a["id"]) or {}
        t = totals.setdefault(a["currency"], {"contracted": 0, "completed": 0, "active": 0, "paid_out": 0, "pending_payout": 0})
        t["contracted"] += a["amount"]
        if c.get("status") == "completed":
            t["completed"] += a["amount"]
        elif c.get("status") in ("active", "disputed"):
            t["active"] += a["amount"]
        rows.append({"agreement_id": a["id"], "collaboration_id": c.get("id"), "title": a["campaign_title"],
                     "amount": a["amount"], "currency": a["currency"], "commission_pct": a["commission_pct"],
                     "status": c.get("status"), "payment_status": c.get("payment_status", "awaiting_funding"),
                     "created_at": a["created_at"]})
    for p in payouts:
        t = totals.setdefault(p["currency"], {"contracted": 0, "completed": 0, "active": 0, "paid_out": 0, "pending_payout": 0})
        t["paid_out" if p["status"] in ("transferred", "paid_manual") else "pending_payout"] += p["amount"]
    from payments import configured
    return {"totals": totals, "rows": rows, "payouts": clean(payouts), "payout_account": clean(account) if account else None,
            "payouts_enabled": configured()}


async def build_analytics(user):
    uid = user["id"]
    camp_q = {"$or": [{"owner_id": uid}, {"managed_by": uid}]}
    campaigns = await db.campaigns.find(camp_q, {"_id": 0, "geo_points": 0}).to_list(500)
    cids = [c["id"] for c in campaigns]
    inv_sent = await db.invitations.count_documents({"from_user_id": uid, "kind": "invite"})
    inv_received = await db.invitations.count_documents({"to_user_id": uid, "kind": "invite"})
    inv_accepted = await db.invitations.count_documents({"$or": [{"from_user_id": uid}, {"to_user_id": uid}], "status": "accepted"})
    inv_total = await db.invitations.count_documents({"$or": [{"from_user_id": uid}, {"to_user_id": uid}], "status": {"$ne": "pending"}})
    interests = await db.invitations.count_documents({"campaign_id": {"$in": cids}, "kind": "interest"})
    negs = await db.negotiations.count_documents(party_query(user))
    cols = await db.collaborations.find(party_query(user), NO_ID).to_list(1000)
    weeks = []
    start = now() - timedelta(weeks=8)
    for w in range(8):
        ws, we = start + timedelta(weeks=w), start + timedelta(weeks=w + 1)
        weeks.append({"week": ws.date().isoformat(),
                      "collaborations": sum(1 for c in cols if ws.isoformat() <= c["created_at"] < we.isoformat()),
                      "completed": sum(1 for c in cols if c.get("completed_at") and ws.isoformat() <= c["completed_at"] < we.isoformat())})
    contracted = {}
    for c in cols:
        contracted[c["currency"]] = contracted.get(c["currency"], 0) + c["amount"]
    from core import user_stats
    stats = await user_stats(uid)
    return {
        "campaigns_total": len(campaigns), "campaigns_active": sum(1 for c in campaigns if c["status"] == "active"),
        "unique_views": sum((c.get("stats") or {}).get("views", 0) for c in campaigns),
        "saves": sum((c.get("stats") or {}).get("saves", 0) for c in campaigns),
        "invitations_sent": inv_sent, "invitations_received": inv_received, "interests_received": interests,
        "acceptance_rate": round(inv_accepted * 100 / inv_total) if inv_total else None,
        "negotiations": negs, "collaborations_active": sum(1 for c in cols if c["status"] == "active"),
        "collaborations_completed": sum(1 for c in cols if c["status"] == "completed"),
        "contracted_value": contracted, "rating": stats, "weekly": weeks,
        "campaigns": [{"id": c["id"], "title": c["title"], "status": c["status"], **(c.get("stats") or {})} for c in campaigns],
    }


@router.get("/analytics/summary")
async def analytics_summary(user=Depends(get_current_user)):
    return await build_analytics(user)
