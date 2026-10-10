import re

from core import db, haversine, batch_stats, public_user, briefs_for, USER_SAFE, NO_ID

EARTH_KM = 6378.1


def _range(r):
    if not r or (r.get("min") is None and r.get("max") is None):
        return None
    lo = float(r.get("min") or 0)
    hi = float(r.get("max") if r.get("max") is not None else lo)
    return (lo, max(lo, hi), (r.get("currency") or "").upper())


def same_city(a, b):
    if a.get("place_id") and a.get("place_id") == b.get("place_id"):
        return True
    return bool(a.get("city")) and (a.get("city") or "").lower() == (b.get("city") or "").lower() \
        and (a.get("country_code") or "") == (b.get("country_code") or "")


def loc_list(*items):
    out = []
    for it in items:
        if isinstance(it, list):
            out += [x for x in it if x and x.get("lat") is not None]
        elif it and it.get("lat") is not None:
            out.append(it)
    return out


def user_ctx(u, base=None):
    p = u.get("profile") or {}
    budget = p.get("budget_range") if u.get("role") == "brand" else p.get("rate_card")
    remote = p.get("remote_available") if u.get("role") == "creator" else p.get("remote_ok", True)
    return {
        "locations": [base] if base else loc_list(u.get("location"), p.get("service_cities", []), p.get("branches", [])),
        "categories": {c.lower() for c in p.get("categories", [])},
        "budget": _range(budget),
        "languages": {lang.lower() for lang in u.get("languages", [])},
        "remote": bool(remote),
    }


def campaign_ctx(c):
    return {
        "locations": loc_list(c.get("target_cities", [])) or loc_list(c.get("owner_location")),
        "categories": {x.lower() for x in c.get("categories", [])},
        "budget": _range({"min": c.get("budget_min"), "max": c.get("budget_max"), "currency": c.get("currency")}),
        "languages": set(),
        "remote": bool(c.get("remote_ok")),
    }


def location_part(bases, targets, remote):
    best = None
    for b in bases:
        for t in targets:
            d = haversine(b, t)
            if same_city(b, t):
                cand = (30, f"Same city · {t.get('city')}")
            elif d <= 50:
                cand = (26, f"Nearby · {round(d)} km away")
            elif d <= 150:
                cand = (20, f"In your region · {round(d)} km")
            elif b.get("state") and b.get("state") == t.get("state") and b.get("country_code") == t.get("country_code"):
                cand = (16, f"Same state · {t.get('state')}")
            elif b.get("country_code") and b.get("country_code") == t.get("country_code"):
                cand = (11, f"Same country · {t.get('country')}")
            else:
                cand = (3, f"International · {t.get('country') or 'abroad'}")
            if best is None or cand[0] > best[0] or (cand[0] == best[0] and d < best[2]):
                best = (cand[0], cand[1], d)
    if best is None:
        return (8, "Remote-friendly", None) if remote else (4, "Location not set", None)
    if best[0] < 11 and remote:
        return (8, "Open to remote collaboration", best[2])
    return best


def score(ctx, tgt, stats=None, verified=False):
    loc_pts, loc_label, dist = location_part(ctx["locations"], tgt["locations"], ctx["remote"] and tgt["remote"])
    reasons = [loc_label]
    if ctx["categories"]:
        overlap = ctx["categories"] & tgt["categories"]
        cat = round(30 * len(overlap) / len(ctx["categories"])) if overlap else 0
        if overlap:
            reasons.append("Category match: " + ", ".join(sorted(overlap)))
    else:
        cat = 10
    b1, b2 = ctx["budget"], tgt["budget"]
    if b1 and b2 and b1[2] == b2[2]:
        overlap_ok = b1[0] <= b2[1] and b2[0] <= b1[1]
        bud = 15 if overlap_ok else 3
        reasons.append("Budget and rates overlap" if overlap_ok else "Budget and rates differ")
    else:
        bud = 6
    lang = 5 if ctx["languages"] & tgt["languages"] else 0
    if lang:
        reasons.append("Shared language")
    stats = stats or {}
    rating = round((stats.get("rating_avg") or 0) / 5 * 10) if stats.get("review_count") else 0
    ver = 5 if verified else 0
    if verified:
        reasons.append("Verified")
    proj = min(stats.get("successful_projects", 0), 5)
    total = min(100, loc_pts + cat + bud + lang + rating + ver + proj)
    return {"score": total, "reasons": reasons, "location_label": loc_label,
            "distance_km": round(dist, 1) if dist is not None else None,
            "breakdown": {"location": loc_pts, "category": cat, "budget": bud, "language": lang,
                          "rating": rating, "verified": ver, "track_record": proj}}


