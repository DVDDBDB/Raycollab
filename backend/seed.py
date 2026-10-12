import os
from datetime import timedelta

from core import db, new_id, now, now_iso, insert, geo_point, logger
from ai import default_feature_docs
from places import sandbox_city
from routes_auth import hash_password, verify_password

NCA_TEXT = (
    "By continuing, I agree that for 24 months after first being introduced to the other party through RayCollab, "
    "I will negotiate, contract and pay or receive payment for collaborations with that party through RayCollab. "
    "I will not request or share contact details or payment links to bypass the platform before an agreement is formed. "
    "Repeat collaborations booked through RayCollab may qualify for reduced commission. "
    "[Draft wording — have this reviewed by legal counsel before launch.]"
)

FAQ = """Q: What is RayCollab? A: A two-way marketplace where brands, creators and agencies discover each other (with location-aware matching), run campaigns, negotiate, agree terms and deliver content.
Q: Who can create campaigns? A: Brands create campaigns and invite creators. Creators create collaboration proposals and invite brands. Agencies create campaigns for authorized clients.
Q: How does location matching work? A: Discovery filters support same city, distance radius, same state, same country, worldwide and remote. Smart ranking prioritises nearby compatible matches without hiding good remote or global ones.
Q: How do negotiations work? A: After an invitation or interest is accepted, both parties exchange offers and counteroffers. Both must accept the non-circumvention agreement before an offer can be accepted. Accepting creates a locked agreement and a collaboration workspace.
Q: How is content approved? A: Creators submit content links per milestone. Brands approve or request revisions. An optional AI checker compares captions with the brief and flags issues for human review.
Q: Are payments live? A: Not yet. Secure provider-managed payments and payouts are planned for the next phase. Until then, no money moves through RayCollab and payment status is shown as not configured.
Q: Why was part of my message hidden? A: Before an agreement, RayCollab hides phone numbers, emails, messaging handles and payment links to protect both parties. You can appeal from Settings > Safety.
Q: How do I get verified? A: Submit identity, business or social verification checks from the Verification page. An administrator reviews each request. Verified status is separate from any paid Featured placement.
Q: When can I leave a review? A: Only after a collaboration is completed. Each party can review the other once.
Q: How do I contact a human? A: Use 'Talk to a human' in the Help center to create a support ticket."""

DEFAULT_SETTINGS = {
    "id": "global", "version": 1, "anti_circumvention_mode": "mask", "ai_contact_detection": True,
    "circumvention_warning_text": "For your protection, contact details and external payment requests are hidden until an agreement is formed on RayCollab.",
    "nca_text": NCA_TEXT, "nca_version": 1, "campaign_moderation_required": False,
    "verification_required_checks": {"creator": ["identity", "social"], "brand": ["identity", "business"], "agency": ["business"]},
    "default_commission_pct": 10.0, "disabled_countries": [], "support_faq": FAQ, "default_currency": "INR",
    "invoice_tax_note": "Platform commission is inclusive of applicable taxes where required.",
    "compliance_rules": [
        {"country_code": "IN", "disclosure_text": "Use a clear disclosure such as #ad, #sponsored or 'Paid partnership' (ASCI guidelines).", "notes": "[Review with counsel]"},
        {"country_code": "US", "disclosure_text": "Clear and conspicuous disclosure such as #ad or 'Paid partnership' (FTC Endorsement Guides).", "notes": "[Review with counsel]"},
        {"country_code": "GB", "disclosure_text": "Label as #ad at the start of the post (ASA/CAP guidance).", "notes": "[Review with counsel]"},
    ],
}

