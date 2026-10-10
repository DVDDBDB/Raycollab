import os
import math
import time
import uuid
import logging
from pathlib import Path
from datetime import datetime, timezone

from dotenv import load_dotenv

load_dotenv(Path(__file__).parent / ".env")

import jwt  # noqa: E402
from fastapi import Request, HTTPException, Depends  # noqa: E402
from motor.motor_asyncio import AsyncIOMotorClient  # noqa: E402

logger = logging.getLogger("raycollab")
client = AsyncIOMotorClient(os.environ["MONGO_URL"])
db = client[os.environ["DB_NAME"]]
JWT_ALGORITHM = "HS256"
NO_ID = {"_id": 0}
USER_SAFE = {"_id": 0, "password_hash": 0}


def now():
    return datetime.now(timezone.utc)


def now_iso():
    return now().isoformat()


def new_id(prefix):
    return f"{prefix}_{uuid.uuid4().hex[:12]}"


def parse_dt(value):
    if isinstance(value, str):
        value = datetime.fromisoformat(value)
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    return value


def clean(doc):
    if isinstance(doc, list):
        return [clean(d) for d in doc]
    if isinstance(doc, dict):
        return {k: clean(v) for k, v in doc.items() if k not in ("_id", "password_hash")}
    return doc


async def insert(collection, doc):
    await db[collection].insert_one(dict(doc))
    return doc


async def _resolve_token(token):
    try:
        payload = jwt.decode(token, os.environ["JWT_SECRET"], algorithms=[JWT_ALGORITHM])
        if payload.get("type") != "access":
            return None, False
        return await db.users.find_one({"id": payload["sub"]}, USER_SAFE), False
    except jwt.ExpiredSignatureError:
        return None, True
    except jwt.InvalidTokenError:
        pass
    sess = await db.user_sessions.find_one({"session_token": token}, NO_ID)
    if not sess:
        return None, False
    if parse_dt(sess["expires_at"]) < now():
        return None, True
    return await db.users.find_one({"id": sess["user_id"]}, USER_SAFE), False


async def get_optional_user(request: Request):
    tokens = [request.cookies.get("access_token"), request.cookies.get("session_token")]
    header = request.headers.get("Authorization", "")
    if header.startswith("Bearer "):
        tokens.append(header[7:])
    expired = False
    for token in filter(None, tokens):
        user, was_expired = await _resolve_token(token)
        expired = expired or was_expired
        if user:
            if user.get("status") == "suspended":
                raise HTTPException(403, "Your account is suspended. Please contact support.")
            return user
    request.state.token_expired = expired
    return None


async def get_current_user(request: Request):
    user = await get_optional_user(request)
    if not user:
        expired = getattr(request.state, "token_expired", False)
        raise HTTPException(401, "Token expired" if expired else "Not authenticated")
    return user


def require_roles(*roles):
    async def dependency(user=Depends(get_current_user)):
        if user.get("role") not in roles:
            raise HTTPException(403, "This action is not available for your role")
        return user
    return dependency


admin_only = require_roles("admin")


def client_ip(request: Request):
    fwd = request.headers.get("x-forwarded-for")
    if fwd:
        return fwd.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


_buckets = {}


def rate_limit(key, limit, window_sec):
    t = time.time()
    hits = [x for x in _buckets.get(key, []) if x > t - window_sec]
    if len(hits) >= limit:
        raise HTTPException(429, "Too many requests. Please slow down and try again shortly.")
    hits.append(t)
    _buckets[key] = hits


async def audit(actor, action, target_type, target_id=None, details=None, request=None):
    await insert("audit_logs", {
        "id": new_id("aud"),
        "actor_id": (actor or {}).get("id"),
        "actor_email": (actor or {}).get("email"),
        "actor_role": (actor or {}).get("role"),
        "action": action,
        "target_type": target_type,
        "target_id": target_id,
        "details": details or {},
        "ip": client_ip(request) if request else None,
        "created_at": now_iso(),
    })


class _SafeDict(dict):
    def __missing__(self, key):
        return ""


def _fmt(text, ctx):
    try:
        return text.format_map(_SafeDict(ctx))
    except (ValueError, IndexError):
        return text


