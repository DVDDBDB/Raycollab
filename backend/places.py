import os
import re

import httpx
from fastapi import APIRouter, HTTPException, Query, Request

from core import rate_limit, client_ip, haversine

router = APIRouter(prefix="/api/places", tags=["places"])
PLACES = "https://places.googleapis.com/v1"

_RAW = [
    ("Mumbai", "Maharashtra", "India", "IN", 19.0760, 72.8777), ("Navi Mumbai", "Maharashtra", "India", "IN", 19.0330, 73.0297),
    ("Thane", "Maharashtra", "India", "IN", 19.2183, 72.9781), ("Pune", "Maharashtra", "India", "IN", 18.5204, 73.8567),
    ("Nagpur", "Maharashtra", "India", "IN", 21.1458, 79.0882), ("New Delhi", "Delhi", "India", "IN", 28.6139, 77.2090),
    ("Gurugram", "Haryana", "India", "IN", 28.4595, 77.0266), ("Noida", "Uttar Pradesh", "India", "IN", 28.5355, 77.3910),
    ("Lucknow", "Uttar Pradesh", "India", "IN", 26.8467, 80.9462), ("Bengaluru", "Karnataka", "India", "IN", 12.9716, 77.5946),
    ("Mysuru", "Karnataka", "India", "IN", 12.2958, 76.6394), ("Hyderabad", "Telangana", "India", "IN", 17.3850, 78.4867),
    ("Chennai", "Tamil Nadu", "India", "IN", 13.0827, 80.2707), ("Coimbatore", "Tamil Nadu", "India", "IN", 11.0168, 76.9558),
    ("Kolkata", "West Bengal", "India", "IN", 22.5726, 88.3639), ("Ahmedabad", "Gujarat", "India", "IN", 23.0225, 72.5714),
    ("Surat", "Gujarat", "India", "IN", 21.1702, 72.8311), ("Jaipur", "Rajasthan", "India", "IN", 26.9124, 75.7873),
    ("Chandigarh", "Chandigarh", "India", "IN", 30.7333, 76.7794), ("Kochi", "Kerala", "India", "IN", 9.9312, 76.2673),
    ("Panaji", "Goa", "India", "IN", 15.4909, 73.8278), ("Indore", "Madhya Pradesh", "India", "IN", 22.7196, 75.8577),
    ("New York", "New York", "United States", "US", 40.7128, -74.0060), ("Los Angeles", "California", "United States", "US", 34.0522, -118.2437),
    ("San Francisco", "California", "United States", "US", 37.7749, -122.4194), ("Chicago", "Illinois", "United States", "US", 41.8781, -87.6298),
    ("Miami", "Florida", "United States", "US", 25.7617, -80.1918), ("Austin", "Texas", "United States", "US", 30.2672, -97.7431),
    ("Houston", "Texas", "United States", "US", 29.7604, -95.3698), ("Seattle", "Washington", "United States", "US", 47.6062, -122.3321),
    ("London", "England", "United Kingdom", "GB", 51.5074, -0.1278), ("Manchester", "England", "United Kingdom", "GB", 53.4808, -2.2426),
    ("Birmingham", "England", "United Kingdom", "GB", 52.4862, -1.8904), ("Edinburgh", "Scotland", "United Kingdom", "GB", 55.9533, -3.1883),
    ("Dubai", "Dubai", "United Arab Emirates", "AE", 25.2048, 55.2708), ("Abu Dhabi", "Abu Dhabi", "United Arab Emirates", "AE", 24.4539, 54.3773),
    ("Sharjah", "Sharjah", "United Arab Emirates", "AE", 25.3463, 55.4209), ("Riyadh", "Riyadh", "Saudi Arabia", "SA", 24.7136, 46.6753),
    ("Singapore", "Singapore", "Singapore", "SG", 1.3521, 103.8198), ("Sydney", "New South Wales", "Australia", "AU", -33.8688, 151.2093),
    ("Melbourne", "Victoria", "Australia", "AU", -37.8136, 144.9631), ("Toronto", "Ontario", "Canada", "CA", 43.6532, -79.3832),
    ("Vancouver", "British Columbia", "Canada", "CA", 49.2827, -123.1207), ("Berlin", "Berlin", "Germany", "DE", 52.5200, 13.4050),
    ("Munich", "Bavaria", "Germany", "DE", 48.1351, 11.5820), ("Paris", "Île-de-France", "France", "FR", 48.8566, 2.3522),
    ("Madrid", "Community of Madrid", "Spain", "ES", 40.4168, -3.7038), ("Barcelona", "Catalonia", "Spain", "ES", 41.3874, 2.1686),
    ("Milan", "Lombardy", "Italy", "IT", 45.4642, 9.1900), ("Rome", "Lazio", "Italy", "IT", 41.9028, 12.4964),
    ("Amsterdam", "North Holland", "Netherlands", "NL", 52.3676, 4.9041), ("Tokyo", "Tokyo", "Japan", "JP", 35.6762, 139.6503),
    ("Osaka", "Osaka", "Japan", "JP", 34.6937, 135.5023), ("Seoul", "Seoul", "South Korea", "KR", 37.5665, 126.9780),
    ("São Paulo", "São Paulo", "Brazil", "BR", -23.5505, -46.6333), ("Rio de Janeiro", "Rio de Janeiro", "Brazil", "BR", -22.9068, -43.1729),
    ("Mexico City", "Mexico City", "Mexico", "MX", 19.4326, -99.1332), ("Jakarta", "Jakarta", "Indonesia", "ID", -6.2088, 106.8456),
    ("Bangkok", "Bangkok", "Thailand", "TH", 13.7563, 100.5018), ("Kuala Lumpur", "Kuala Lumpur", "Malaysia", "MY", 3.1390, 101.6869),
    ("Manila", "Metro Manila", "Philippines", "PH", 14.5995, 120.9842), ("Lagos", "Lagos", "Nigeria", "NG", 6.5244, 3.3792),
    ("Nairobi", "Nairobi", "Kenya", "KE", -1.2921, 36.8219), ("Johannesburg", "Gauteng", "South Africa", "ZA", -26.2041, 28.0473),
    ("Cape Town", "Western Cape", "South Africa", "ZA", -33.9249, 18.4241), ("Cairo", "Cairo", "Egypt", "EG", 30.0444, 31.2357),
    ("Istanbul", "Istanbul", "Turkey", "TR", 41.0082, 28.9784), ("Karachi", "Sindh", "Pakistan", "PK", 24.8607, 67.0011),
    ("Lahore", "Punjab", "Pakistan", "PK", 31.5204, 74.3587), ("Dhaka", "Dhaka", "Bangladesh", "BD", 23.8103, 90.4125),
    ("Colombo", "Western Province", "Sri Lanka", "LK", 6.9271, 79.8612), ("Kathmandu", "Bagmati", "Nepal", "NP", 27.7172, 85.3240),
]