TEMPLATES = [
    ("invitation_received", "New invitation: {campaign}", "{sender} invited you to collaborate."),
    ("interest_received", "New interest in {campaign}", "{sender} is interested in your campaign."),
    ("invitation_accepted", "Invitation accepted: {campaign}", "A negotiation room is now open."),
    ("invitation_declined", "Invitation declined: {campaign}", ""),
    ("nca_required", "Negotiation opened: {campaign}", "Accept the non-circumvention agreement to agree terms."),
    ("offer_received", "New offer on {campaign}", "Offer: {amount}. Review, counter or accept."),
    ("agreement_created", "Agreement formed: {campaign}", "Your collaboration workspace is ready."),
    ("content_submitted", "Content submitted: {milestone}", "Review the submission for {campaign}."),
    ("revision_requested", "Revision requested: {milestone}", "The brand requested changes for {campaign}."),
    ("milestone_approved", "Milestone approved: {milestone}", "{campaign}"),
    ("collaboration_completed", "Collaboration completed: {campaign}", "You can now leave a review."),
    ("review_received", "New {rating}-star review", "For {campaign}."),
    ("verification_decided", "Verification {decision}: {check}", ""),
    ("campaign_status", "Campaign {status}: {campaign}", ""),
    ("dispute_opened", "Dispute opened: {campaign}", "An administrator will review it."),
    ("dispute_resolved", "Dispute updated: {campaign}", "Check the resolution details."),
    ("new_message", "New message from {sender}", ""),
    ("flag_warning", "Platform policy warning", "An administrator confirmed a {type} policy issue on your account."),
    ("agency_request", "{agency} wants to manage your account", "Review and accept in Settings."),
    ("support_reply", "Support replied: {subject}", ""),
    ("payment_secured", "Payment secured: {campaign}", "The brand has funded the collaboration. Payouts release as milestones are approved."),
    ("payout_released", "Payout {status}: {amount}", "For {campaign}. Track it under Earnings."),
    ("contact_received", "Thanks, we received your message", "We reply within one working day."),
]

PACKAGES = [
    ("Spotlight 7", "Seven days of sponsored placement in discovery for one proposal.", 999, 7, 1, ["discovery"]),
    ("Boost 30", "Thirty days of sponsored placement in discovery and the homepage.", 2999, 30, 2, ["discovery", "homepage"]),
    ("City Takeover 30", "Top sponsored slot for your city and category for thirty days.", 6999, 30, 3, ["discovery", "homepage", "city"]),
]
PLANS = [
    ("Featured Creator — Monthly", "featured", 1499, "monthly", ["Featured badge on your profile", "Homepage featured carousel", "Priority in discovery for your city", "Monthly performance summary"]),
    ("Featured Creator — Quarterly", "featured", 3999, "quarterly", ["Everything in Monthly", "Save 11% versus monthly", "Quarterly media kit refresh"]),
    ("Featured Creator — Annual", "featured", 12999, "annual", ["Everything in Quarterly", "Save 28% versus monthly", "Early access to new AI tools"]),
    ("Agency Pro — Monthly", "agency", 4999, "monthly", ["Unlimited client and roster links", "Shared shortlists and campaign reports", "Priority support"]),
]

BLOG = [
    ("How location-aware matching works on RayCollab",
     "Same city first, then nearby, state, country, worldwide and remote — without hiding great global matches.",
     "RayCollab ranks matches using transparent factors: location proximity (same city, distance radius, same state, same country), "
     "category overlap, budget and rate fit, shared languages, verified status, genuine ratings and completed projects.\n\n"
     "Creators can list service cities, travel availability and remote collaboration preferences, so a brand in Pune can find a Mumbai "
     "creator who regularly shoots in Pune. Physical location is kept separate from audience location, which creators report themselves "
     "until verified.\n\nEvery match shows the reasons behind its score, and the AI explanation only uses data that exists on the platform."),
    ("Keeping collaborations safe: our anti-circumvention approach",
     "Why contact details are hidden before an agreement, and how appeals work.",
     "Before an agreement is formed, RayCollab automatically hides phone numbers, emails, messaging handles and payment links shared "
     "in chat, and flags off-platform deal requests for human review. Public profiles stay visible, and once both parties agree terms "
     "the restriction on contact details is lifted.\n\nIf you believe a message was hidden by mistake, you can appeal from Settings. "
     "No system can completely prevent off-platform contact, so we focus on clear rules, human review and better value for repeat "
     "collaborations that stay on RayCollab."),
]

