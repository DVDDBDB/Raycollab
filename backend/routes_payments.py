import json
from typing import Optional, List, Literal
from datetime import timedelta, datetime

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field

from core import (db, new_id, now, now_iso, insert, clean, get_current_user, admin_only, audit, notify, briefs_for,
                  get_settings, NO_ID, USER_SAFE, logger)
import payments as pp
from routes_deals import load_collab

router = APIRouter(prefix="/api", tags=["payments"])


def _ensure_ready():
    if not pp.configured():
        raise HTTPException(503, pp.NOT_READY)


@router.get("/payments/config")
async def payments_config():
    s = await get_settings()
    return {"enabled": pp.configured(), "provider": "razorpay", "key_id": pp.key_id() or None,
            "default_currency": s.get("default_currency", "INR")}


async def _order_response(pay, order, user):
    return {"payment_id": pay["id"], "order_id": order["id"], "amount": order["amount"], "currency": order["currency"],
            "key_id": pp.key_id(), "name": "RayCollab", "description": pay.get("description"),
            "prefill": {"name": user.get("name"), "email": user.get("email")}}


@router.post("/payments/collaborations/{cid}/order")
async def fund_collaboration(cid: str, request: Request, user=Depends(get_current_user)):
    _ensure_ready()
    col, side = await load_collab(cid, user)
    if side != "brand":
        raise HTTPException(403, "Only the brand can fund this collaboration")
    if col["status"] not in ("active",):
        raise HTTPException(400, "This collaboration is not active")
    if await db.payments.find_one({"collaboration_id": cid, "kind": "collaboration", "status": {"$in": ["secured", "settled"]}}):
        raise HTTPException(400, "This collaboration is already funded")
    agreement = await db.agreements.find_one({"id": col["agreement_id"]}, NO_ID) or {}
    pct = float(agreement.get("commission_pct", 10))
    pay = {"id": new_id("pay"), "kind": "collaboration", "payer_id": user["id"], "brand_id": col["brand_id"], "creator_id": col["creator_id"],
           "collaboration_id": cid, "campaign_id": col["campaign_id"], "description": f"Collaboration fee — {col['title']}",
           "amount": float(col["amount"]), "currency": col["currency"], "commission_pct": pct,
           "commission_amount": round(float(col["amount"]) * pct / 100, 2), "creator_amount": round(float(col["amount"]) * (1 - pct / 100), 2),
           "provider": "razorpay", "provider_order_id": None, "provider_payment_id": None, "status": "created",
           "provider_confirmed": False, "created_at": now_iso()}
    order = pp.create_order(pay["amount"], pay["currency"], pay["id"], {"collaboration_id": cid, "kind": "collaboration"})
    pay["provider_order_id"] = order["id"]
    await insert("payments", pay)
    await audit(user, "payment.order", "payment", pay["id"], {"amount": pay["amount"], "currency": pay["currency"]}, request)
    return await _order_response(pay, order, user)


class VerifyIn(BaseModel):
    payment_id: str
    razorpay_order_id: str
    razorpay_payment_id: str
    razorpay_signature: str


@router.post("/payments/verify")
async def verify_payment(body: VerifyIn, request: Request, user=Depends(get_current_user)):
    pay = await db.payments.find_one({"id": body.payment_id, "payer_id": user["id"]}, NO_ID)
    if not pay or pay["provider_order_id"] != body.razorpay_order_id:
        raise HTTPException(404, "Payment not found")
    if not pp.verify_signature(body.razorpay_order_id, body.razorpay_payment_id, body.razorpay_signature):
        await db.payments.update_one({"id": pay["id"]}, {"$set": {"status": "failed", "failure": "signature_mismatch"}})
        raise HTTPException(400, "Payment verification failed. If money was deducted it will be refunded by the provider.")
    pay = await pp.activate_payment(pay, body.razorpay_payment_id, "checkout")
    await audit(user, "payment.secured", "payment", pay["id"], {"provider_payment_id": body.razorpay_payment_id}, request)
    return {"ok": True, "status": pay["status"], "kind": pay["kind"]}