def _slug(*parts):
    return re.sub(r"[^a-z0-9]+", "-", "-".join(parts).lower()).strip("-")


SANDBOX_CITIES = [
    {"place_id": "sbx_" + _slug(c, cc), "city": c, "name": c, "state": s, "country": co, "country_code": cc,
     "lat": la, "lng": ln, "source": "sandbox"}
    for c, s, co, cc, la, ln in _RAW
]
_BY_ID = {c["place_id"]: c for c in SANDBOX_CITIES}


def sandbox_city(name, cc):
    return next(c for c in SANDBOX_CITIES if c["city"] == name and c["country_code"] == cc)


def _key():
    return os.environ["GOOGLE_PLACES_API_KEY"].strip()


def mode():
    return "google" if _key() else "sandbox"


async def _google(method, url, field_mask, body=None):
    headers = {"X-Goog-Api-Key": _key(), "X-Goog-FieldMask": field_mask, "Content-Type": "application/json"}
    async with httpx.AsyncClient(timeout=8) as c:
        r = await c.request(method, url, json=body, headers=headers)
    if r.status_code >= 400:
        raise HTTPException(502, "City search service is unavailable right now")
    return r.json()


def _component(comps, wanted):
    for c in comps:
        if wanted in c.get("types", []):
            return c.get("longText"), c.get("shortText")
    return None, None