IMG = "/images/demo/"
CREATORS = [
    ("aanya", "Aanya Kapoor", "Mumbai", "IN", ["Fashion", "Lifestyle"], [("instagram", "aanya.styles", 48000, 3.8), ("youtube", "AanyaKapoor", 12000, 4.1)], (15000, 60000, "INR"), "creator1.jpg", ["English", "Hindi"], True),
    ("rohan", "Rohan Mehta", "Mumbai", "IN", ["Food", "Travel"], [("instagram", "rohaneats", 72000, 4.4)], (20000, 80000, "INR"), "creator2.jpg", ["English", "Hindi", "Marathi"], True),
    ("kavya", "Kavya Iyer", "Pune", "IN", ["Fitness", "Wellness"], [("instagram", "kavyamoves", 31000, 5.2), ("youtube", "KavyaMoves", 8000, 6.0)], (10000, 40000, "INR"), "creator3.jpg", ["English", "Tamil"], True),
    ("arjun", "Arjun Rao", "Bengaluru", "IN", ["Technology", "Gaming"], [("youtube", "ArjunTechTalks", 120000, 3.1)], (40000, 150000, "INR"), "creator4.jpg", ["English", "Kannada"], False),
    ("meera", "Meera Sharma", "New Delhi", "IN", ["Travel", "Photography"], [("instagram", "meerawanders", 55000, 3.5)], (18000, 70000, "INR"), "creator5.jpg", ["English", "Hindi"], True),
    ("chloe", "Chloe Bennett", "London", "GB", ["Beauty", "Lifestyle"], [("instagram", "chloe.glow", 64000, 3.9), ("tiktok", "chloeglow", 90000, 6.5)], (500, 2500, "GBP"), "creator6.jpg", ["English"], True),
    ("marcus", "Marcus Lee", "New York", "US", ["Fitness", "Lifestyle"], [("tiktok", "marcusmoves", 150000, 7.2)], (800, 4000, "USD"), "creator7.jpg", ["English"], True),
    ("layla", "Layla Hassan", "Dubai", "AE", ["Luxury", "Travel"], [("instagram", "layla.journeys", 88000, 2.9)], (3000, 15000, "AED"), None, ["English", "Arabic"], False),
]
BRANDS = [
    ("brewhaus", "Brewhaus Coffee", "Mumbai", "IN", "Food & Beverage", ["Food", "Lifestyle"], (20000, 200000, "INR"), [("Pune", "IN"), ("Bengaluru", "IN")]),
    ("nimbus", "Nimbus Athletics", "Bengaluru", "IN", "Sportswear", ["Fitness", "Sports"], (30000, 300000, "INR"), []),
    ("lumiere", "Lumière Skincare", "London", "GB", "Beauty", ["Beauty", "Wellness"], (1000, 10000, "GBP"), [("Manchester", "GB")]),
    ("orbit", "Orbit Tech", "New York", "US", "Consumer Electronics", ["Technology", "Gaming"], (2000, 20000, "USD"), []),
]


def _demo_user(slug, name, role, city, cc, profile, languages, picture=None):
    loc = sandbox_city(city, cc)
    pts = [loc] + profile.get("service_cities", []) + profile.get("branches", [])
    return {
        "id": new_id("user"), "email": f"demo.{slug}@raycollab.app", "name": name, "role": role, "auth_provider": "email",
        "password_hash": hash_password(os.environ["DEMO_PASSWORD"]), "picture": picture, "onboarded": True, "status": "active",
        "verified": False, "verification": {}, "is_demo": True, "location": loc, "geo_points": [geo_point(p) for p in pts],
        "languages": languages, "timezone": None, "profile": profile, "warnings": 0,
        "privacy": {"profile_public": True, "show_city": True, "location_detection": False}, "created_at": now_iso(),
    }