@router.post("/payments/webhook")
async def razorpay_webhook(request: Request):
    body = await request.body()
    if not pp.verify_webhook(body, request.headers.get("X-Razorpay-Signature")):
        raise HTTPException(400, "Invalid webhook signature")
    event = json.loads(body or b"{}")
    kind = event.get("event", "")
    entity = ((event.get("payload") or {}).get("payment") or {}).get("entity") or {}
    if await db.webhook_events.find_one({"event_id": request.headers.get("x-razorpay-event-id")}):
        return {"ok": True, "duplicate": True}
    await insert("webhook_events", {"id": new_id("whk"), "event_id": request.headers.get("x-razorpay-event-id"), "event": kind,
                                    "created_at": now_iso()})
    if kind == "payment.captured" and entity.get("order_id"):
        pay = await db.payments.find_one({"provider_order_id": entity["order_id"]}, NO_ID)
        if pay:
            await pp.activate_payment(pay, entity["id"], "webhook")
    elif kind == "payment.failed" and entity.get("order_id"):
        await db.payments.update_one({"provider_order_id": entity["order_id"], "status": "created"},
                                     {"$set": {"status": "failed", "failure": entity.get("error_description")}})
    elif kind == "transfer.processed":
        tr = ((event.get("payload") or {}).get("transfer") or {}).get("entity") or {}
        await db.payouts.update_one({"transfer_id": tr.get("id")}, {"$set": {"status": "transferred", "paid_at": now_iso()}})
    elif kind == "refund.processed":
        rf = ((event.get("payload") or {}).get("refund") or {}).get("entity") or {}
        await db.payments.update_one({"provider_payment_id": rf.get("payment_id")}, {"$set": {"status": "refunded", "refunded_at": now_iso()}})
    return {"ok": True}


@router.get("/payments/mine")
async def my_payments(user=Depends(get_current_user)):
    items = await db.payments.find({"$or": [{"payer_id": user["id"]}, {"creator_id": user["id"]}]}, NO_ID).sort("created_at", -1).to_list(300)
    people = await briefs_for([p.get("brand_id") for p in items] + [p.get("creator_id") for p in items])
    for p in items:
        p["brand"], p["creator"] = people.get(p.get("brand_id")), people.get(p.get("creator_id"))
    return clean(items)


@router.get("/payments/{pid}/invoice")
async def invoice(pid: str, user=Depends(get_current_user)):
    pay = await db.payments.find_one({"id": pid}, NO_ID)
    if not pay or (user["id"] not in (pay.get("payer_id"), pay.get("creator_id")) and user.get("role") != "admin"):
        raise HTTPException(404, "Invoice not found")
    people = await briefs_for([pay.get("payer_id"), pay.get("creator_id")])
    settings = await get_settings()
    return clean({"invoice_no": f"RC-{pay['created_at'][:10].replace('-', '')}-{pay['id'][-6:].upper()}", "payment": pay,
                  "payer": people.get(pay.get("payer_id")), "payee": people.get(pay.get("creator_id")),
                  "issuer": {"name": "Raycollab Media", "brand": "RayCollab", "tax_note": settings.get("invoice_tax_note", "Platform commission is inclusive of applicable taxes where required.")}})


class PayoutAccountIn(BaseModel):
    account_holder: str = Field(min_length=2, max_length=120)
    email: Optional[str] = Field(default=None, max_length=160)
    phone: Optional[str] = Field(default=None, max_length=20)
    business_type: Literal["individual", "proprietorship", "partnership", "private_limited", "llp", "other"] = "individual"
    legal_business_name: Optional[str] = Field(default=None, max_length=160)
    pan: Optional[str] = Field(default=None, max_length=20)
    gst: Optional[str] = Field(default=None, max_length=20)
    bank_account_number: Optional[str] = Field(default=None, max_length=30)
    ifsc: Optional[str] = Field(default=None, max_length=15)
    upi_id: Optional[str] = Field(default=None, max_length=80)
    linked_account_id: Optional[str] = Field(default=None, max_length=40)


