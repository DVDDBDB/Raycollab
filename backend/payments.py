import os
import hmac
import hashlib

import razorpay
from fastapi import HTTPException

from core import db, new_id, now, now_iso, insert, notify, get_settings, NO_ID, USER_SAFE, logger

NOT_READY = "Payments are awaiting provider setup. The administrator needs to add the Razorpay keys."


def _keys():
    return os.environ.get("RAZORPAY_KEY_ID", "").strip(), os.environ.get("RAZORPAY_KEY_SECRET", "").strip()


def configured():
    k, s = _keys()
    return bool(k and s)


def key_id():
    return _keys()[0]


def client():
    if not configured():
        raise HTTPException(503, NOT_READY)
    return razorpay.Client(auth=_keys())


def paise(amount):
    return int(round(float(amount) * 100))


def create_order(amount, currency, receipt, notes):
    try:
        return client().order.create({"amount": paise(amount), "currency": currency, "receipt": receipt[:40],
                                      "notes": notes, "payment_capture": 1})
    except HTTPException:
        raise
    except Exception as exc:
        logger.exception("Razorpay order failed: %s", exc)
        raise HTTPException(502, "The payment provider could not create the order. Please try again.")


def verify_signature(order_id, payment_id, signature):
    _, secret = _keys()
    expected = hmac.new(secret.encode(), f"{order_id}|{payment_id}".encode(), hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, signature or "")


def verify_webhook(body, signature):
    secret = os.environ.get("RAZORPAY_WEBHOOK_SECRET", "").strip()
    if not secret:
        return False
    expected = hmac.new(secret.encode(), body, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, signature or "")


def transfer(payment_id, account_id, amount, currency, notes):
    return client().payment.transfer(payment_id, {"transfers": [{"account": account_id, "amount": paise(amount),
                                                                  "currency": currency, "notes": notes, "on_hold": 0}]})


async def resolve_commission(brand, creator):
    settings = await get_settings()
    rules = await db.commission_rules.find({"active": True}, NO_ID).sort("priority", -1).to_list(200)
    repeat = await db.collaborations.count_documents({"brand_id": brand["id"], "creator_id": creator["id"], "status": "completed"})
    cc = ((brand.get("location") or {}).get("country_code") or "").upper()
    for r in rules:
        t = r.get("type")
        if (t == "user" and r.get("user_id") in (brand["id"], creator["id"])) or \
           (t == "repeat" and repeat > 0) or \
           (t == "country" and (r.get("country_code") or "").upper() == cc) or \
           (t == "role" and r.get("role") in ("brand", "creator")) or t == "global":
            return {"pct": float(r.get("pct", 0)), "fixed": float(r.get("fixed") or 0),
                    "rule": {"type": t, "id": r["id"], "name": r.get("name"), "priority": r.get("priority", 0)}}
    return {"pct": float(settings.get("default_commission_pct", 10)), "fixed": 0.0,
            "rule": {"type": "global_default", "settings_version": settings.get("version", 1)}}