async def seed_demo():
    if await db.seed_meta.find_one({"id": "demo_v1"}):
        return
    users = {}
    for slug, name, city, cc, cats, socials, rate, img, langs, remote in CREATORS:
        accounts = [{"id": new_id("soc"), "platform": p, "handle": h, "url": None, "followers": f, "avg_engagement_rate": e,
                     "source": "self_reported", "added_at": now_iso()} for p, h, f, e in socials]
        profile = {"headline": f"{' & '.join(cats)} creator based in {city}", "categories": cats,
                   "bio": f"Demo profile for exploring RayCollab. {name} creates {', '.join(c.lower() for c in cats)} content from {city}. Metrics shown are sample self-reported values.",
                   "platforms": sorted({a["platform"] for a in accounts}), "social_accounts": accounts,
                   "total_followers": sum(a["followers"] for a in accounts), "rate_card": {"min": rate[0], "max": rate[1], "currency": rate[2]},
                   "remote_available": remote, "travel_available": True, "service_cities": [], "portfolio": []}
        if slug == "aanya":
            profile["service_cities"] = [sandbox_city("Pune", "IN")]
        users[slug] = _demo_user(slug, name, "creator", city, cc, profile, langs, IMG + img if img else None)
    for slug, name, city, cc, industry, cats, budget, branches in BRANDS:
        profile = {"company_name": name, "industry": industry, "categories": cats, "headline": f"{industry} brand from {city}",
                   "bio": f"Demo brand profile for exploring RayCollab. {name} is a sample {industry.lower()} brand headquartered in {city}.",
                   "budget_range": {"min": budget[0], "max": budget[1], "currency": budget[2]}, "remote_ok": True,
                   "branches": [sandbox_city(c, k) for c, k in branches]}
        users[slug] = _demo_user(slug, name, "brand", city, cc, profile, ["English"])
    users["agency"] = _demo_user("agency", "Northstar Talent", "agency", "Mumbai", "IN",
                                 {"company_name": "Northstar Talent", "bio": "Demo agency profile for exploring RayCollab.", "services": ["Talent management"]}, ["English"])
    for u in users.values():
        await insert("users", u)
    deadline = (now() + timedelta(days=30)).date().isoformat()
    campaigns = [
        ("brewhaus", "Monsoon Menu Launch — Mumbai & Pune", "Introduce our new monsoon menu with authentic café-visit content.", ["Food", "Lifestyle"], ["instagram"],
         ["1 Instagram Reel (30–60s) filmed in-café", "3 Instagram Stories with location tag"], 15000, 50000, "INR", [("Mumbai", "IN"), ("Pune", "IN")], False),
        ("nimbus", "Run Bengaluru 10K Challenge", "Creators document a 4-week training journey wearing Nimbus gear.", ["Fitness", "Sports"], ["instagram", "youtube"],
         ["4 weekly Reels", "1 YouTube training vlog"], 25000, 100000, "INR", [("Bengaluru", "IN"), ("Pune", "IN"), ("Chennai", "IN")], False),
        ("lumiere", "Barrier Repair Serum — UK Creator Reviews", "Honest 2-week routine reviews of our new serum.", ["Beauty"], ["instagram", "tiktok"],
         ["1 TikTok review", "1 Instagram carousel"], 500, 2000, "GBP", [("London", "GB"), ("Manchester", "GB")], True),
    ]
    for owner, title, desc, cats, plats, dels, lo, hi, cur, cities, remote in campaigns:
        o = users[owner]
        targets = [sandbox_city(c, k) for c, k in cities]
        await insert("campaigns", {
            "id": new_id("cmp"), "type": "brand_campaign", "owner_id": o["id"], "owner_role": "brand", "managed_by": None,
            "title": title, "description": desc, "categories": cats, "platforms": plats, "deliverables": dels,
            "budget_min": lo, "budget_max": hi, "currency": cur, "target_cities": targets, "target_countries": [],
            "target_industries": [], "remote_ok": remote, "start_date": None, "deadline": deadline,
            "brief": {"objectives": desc, "target_audience": "", "key_messages": [], "dos": [], "donts": [], "hashtags": [],
                      "disclosure": "Label content as a paid partnership."},
            "owner_location": o["location"], "geo_points": [geo_point(x) for x in targets + [o["location"]]],
            "status": "active", "sponsored": False, "stats": {"views": 0, "interests": 0, "invites": 0, "saves": 0},
            "moderation": {}, "created_at": now_iso(), "updated_at": now_iso(), "is_demo": True})
    r = users["rohan"]
    await insert("campaigns", {
        "id": new_id("cmp"), "type": "creator_proposal", "owner_id": r["id"], "owner_role": "creator", "managed_by": None,
        "title": "Mumbai Street Food Series — seeking F&B partners", "description": "A 6-episode Reels series exploring Mumbai street food. Looking for café, beverage and kitchen brands.",
        "categories": ["Food"], "platforms": ["instagram"], "deliverables": ["6 Instagram Reels", "Brand integration in each episode"],
        "budget_min": 25000, "budget_max": 60000, "currency": "INR", "target_cities": [sandbox_city("Mumbai", "IN")], "target_countries": ["IN"],
        "target_industries": ["Food & Beverage"], "remote_ok": False, "start_date": None, "deadline": deadline,
        "brief": {"objectives": "Showcase partner brands authentically within local food stories.", "target_audience": "", "key_messages": [],
                  "dos": [], "donts": [], "hashtags": [], "disclosure": "#ad on every episode"},
        "owner_location": r["location"], "geo_points": [geo_point(r["location"])], "status": "active", "sponsored": False,
        "stats": {"views": 0, "interests": 0, "invites": 0, "saves": 0}, "moderation": {}, "created_at": now_iso(),
        "updated_at": now_iso(), "is_demo": True})
    await insert("seed_meta", {"id": "demo_v1", "created_at": now_iso()})
    logger.info("Demo data seeded")