@router.post("/payments/payout-account")
async def set_payout_account(body: PayoutAccountIn, request: Request, user=Depends(get_current_user)):
    if user.get("role") != "creator":
        raise HTTPException(403, "Only creators receive payouts")
    details = body.model_dump()
    if details.get("bank_account_number"):
        details["bank_account_last4"] = details["bank_account_number"][-4:]
        details["bank_account_number"] = None
    doc = {"user_id": user["id"], "type": "razorpay_route", "details": details, "linked_account_id": body.linked_account_id,
           "status": "active" if body.linked_account_id else "pending", "error": None, "updated_at": now_iso()}
    if not body.linked_account_id and pp.configured():
        try:
            acc = pp.client().account.create({
                "email": body.email or user.get("email"), "phone": body.phone or "9000000000", "type": "route",
                "legal_business_name": body.legal_business_name or body.account_holder, "business_type": body.business_type,
                "contact_name": body.account_holder, "profile": {"category": "others", "subcategory": "others",
                                                                  "addresses": {"registered": {"street1": "NA", "street2": "NA", "city": (user.get("location") or {}).get("city") or "NA",
                                                                                               "state": (user.get("location") or {}).get("state") or "NA", "postal_code": "000000", "country": "IN"}}},
                "legal_info": {k: v for k, v in (("pan", body.pan), ("gst", body.gst)) if v},
            })
            doc.update(linked_account_id=acc.get("id"), status="active")
        except Exception as exc:
            logger.warning("Linked account creation failed: %s", exc)
            doc.update(status="pending", error=str(exc)[:300])
    await db.payout_accounts.update_one({"user_id": user["id"]}, {"$set": doc, "$setOnInsert": {"id": new_id("pacc"), "created_at": now_iso()}}, upsert=True)
    await audit(user, "payout_account.update", "payout_account", user["id"], {"status": doc["status"]}, request)
    if doc["status"] == "active":
        for p in await db.payouts.find({"creator_id": user["id"], "status": "pending_account"}, NO_ID).to_list(100):
            await db.payouts.update_one({"id": p["id"]}, {"$set": {"status": "pending"}})
    return clean(await db.payout_accounts.find_one({"user_id": user["id"]}, NO_ID))


@router.get("/payments/payout-account")
async def get_payout_account(user=Depends(get_current_user)):
    return clean(await db.payout_accounts.find_one({"user_id": user["id"]}, NO_ID) or {"status": "not_set"})


@router.get("/payouts/mine")
async def my_payouts(user=Depends(get_current_user)):
    return clean(await db.payouts.find({"creator_id": user["id"]}, NO_ID).sort("created_at", -1).to_list(300))


# ---------------- promotions & featured plans ----------------
@router.get("/promotions/packages")
async def packages():
    return clean(await db.promotion_packages.find({"active": True}, NO_ID).sort("price", 1).to_list(50))


class PromoOrderIn(BaseModel):
    package_id: str
    campaign_id: str


@router.post("/promotions/order")
async def promotion_order(body: PromoOrderIn, request: Request, user=Depends(get_current_user)):
    _ensure_ready()
    pkg = await db.promotion_packages.find_one({"id": body.package_id, "active": True}, NO_ID)
    camp = await db.campaigns.find_one({"id": body.campaign_id}, NO_ID)
    if not pkg or not camp or camp["owner_id"] != user["id"]:
        raise HTTPException(404, "Package or campaign not found")
    if camp["status"] != "active":
        raise HTTPException(400, "Publish the campaign before promoting it")
    starts = now()
    promo = {"id": new_id("prm"), "campaign_id": camp["id"], "campaign_title": camp["title"], "user_id": user["id"], "package_id": pkg["id"],
             "package_name": pkg["name"], "priority": pkg.get("priority", 1), "status": "pending_payment", "starts_at": starts.isoformat(),
             "ends_at": (starts + timedelta(days=pkg["duration_days"])).isoformat(), "created_at": now_iso(),
             "stats": {"impressions": 0, "views": 0, "interests": 0}}
    await insert("promotions", promo)
    pay = {"id": new_id("pay"), "kind": "promotion", "payer_id": user["id"], "promotion_id": promo["id"], "campaign_id": camp["id"],
           "description": f"{pkg['name']} promotion — {camp['title']}", "amount": float(pkg["price"]), "currency": pkg["currency"],
           "provider": "razorpay", "provider_order_id": None, "provider_payment_id": None, "status": "created", "provider_confirmed": False,
           "created_at": now_iso()}
    order = pp.create_order(pay["amount"], pay["currency"], pay["id"], {"promotion_id": promo["id"], "kind": "promotion"})
    pay["provider_order_id"] = order["id"]
    await insert("payments", pay)
    await db.promotions.update_one({"id": promo["id"]}, {"$set": {"payment_id": pay["id"]}})
    return await _order_response(pay, order, user)