async def release_milestone_payout(col, ms):
    pay = await db.payments.find_one({"collaboration_id": col["id"], "kind": "collaboration",
                                      "status": {"$in": ["secured", "settled"]}}, NO_ID)
    if not pay:
        return None
    if await db.payouts.find_one({"collaboration_id": col["id"], "milestone_id": ms["id"]}):
        return None
    pct = float(pay.get("commission_pct", 0))
    amount = round(float(ms["amount"]) * (1 - pct / 100), 2)
    account = await db.payout_accounts.find_one({"user_id": col["creator_id"], "status": "active"}, NO_ID)
    payout = {"id": new_id("pyo"), "collaboration_id": col["id"], "collaboration_title": col["title"], "milestone_id": ms["id"],
              "milestone_title": ms["title"], "creator_id": col["creator_id"], "brand_id": col["brand_id"], "payment_id": pay["id"],
              "gross_amount": float(ms["amount"]), "commission_pct": pct, "amount": amount, "currency": pay["currency"],
              "status": "pending_account" if not account else "pending", "transfer_id": None, "reference": None,
              "created_at": now_iso(), "paid_at": None, "error": None}
    if account and configured() and pay.get("provider_payment_id"):
        try:
            res = transfer(pay["provider_payment_id"], account["linked_account_id"], amount, pay["currency"],
                           {"collaboration_id": col["id"], "milestone": ms["title"]})
            items = (res or {}).get("items") or []
            payout.update(status="transferred", transfer_id=items[0]["id"] if items else None, paid_at=now_iso())
        except Exception as exc:
            logger.warning("Route transfer failed: %s", exc)
            payout.update(status="failed", error=str(exc)[:300])
    await insert("payouts", payout)
    await notify(col["creator_id"], "payout_released", "/app/earnings", campaign=col["title"],
                 amount=f"{pay['currency']} {amount:,.0f}", status=payout["status"].replace("_", " "))
    remaining = [m for m in col["milestones"] if m["status"] != "approved"]
    if not remaining:
        await db.payments.update_one({"id": pay["id"]}, {"$set": {"status": "settled", "settled_at": now_iso()}})
        await db.collaborations.update_one({"id": col["id"]}, {"$set": {"payment_status": "released"}})
    return payout


async def activate_payment(pay, provider_payment_id, source):
    if pay["status"] in ("secured", "settled"):
        return pay
    sets = {"status": "secured", "provider_payment_id": provider_payment_id, "provider_confirmed": True,
            "confirmed_at": now_iso(), "confirmed_via": source}
    await db.payments.update_one({"id": pay["id"]}, {"$set": sets})
    pay = {**pay, **sets}
    if pay["kind"] == "collaboration":
        await db.collaborations.update_one({"id": pay["collaboration_id"]}, {"$set": {"payment_status": "secured"}})
        col = await db.collaborations.find_one({"id": pay["collaboration_id"]}, NO_ID)
        if col:
            await notify(col["creator_id"], "payment_secured", f"/app/collaborations/{col['id']}", campaign=col["title"])
            for m in col["milestones"]:
                if m["status"] == "approved":
                    await release_milestone_payout(col, m)
    elif pay["kind"] == "promotion":
        promo = await db.promotions.find_one({"id": pay["promotion_id"]}, NO_ID)
        if promo:
            settings = await get_settings()
            status = "pending_moderation" if settings.get("campaign_moderation_required") else "active"
            await db.promotions.update_one({"id": promo["id"]}, {"$set": {"status": status, "paid_at": now_iso()}})
            if status == "active":
                await db.campaigns.update_one({"id": promo["campaign_id"]}, {"$set": {"sponsored": True, "sponsored_until": promo["ends_at"],
                                                                                      "sponsored_priority": promo.get("priority", 1)}})
    elif pay["kind"] == "subscription":
        sub = await db.subscriptions.find_one({"id": pay["subscription_id"]}, NO_ID)
        if sub:
            await db.subscriptions.update_one({"id": sub["id"]}, {"$set": {"status": "active", "paid_at": now_iso()}})
            await db.users.update_one({"id": sub["user_id"]}, {"$set": {"featured_until": sub["ends_at"], "featured_plan": sub["plan_name"]}})
    return pay


def period_days(period):
    return {"monthly": 30, "quarterly": 90, "annual": 365}.get(period, 30)


async def expire_sponsorships():
    today = now_iso()
    async for p in db.promotions.find({"status": "active", "ends_at": {"$lt": today}}, NO_ID):
        await db.promotions.update_one({"id": p["id"]}, {"$set": {"status": "expired"}})
        await db.campaigns.update_one({"id": p["campaign_id"]}, {"$set": {"sponsored": False}})
    async for s in db.subscriptions.find({"status": "active", "ends_at": {"$lt": today}}, NO_ID):
        await db.subscriptions.update_one({"id": s["id"]}, {"$set": {"status": "expired"}})
        await db.users.update_one({"id": s["user_id"], "featured_until": s["ends_at"]}, {"$set": {"featured_until": None, "featured_plan": None}})


async def creator_for(col):
    return await db.users.find_one({"id": col["creator_id"]}, USER_SAFE)