async def notify(user_id, key, link=None, **ctx):
    tpl = await db.notification_templates.find_one({"key": key}, NO_ID) or {}
    if tpl and not tpl.get("enabled", True):
        return
    await insert("notifications", {
        "id": new_id("ntf"), "user_id": user_id, "type": key,
        "title": _fmt(tpl.get("title", key.replace("_", " ").title()), ctx),
        "body": _fmt(tpl.get("body", ""), ctx),
        "link": link, "read": False, "created_at": now_iso(),
    })


async def get_settings():
    return await db.platform_settings.find_one({"id": "global"}, NO_ID) or {}


def haversine(a, b):
    lat1, lng1, lat2, lng2 = map(math.radians, [a["lat"], a["lng"], b["lat"], b["lng"]])
    h = math.sin((lat2 - lat1) / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin((lng2 - lng1) / 2) ** 2
    return 6371.0 * 2 * math.asin(math.sqrt(h))


def normalize_location(loc):
    if not loc:
        return None
    lat, lng = loc.get("lat"), loc.get("lng")
    if not isinstance(lat, (int, float)) or not isinstance(lng, (int, float)):
        raise HTTPException(422, "Please select a city from the suggestions list")
    return {
        "place_id": loc.get("place_id"),
        "city": loc.get("city") or loc.get("name"),
        "state": loc.get("state"),
        "country": loc.get("country"),
        "country_code": (loc.get("country_code") or "").upper(),
        "lat": float(lat), "lng": float(lng),
        "source": loc.get("source", "google"),
    }


def geo_point(loc):
    return {"pt": {"type": "Point", "coordinates": [loc["lng"], loc["lat"]]}}


def public_user(u):
    loc = u.get("location") or {}
    show_city = (u.get("privacy") or {}).get("show_city", True)
    keys = ("city", "state", "country", "country_code", "place_id", "lat", "lng") if show_city else ("country", "country_code")
    return {
        "id": u["id"], "name": u.get("name"), "role": u.get("role"),
        "picture": u.get("picture") or (u.get("profile") or {}).get("avatar_url"),
        "location": {k: loc.get(k) for k in keys} if loc else None,
        "languages": u.get("languages", []), "timezone": u.get("timezone"),
        "verified": u.get("verified", False), "verification": u.get("verification", {}),
        "is_demo": u.get("is_demo", False), "profile": u.get("profile", {}),
        "created_at": u.get("created_at"),
    }


def user_brief(u):
    if not u:
        return None
    loc = u.get("location") or {}
    return {"id": u["id"], "name": u.get("name"), "role": u.get("role"),
            "picture": u.get("picture") or (u.get("profile") or {}).get("avatar_url"),
            "verified": u.get("verified", False), "is_demo": u.get("is_demo", False),
            "city": loc.get("city"), "country": loc.get("country")}


async def briefs_for(ids):
    ids = list({i for i in ids if i})
    users = await db.users.find({"id": {"$in": ids}}, USER_SAFE).to_list(len(ids) or 1)
    return {u["id"]: user_brief(u) for u in users}


async def batch_stats(ids):
    out = {i: {"rating_avg": None, "review_count": 0, "successful_projects": 0, "successfully_paid_projects": 0} for i in ids}
    if not ids:
        return out
    async for r in db.reviews.aggregate([
        {"$match": {"reviewee_id": {"$in": ids}, "status": "published"}},
        {"$group": {"_id": "$reviewee_id", "avg": {"$avg": "$rating"}, "count": {"$sum": 1}}},
    ]):
        out[r["_id"]].update(rating_avg=round(r["avg"], 2), review_count=r["count"])
    for field in ("brand_id", "creator_id"):
        async for r in db.collaborations.aggregate([
            {"$match": {field: {"$in": ids}, "status": "completed"}},
            {"$group": {"_id": f"${field}", "n": {"$sum": 1}}},
        ]):
            out[r["_id"]]["successful_projects"] += r["n"]
    async for r in db.payments.aggregate([
        {"$match": {"brand_id": {"$in": ids}, "kind": "collaboration", "status": "settled", "provider_confirmed": True}},
        {"$group": {"_id": {"b": "$brand_id", "c": "$collaboration_id"}}},
        {"$group": {"_id": "$_id.b", "n": {"$sum": 1}}},
    ]):
        out[r["_id"]]["successfully_paid_projects"] = r["n"]
    return out


async def user_stats(user_id):
    return (await batch_stats([user_id]))[user_id]