@router.get("/promotions/mine")
async def my_promotions(user=Depends(get_current_user)):
    return clean(await db.promotions.find({"user_id": user["id"]}, NO_ID).sort("created_at", -1).to_list(100))


@router.get("/plans")
async def plans(kind: Optional[str] = None):
    q = {"active": True}
    if kind:
        q["kind"] = kind
    return clean(await db.subscription_plans.find(q, NO_ID).sort("price", 1).to_list(50))


class PlanOrderIn(BaseModel):
    plan_id: str


@router.post("/subscriptions/order")
async def subscription_order(body: PlanOrderIn, user=Depends(get_current_user)):
    _ensure_ready()
    plan = await db.subscription_plans.find_one({"id": body.plan_id, "active": True}, NO_ID)
    if not plan:
        raise HTTPException(404, "Plan not found")
    if plan["kind"] == "featured" and user.get("role") != "creator":
        raise HTTPException(403, "Featured plans are for creators")
    if plan["kind"] == "agency" and user.get("role") != "agency":
        raise HTTPException(403, "Agency plans are for agencies")
    starts = now()
    current = await db.subscriptions.find_one({"user_id": user["id"], "status": "active"}, NO_ID)
    if current and current["ends_at"] > starts.isoformat():
        starts = datetime.fromisoformat(current["ends_at"])
    sub = {"id": new_id("sub"), "user_id": user["id"], "plan_id": plan["id"], "plan_name": plan["name"], "kind": plan["kind"],
           "period": plan["period"], "status": "pending_payment", "starts_at": starts.isoformat(),
           "ends_at": (starts + timedelta(days=pp.period_days(plan["period"]))).isoformat(), "created_at": now_iso()}
    await insert("subscriptions", sub)
    pay = {"id": new_id("pay"), "kind": "subscription", "payer_id": user["id"], "subscription_id": sub["id"],
           "description": f"{plan['name']} ({plan['period']})", "amount": float(plan["price"]), "currency": plan["currency"],
           "provider": "razorpay", "provider_order_id": None, "provider_payment_id": None, "status": "created", "provider_confirmed": False,
           "created_at": now_iso()}
    order = pp.create_order(pay["amount"], pay["currency"], pay["id"], {"subscription_id": sub["id"], "kind": "subscription"})
    pay["provider_order_id"] = order["id"]
    await insert("payments", pay)
    await db.subscriptions.update_one({"id": sub["id"]}, {"$set": {"payment_id": pay["id"]}})
    return await _order_response(pay, order, user)


@router.get("/subscriptions/mine")
async def my_subscriptions(user=Depends(get_current_user)):
    return clean(await db.subscriptions.find({"user_id": user["id"]}, NO_ID).sort("created_at", -1).to_list(50))


@router.get("/featured/creators")
async def featured_creators(limit: int = 8):
    await pp.expire_sponsorships()
    from core import public_user, batch_stats
    docs = await db.users.find({"role": "creator", "featured_until": {"$gt": now_iso()}, "status": "active"}, USER_SAFE).limit(limit).to_list(limit)
    stats = await batch_stats([d["id"] for d in docs])
    return [{**public_user(d), "stats": stats[d["id"]], "featured": True, "featured_plan": d.get("featured_plan")} for d in docs]