def scope_query(scope, ref, radius_km, primary, lists, remote_fields, country_field=None):
    if scope in ("smart", "worldwide") or (not ref and scope != "remote"):
        return {}
    if scope == "remote":
        return {"$or": [{f: True} for f in remote_fields]}
    cc = ref.get("country_code")
    if scope == "city":
        conds = [{f"{primary}.city": ref.get("city"), f"{primary}.country_code": cc}]
        if ref.get("place_id"):
            conds.append({f"{primary}.place_id": ref["place_id"]})
        conds += [{lst: {"$elemMatch": {"city": ref.get("city"), "country_code": cc}}} for lst in lists]
        return {"$or": conds}
    if scope == "radius":
        return {"geo_points.pt": {"$geoWithin": {"$centerSphere": [[ref["lng"], ref["lat"]], float(radius_km) / EARTH_KM]}}}
    if scope == "state":
        conds = [{f"{primary}.state": ref.get("state"), f"{primary}.country_code": cc}]
        conds += [{lst: {"$elemMatch": {"state": ref.get("state"), "country_code": cc}}} for lst in lists]
        return {"$or": conds}
    if scope == "country":
        conds = [{f"{primary}.country_code": cc}] + [{f"{lst}.country_code": cc} for lst in lists]
        if country_field:
            conds.append({country_field: cc})
        return {"$or": conds}
    return {}


def _sort(items):
    items.sort(key=lambda x: (-x["match"]["score"],
                              x["match"]["distance_km"] if x["match"]["distance_km"] is not None else 1e9))


def _context(viewer, base, campaign):
    if campaign:
        ctx = campaign_ctx(campaign)
        if base:
            ctx["locations"] = [base]
    elif viewer and viewer.get("role") in ("brand", "creator", "agency"):
        ctx = user_ctx(viewer, base)
    else:
        ctx = {"locations": [base] if base else [], "categories": set(), "budget": None, "languages": set(), "remote": True}
    return ctx


async def discover_users(viewer, role, p, campaign=None):
    base = p.get("base")
    ctx = _context(viewer, base, campaign)
    ref = ctx["locations"][0] if ctx["locations"] else None
    scope = p.get("scope") or "smart"
    clauses = [{"role": role, "onboarded": True, "status": "active", "privacy.profile_public": {"$ne": False}}]
    if viewer:
        clauses.append({"id": {"$ne": viewer["id"]}})
    sq = scope_query(scope, ref, p.get("radius_km") or 50, "location", ["profile.service_cities", "profile.branches"],
                     ["profile.remote_available", "profile.remote_ok"])
    if sq:
        clauses.append(sq)
    if p.get("q"):
        rx = {"$regex": re.escape(p["q"]), "$options": "i"}
        clauses.append({"$or": [{"name": rx}, {"profile.headline": rx}, {"profile.company_name": rx},
                                {"profile.categories": rx}, {"location.city": rx}, {"profile.industry": rx}]})
    if p.get("category"):
        clauses.append({"profile.categories": {"$regex": f"^{re.escape(p['category'])}$", "$options": "i"}})
    if p.get("platform"):
        clauses.append({"profile.platforms": p["platform"]})
    if p.get("verified"):
        clauses.append({"verified": True})
    if p.get("min_followers"):
        clauses.append({"profile.total_followers": {"$gte": p["min_followers"]}})
    if p.get("max_rate"):
        clauses.append({"profile.rate_card.min": {"$lte": p["max_rate"]}})
    docs = await db.users.find({"$and": clauses}, USER_SAFE).limit(400).to_list(400)
    stats = await batch_stats([d["id"] for d in docs])
    items = [{**public_user(d), "stats": stats[d["id"]],
              "match": score(ctx, user_ctx(d), stats[d["id"]], d.get("verified"))} for d in docs]
    _sort(items)
    limit = min(int(p.get("limit") or 48), 100)
    return {"items": items[:limit], "total": len(items), "scope": scope,
            "reference": {k: ref.get(k) for k in ("city", "state", "country", "country_code")} if ref else None}


async def discover_campaigns(viewer, p):
    base = p.get("base")
    ctx = _context(viewer, base, None)
    ref = ctx["locations"][0] if ctx["locations"] else None
    scope = p.get("scope") or "smart"
    clauses = [{"status": "active", "type": p["type"]}]
    if viewer:
        clauses.append({"owner_id": {"$ne": viewer["id"]}})
    sq = scope_query(scope, ref, p.get("radius_km") or 50, "owner_location", ["target_cities"], ["remote_ok"],
                     country_field="target_countries")
    if sq:
        clauses.append(sq)
    if p.get("q"):
        rx = {"$regex": re.escape(p["q"]), "$options": "i"}
        clauses.append({"$or": [{"title": rx}, {"description": rx}, {"categories": rx}, {"target_industries": rx}]})
    if p.get("category"):
        clauses.append({"categories": {"$regex": f"^{re.escape(p['category'])}$", "$options": "i"}})
    if p.get("platform"):
        clauses.append({"platforms": p["platform"]})
    docs = await db.campaigns.find({"$and": clauses}, NO_ID).limit(400).to_list(400)
    owners = await briefs_for([d["owner_id"] for d in docs])
    saved = set()
    if viewer:
        saved = {s["campaign_id"] for s in await db.saved_campaigns.find({"user_id": viewer["id"]}, NO_ID).to_list(1000)}
    items = []
    for d in docs:
        d.pop("geo_points", None)
        owner = owners.get(d["owner_id"]) or {}
        items.append({**d, "owner": owner, "saved": d["id"] in saved,
                      "match": score(ctx, campaign_ctx(d), None, owner.get("verified"))})
    _sort(items)
    limit = min(int(p.get("limit") or 48), 100)
    return {"items": items[:limit], "total": len(items), "scope": scope,
            "reference": {k: ref.get(k) for k in ("city", "state", "country", "country_code")} if ref else None}