async def seed_admin():
    email = os.environ["ADMIN_EMAIL"].lower()
    password = os.environ["ADMIN_PASSWORD"]
    existing = await db.users.find_one({"email": email})
    if not existing:
        await insert("users", {
            "id": new_id("user"), "email": email, "name": "Super Admin", "role": "admin", "auth_provider": "email",
            "password_hash": hash_password(password), "picture": None, "onboarded": True, "status": "active", "verified": False,
            "verification": {}, "is_demo": False, "location": None, "languages": ["English"], "profile": {}, "warnings": 0,
            "privacy": {"profile_public": False, "show_city": False}, "created_at": now_iso()})
    else:
        sets = {"role": "admin", "onboarded": True, "status": "active"}
        if not existing.get("password_hash") or not verify_password(password, existing["password_hash"]):
            sets["password_hash"] = hash_password(password)
        await db.users.update_one({"email": email}, {"$set": sets})


async def run_seed():
    for col in ("users", "campaigns"):
        try:
            await db[col].drop_index("geo_points_2dsphere")
        except Exception:
            pass
    await db.users.create_index("email", unique=True)
    await db.users.create_index("id", unique=True)
    await db.users.create_index([("geo_points.pt", "2dsphere")])
    await db.campaigns.create_index("id", unique=True)
    await db.campaigns.create_index([("geo_points.pt", "2dsphere")])
    await db.campaign_views.create_index([("campaign_id", 1), ("viewer_id", 1)], unique=True)
    await db.messages.create_index([("conversation_id", 1), ("created_at", 1)])
    await db.notifications.create_index([("user_id", 1), ("created_at", -1)])
    await db.ai_usage.create_index([("user_id", 1), ("feature", 1), ("created_at", -1)])
    await db.audit_logs.create_index([("created_at", -1)])
    await db.password_reset_tokens.create_index("expires_at", expireAfterSeconds=0)
    await db.login_attempts.create_index("identifier")
    await db.user_sessions.create_index("session_token")
    await db.reviews.create_index([("collaboration_id", 1), ("reviewer_id", 1)], unique=True)
    if not await db.platform_settings.find_one({"id": "global"}):
        await insert("platform_settings", {**DEFAULT_SETTINGS, "updated_at": now_iso()})
    elif not await db.seed_meta.find_one({"id": "inr_default_v1"}):
        await db.platform_settings.update_one({"id": "global", "default_currency": "USD"}, {"$set": {"default_currency": "INR"}})
        await db.platform_settings.update_one({"id": "global"}, {"$set": {"invoice_tax_note": DEFAULT_SETTINGS["invoice_tax_note"]}})
        await insert("seed_meta", {"id": "inr_default_v1", "created_at": now_iso()})
    if not await db.promotion_packages.count_documents({}):
        for name, desc, price, days, prio, places_ in PACKAGES:
            await insert("promotion_packages", {"id": new_id("pkg"), "name": name, "description": desc, "price": price, "currency": "INR",
                                                "duration_days": days, "priority": prio, "placements": places_, "active": True, "version": 1, "created_at": now_iso()})
    if not await db.subscription_plans.count_documents({}):
        for name, kind, price, period, benefits in PLANS:
            await insert("subscription_plans", {"id": new_id("pln"), "name": name, "kind": kind, "description": "", "price": price, "currency": "INR",
                                                "period": period, "benefits": benefits, "countries": [], "active": True, "created_at": now_iso()})
    if not await db.commission_rules.count_documents({}):
        await insert("commission_rules", {"id": new_id("crl"), "name": "Repeat collaboration discount", "type": "repeat", "pct": 7.5, "fixed": 0,
                                          "priority": 10, "country_code": None, "role": None, "user_id": None, "active": True, "created_at": now_iso()})
    await db.payments.create_index("provider_order_id")
    await db.payouts.create_index([("creator_id", 1), ("created_at", -1)])
    for f in default_feature_docs():
        await db.ai_features.update_one({"key": f["key"]}, {"$setOnInsert": f}, upsert=True)
    for key, title, body in TEMPLATES:
        await db.notification_templates.update_one({"key": key}, {"$setOnInsert": {"key": key, "title": title, "body": body, "enabled": True}}, upsert=True)
    if not await db.blog_posts.count_documents({}):
        for title, excerpt, body in BLOG:
            slug = title.lower().replace(":", "").replace(" ", "-")
            await insert("blog_posts", {"id": new_id("post"), "slug": slug, "title": title, "excerpt": excerpt, "body": body,
                                        "cover_url": None, "published": True, "author": "RayCollab Team", "created_at": now_iso()})
    await seed_admin()
    await seed_demo()