# ---------------- admin ----------------
class PackageIn(BaseModel):
    name: str = Field(min_length=2, max_length=80)
    description: str = Field(default="", max_length=600)
    price: float = Field(gt=0)
    currency: str = Field(default="INR", min_length=3, max_length=3)
    duration_days: int = Field(ge=1, le=365)
    priority: int = Field(default=1, ge=1, le=10)
    placements: List[str] = ["discovery", "homepage"]
    active: bool = True


@router.get("/admin/promotion-packages")
async def admin_packages(admin=Depends(admin_only)):
    return clean(await db.promotion_packages.find({}, NO_ID).sort("price", 1).to_list(100))


@router.post("/admin/promotion-packages")
async def create_package(body: PackageIn, request: Request, admin=Depends(admin_only)):
    doc = {"id": new_id("pkg"), **body.model_dump(), "currency": body.currency.upper(), "version": 1, "created_at": now_iso()}
    await insert("promotion_packages", doc)
    await audit(admin, "package.create", "promotion_package", doc["id"], request=request)
    return clean(doc)


@router.put("/admin/promotion-packages/{pid}")
async def update_package(pid: str, body: PackageIn, request: Request, admin=Depends(admin_only)):
    await db.promotion_packages.update_one({"id": pid}, {"$set": {**body.model_dump(), "currency": body.currency.upper(), "updated_at": now_iso()}, "$inc": {"version": 1}})
    await audit(admin, "package.update", "promotion_package", pid, request=request)
    return clean(await db.promotion_packages.find_one({"id": pid}, NO_ID))


class PlanIn(BaseModel):
    name: str = Field(min_length=2, max_length=80)
    kind: Literal["featured", "agency"] = "featured"
    description: str = Field(default="", max_length=600)
    price: float = Field(gt=0)
    currency: str = Field(default="INR", min_length=3, max_length=3)
    period: Literal["monthly", "quarterly", "annual"] = "monthly"
    benefits: List[str] = []
    countries: List[str] = []
    active: bool = True


@router.get("/admin/plans")
async def admin_plans(admin=Depends(admin_only)):
    return clean(await db.subscription_plans.find({}, NO_ID).sort("price", 1).to_list(100))


@router.post("/admin/plans")
async def create_plan(body: PlanIn, request: Request, admin=Depends(admin_only)):
    doc = {"id": new_id("pln"), **body.model_dump(), "currency": body.currency.upper(), "created_at": now_iso()}
    await insert("subscription_plans", doc)
    await audit(admin, "plan.create", "plan", doc["id"], request=request)
    return clean(doc)


@router.put("/admin/plans/{pid}")
async def update_plan(pid: str, body: PlanIn, request: Request, admin=Depends(admin_only)):
    await db.subscription_plans.update_one({"id": pid}, {"$set": {**body.model_dump(), "currency": body.currency.upper(), "updated_at": now_iso()}})
    await audit(admin, "plan.update", "plan", pid, request=request)
    return clean(await db.subscription_plans.find_one({"id": pid}, NO_ID))


class RuleIn(BaseModel):
    name: str = Field(min_length=2, max_length=80)
    type: Literal["global", "country", "role", "user", "repeat"] = "global"
    pct: float = Field(ge=0, le=50)
    fixed: float = Field(default=0, ge=0)
    priority: int = Field(default=0, ge=0, le=100)
    country_code: Optional[str] = Field(default=None, max_length=2)
    role: Optional[Literal["brand", "creator", "agency"]] = None
    user_id: Optional[str] = None
    active: bool = True


@router.get("/admin/commission-rules")
async def commission_rules(admin=Depends(admin_only)):
    return clean(await db.commission_rules.find({}, NO_ID).sort("priority", -1).to_list(200))


@router.post("/admin/commission-rules")
async def create_rule(body: RuleIn, request: Request, admin=Depends(admin_only)):
    doc = {"id": new_id("crl"), **body.model_dump(), "created_at": now_iso()}
    await insert("commission_rules", doc)
    await audit(admin, "commission_rule.create", "commission_rule", doc["id"], request=request)
    return clean(doc)