def _normalize_google(data):
    loc = data.get("location") or {}
    if not isinstance(loc.get("latitude"), (int, float)):
        raise HTTPException(422, "Selected place has no usable coordinates")
    comps = data.get("addressComponents", [])
    country, cc = _component(comps, "country")
    state, _ = _component(comps, "administrative_area_level_1")
    city, _ = _component(comps, "locality")
    city = city or _component(comps, "postal_town")[0] or _component(comps, "administrative_area_level_2")[0]
    name = (data.get("displayName") or {}).get("text", "")
    return {"place_id": data["id"], "name": name, "city": city or name, "state": state, "country": country,
            "country_code": cc, "lat": loc["latitude"], "lng": loc["longitude"], "source": "google"}


@router.get("/status")
async def status():
    return {"mode": mode()}


@router.get("/autocomplete")
async def autocomplete(request: Request, q: str = Query(min_length=1, max_length=100), session_token: str = None):
    rate_limit(f"places:{client_ip(request)}", 120, 60)
    if mode() == "sandbox":
        ql = q.lower().strip()
        hits = [c for c in SANDBOX_CITIES if c["city"].lower().startswith(ql)]
        hits += [c for c in SANDBOX_CITIES if c not in hits and ql in f"{c['city']} {c['state']} {c['country']}".lower()]
        return {"mode": "sandbox", "suggestions": [
            {"place_id": c["place_id"], "description": f"{c['city']}, {c['state']}, {c['country']}"} for c in hits[:8]]}
    body = {"input": q, "includedPrimaryTypes": ["(cities)"]}
    if session_token:
        body["sessionToken"] = session_token
    data = await _google("POST", f"{PLACES}/places:autocomplete",
                         "suggestions.placePrediction.placeId,suggestions.placePrediction.text", body)
    out = []
    for s in data.get("suggestions", []):
        p = s.get("placePrediction")
        if p:
            out.append({"place_id": p.get("placeId"), "description": p.get("text", {}).get("text", "")})
    return {"mode": "google", "suggestions": out}


@router.get("/details/{place_id}")
async def details(place_id: str, request: Request, session_token: str = None):
    rate_limit(f"places:{client_ip(request)}", 120, 60)
    if place_id.startswith("sbx_"):
        if place_id not in _BY_ID:
            raise HTTPException(404, "City not found")
        return _BY_ID[place_id]
    if mode() == "sandbox":
        raise HTTPException(400, "Google Places is not configured")
    url = f"{PLACES}/places/{place_id}" + (f"?sessionToken={session_token}" if session_token else "")
    data = await _google("GET", url, "id,displayName,location,addressComponents")
    return _normalize_google(data)


@router.get("/nearby")
async def nearby(request: Request, lat: float = Query(ge=-90, le=90), lng: float = Query(ge=-180, le=180)):
    rate_limit(f"places:{client_ip(request)}", 30, 60)
    if mode() == "sandbox":
        point = {"lat": lat, "lng": lng}
        return min(SANDBOX_CITIES, key=lambda c: haversine(point, c))
    body = {"includedTypes": ["locality"], "maxResultCount": 1,
            "locationRestriction": {"circle": {"center": {"latitude": lat, "longitude": lng}, "radius": 30000.0}}}
    data = await _google("POST", f"{PLACES}/places:searchNearby",
                         "places.id,places.displayName,places.location,places.addressComponents", body)
    places = data.get("places") or []
    if not places:
        raise HTTPException(404, "No city found near your location")
    return _normalize_google(places[0])