@router.put("/admin/commission-rules/{rid}")
async def update_rule(rid: str, body: RuleIn, request: Request, admin=Depends(admin_only)):
    await db.commission_rules.update_one({"id": rid}, {"$set": {**body.model_dump(), "updated_at": now_iso()}})
    return clean(await db.commission_rules.find_one({"id": rid}, NO_ID))


@router.delete("/admin/commission-rules/{rid}")
async def delete_rule(rid: str, request: Request, admin=Depends(admin_only)):
    await db.commission_rules.delete_one({"id": rid})
    await audit(admin, "commission_rule.delete", "commission_rule", rid, request=request)
    return {"ok": True}


@router.get("/admin/payments")
async def admin_payments(status: Optional[str] = None, kind: Optional[str] = None, admin=Depends(admin_only)):
    q = {}
    if status:
        q["status"] = status
    if kind:
        q["kind"] = kind
    items = await db.payments.find(q, NO_ID).sort("created_at", -1).to_list(500)
    people = await briefs_for([p.get("payer_id") for p in items] + [p.get("creator_id") for p in items])
    for p in items:
        p["payer"], p["creator"] = people.get(p.get("payer_id")), people.get(p.get("creator_id"))
    return clean(items)


@router.get("/admin/payouts")
async def admin_payouts(status: Optional[str] = None, admin=Depends(admin_only)):
    q = {"status": status} if status else {}
    items = await db.payouts.find(q, NO_ID).sort("created_at", -1).to_list(500)
    people = await briefs_for([p["creator_id"] for p in items])
    accounts = {a["user_id"]: a for a in await db.payout_accounts.find({"user_id": {"$in": list(people)}}, NO_ID).to_list(500)}
    for p in items:
        p["creator"] = people.get(p["creator_id"])
        p["account_status"] = (accounts.get(p["creator_id"]) or {}).get("status", "not_set")
    return clean(items)


class MarkPaidIn(BaseModel):
    reference: str = Field(min_length=2, max_length=120)


@router.post("/admin/payouts/{pid}/mark-paid")
async def mark_paid(pid: str, body: MarkPaidIn, request: Request, admin=Depends(admin_only)):
    p = await db.payouts.find_one({"id": pid}, NO_ID)
    if not p:
        raise HTTPException(404, "Payout not found")
    await db.payouts.update_one({"id": pid}, {"$set": {"status": "paid_manual", "reference": body.reference, "paid_at": now_iso(), "paid_by": admin["id"]}})
    await notify(p["creator_id"], "payout_released", "/app/earnings", campaign=p["collaboration_title"],
                 amount=f"{p['currency']} {p['amount']:,.0f}", status="paid")
    await audit(admin, "payout.mark_paid", "payout", pid, {"reference": body.reference}, request)
    return {"ok": True}


@router.post("/admin/payouts/{pid}/retry")
async def retry_payout(pid: str, request: Request, admin=Depends(admin_only)):
    p = await db.payouts.find_one({"id": pid}, NO_ID)
    if not p or p["status"] in ("transferred", "paid_manual"):
        raise HTTPException(400, "Payout cannot be retried")
    account = await db.payout_accounts.find_one({"user_id": p["creator_id"], "status": "active"}, NO_ID)
    pay = await db.payments.find_one({"id": p["payment_id"]}, NO_ID)
    if not account or not pay or not pay.get("provider_payment_id"):
        raise HTTPException(400, "Creator has no active payout account or the payment is not captured")
    try:
        res = pp.transfer(pay["provider_payment_id"], account["linked_account_id"], p["amount"], p["currency"], {"payout_id": pid})
        items = (res or {}).get("items") or []
        await db.payouts.update_one({"id": pid}, {"$set": {"status": "transferred", "transfer_id": items[0]["id"] if items else None, "paid_at": now_iso(), "error": None}})
    except Exception as exc:
        await db.payouts.update_one({"id": pid}, {"$set": {"status": "failed", "error": str(exc)[:300]}})
        raise HTTPException(502, f"Transfer failed: {str(exc)[:160]}")
    await audit(admin, "payout.retry", "payout", pid, request=request)
    return {"ok": True}


@router.get("/admin/promotions")
async def admin_promotions(admin=Depends(admin_only)):
    await pp.expire_sponsorships()
    items = await db.promotions.find({}, NO_ID).sort("created_at", -1).to_list(300)
    people = await briefs_for([p["user_id"] for p in items])
    for p in items:
        p["owner"] = people.get(p["user_id"])
    return clean(items)


class PromoModerateIn(BaseModel):
    action: Literal["approve", "reject"]
    note: str = Field(default="", max_length=500)


@router.post("/admin/promotions/{pid}/moderate")
async def moderate_promotion(pid: str, body: PromoModerateIn, request: Request, admin=Depends(admin_only)):
    p = await db.promotions.find_one({"id": pid}, NO_ID)
    if not p:
        raise HTTPException(404, "Promotion not found")
    status = "active" if body.action == "approve" else "rejected"
    await db.promotions.update_one({"id": pid}, {"$set": {"status": status, "moderation_note": body.note, "moderated_at": now_iso()}})
    await db.campaigns.update_one({"id": p["campaign_id"]}, {"$set": {"sponsored": status == "active", "sponsored_until": p["ends_at"], "sponsored_priority": p.get("priority", 1)}})
    await audit(admin, f"promotion.{body.action}", "promotion", pid, {"note": body.note}, request)
    return {"status": status}


@router.get("/admin/subscriptions")
async def admin_subscriptions(admin=Depends(admin_only)):
    items = await db.subscriptions.find({}, NO_ID).sort("created_at", -1).to_list(300)
    people = await briefs_for([s["user_id"] for s in items])
    for s in items:
        s["user"] = people.get(s["user_id"])
    return clean(items)


@router.get("/admin/revenue")
async def revenue(admin=Depends(admin_only)):
    out = {"commission": {}, "promotions": {}, "subscriptions": {}, "gmv": {}, "pending_payouts": {}, "counts": {}}
    async for p in db.payments.find({"status": {"$in": ["secured", "settled"]}}, NO_ID):
        cur = p["currency"]
        if p["kind"] == "collaboration":
            out["commission"][cur] = round(out["commission"].get(cur, 0) + p.get("commission_amount", 0), 2)
            out["gmv"][cur] = round(out["gmv"].get(cur, 0) + p["amount"], 2)
        elif p["kind"] == "promotion":
            out["promotions"][cur] = round(out["promotions"].get(cur, 0) + p["amount"], 2)
        elif p["kind"] == "subscription":
            out["subscriptions"][cur] = round(out["subscriptions"].get(cur, 0) + p["amount"], 2)
    async for po in db.payouts.find({"status": {"$in": ["pending", "pending_account", "failed"]}}, NO_ID):
        out["pending_payouts"][po["currency"]] = round(out["pending_payouts"].get(po["currency"], 0) + po["amount"], 2)
    out["counts"] = {"payments": await db.payments.count_documents({"status": {"$in": ["secured", "settled"]}}),
                     "failed": await db.payments.count_documents({"status": "failed"}),
                     "payouts_done": await db.payouts.count_documents({"status": {"$in": ["transferred", "paid_manual"]}}),
                     "active_promotions": await db.promotions.count_documents({"status": "active"}),
                     "active_subscriptions": await db.subscriptions.count_documents({"status": "active"})}
    weeks = []
    start = now() - timedelta(weeks=8)
    pays = await db.payments.find({"status": {"$in": ["secured", "settled"]}, "created_at": {"$gte": start.isoformat()}}, NO_ID).to_list(5000)
    for w in range(8):
        ws, we = (start + timedelta(weeks=w)).isoformat(), (start + timedelta(weeks=w + 1)).isoformat()
        wk = [p for p in pays if ws <= p["created_at"] < we]
        weeks.append({"week": ws[:10], "commission": round(sum(p.get("commission_amount", 0) for p in wk if p["kind"] == "collaboration"), 2),
                      "promotions": round(sum(p["amount"] for p in wk if p["kind"] == "promotion"), 2),
                      "subscriptions": round(sum(p["amount"] for p in wk if p["kind"] == "subscription"), 2)})
    out["weekly"] = weeks
    out["provider_configured"] = pp.configured()
    return out
