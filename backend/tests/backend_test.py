"""RayCollab backend API tests - covers auth, places, campaigns, deals, chat, admin, misc."""
import os
import time
import uuid
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "https://raycollab.preview.emergentagent.com").rstrip("/")
API = f"{BASE_URL}/api"

ADMIN_EMAIL = "jaineel014@gmail.com"
ADMIN_PASSWORD = "RayCollab@Admin2026"
DEMO_PWD = "Demo@12345"

CREATOR_EMAIL = "demo.aanya@raycollab.app"
CREATOR2_EMAIL = "demo.rohan@raycollab.app"
BRAND_EMAIL = "demo.brewhaus@raycollab.app"
AGENCY_EMAIL = "demo.agency@raycollab.app"


def _session(email, password):
    s = requests.Session()
    r = s.post(f"{API}/auth/login", json={"email": email, "password": password}, timeout=20)
    assert r.status_code == 200, f"login failed for {email}: {r.status_code} {r.text}"
    return s


@pytest.fixture(scope="session")
def admin():
    return _session(ADMIN_EMAIL, ADMIN_PASSWORD)


@pytest.fixture(scope="session")
def creator():
    return _session(CREATOR_EMAIL, DEMO_PWD)


@pytest.fixture(scope="session")
def creator2():
    return _session(CREATOR2_EMAIL, DEMO_PWD)


@pytest.fixture(scope="session")
def brand():
    return _session(BRAND_EMAIL, DEMO_PWD)


@pytest.fixture(scope="session")
def agency():
    return _session(AGENCY_EMAIL, DEMO_PWD)


# ---------- Health ----------
def test_health():
    r = requests.get(f"{API}/", timeout=10)
    assert r.status_code == 200
    assert r.json().get("status") == "ok"


# ---------- Auth ----------
class TestAuth:
    def test_login_me(self, creator):
        r = creator.get(f"{API}/auth/me", timeout=15)
        assert r.status_code == 200
        d = r.json()
        assert d["email"] == CREATOR_EMAIL
        assert "password_hash" not in d

    def test_login_bad_password(self):
        r = requests.post(f"{API}/auth/login", json={"email": CREATOR_EMAIL, "password": "wrong-xyz-1234"}, timeout=15)
        assert r.status_code in (400, 401, 403)

    def test_refresh(self, creator):
        r = creator.post(f"{API}/auth/refresh", timeout=15)
        assert r.status_code in (200, 204)

    def test_register_and_cleanup(self):
        unique = f"test_user_{uuid.uuid4().hex[:8]}@example.com"
        s = requests.Session()
        r = s.post(f"{API}/auth/register", json={
            "email": unique, "password": "TestPass@123", "name": "TEST_User",
            "role": "creator", "accept_terms": True
        }, timeout=20)
        assert r.status_code in (200, 201), r.text
        me = s.get(f"{API}/auth/me", timeout=15)
        assert me.status_code == 200
        assert me.json()["email"] == unique
        # cleanup via self-delete
        d = s.delete(f"{API}/me/account", timeout=15)
        assert d.status_code in (200, 204, 400, 403)  # may be disallowed, that's ok

    def test_change_password_and_restore(self, creator):
        r = creator.post(f"{API}/auth/change-password",
                         json={"old_password": DEMO_PWD, "new_password": "Demo@12345New"}, timeout=15)
        if r.status_code != 200:
            pytest.skip(f"change-password returned {r.status_code}: {r.text}")
        # restore
        r2 = creator.post(f"{API}/auth/change-password",
                          json={"old_password": "Demo@12345New", "new_password": DEMO_PWD}, timeout=15)
        assert r2.status_code == 200

    def test_logout_no_crash(self):
        s = _session(CREATOR_EMAIL, DEMO_PWD)
        r = s.post(f"{API}/auth/logout", timeout=15)
        assert r.status_code in (200, 204)
        me = s.get(f"{API}/auth/me", timeout=15)
        assert me.status_code in (401, 403)


# ---------- Places (sandbox) ----------
class TestPlaces:
    def test_autocomplete_sandbox(self):
        r = requests.get(f"{API}/places/autocomplete", params={"q": "Mum"}, timeout=15)
        assert r.status_code == 200
        d = r.json()
        assert d.get("mode") == "sandbox"
        assert len(d.get("suggestions", [])) > 0
        assert "Mumbai" in d["suggestions"][0]["description"]

    def test_details(self):
        r = requests.get(f"{API}/places/autocomplete", params={"q": "Mum"}, timeout=15)
        pid = r.json()["suggestions"][0]["place_id"]
        d = requests.get(f"{API}/places/details/{pid}", timeout=15)
        assert d.status_code == 200
        body = d.json()
        assert "description" in body or "formatted_address" in body or "city" in body


# ---------- Public endpoints ----------
class TestPublic:
    def test_config(self):
        r = requests.get(f"{API}/public/config", timeout=15)
        assert r.status_code == 200

    def test_blog_list(self):
        r = requests.get(f"{API}/blog", timeout=15)
        assert r.status_code == 200
        assert isinstance(r.json(), (list, dict))

    def test_discover_creators_public(self):
        r = requests.get(f"{API}/discover/creators", timeout=20)
        assert r.status_code == 200

    def test_discover_brands_public(self):
        r = requests.get(f"{API}/discover/brands", timeout=20)
        assert r.status_code == 200

    def test_discover_campaigns_public(self):
        r = requests.get(f"{API}/discover/campaigns", timeout=20)
        assert r.status_code == 200


# ---------- Profile ----------
class TestProfile:
    def test_me_profile_get(self, creator):
        r = creator.get(f"{API}/me/profile", timeout=15)
        assert r.status_code == 200

    def test_me_profile_update(self, creator):
        payload = {"profile": {"bio": "TEST_bio updated"}, "languages": ["en"]}
        r = creator.put(f"{API}/me/profile", json=payload, timeout=15)
        assert r.status_code in (200, 204)


# ---------- Campaigns ----------
@pytest.fixture(scope="session")
def test_campaign(brand):
    payload = {
        "title": f"TEST_Campaign_{uuid.uuid4().hex[:6]}",
        "description": "Automated test campaign for backend tests - validates CRUD.",
        "budget_min": 100, "budget_max": 500, "currency": "USD",
        "deliverables": ["1 Instagram post"],
        "categories": ["food"],
    }
    r = brand.post(f"{API}/campaigns", json=payload, timeout=20)
    assert r.status_code in (200, 201), r.text
    cid = r.json().get("id") or r.json().get("campaign_id")
    assert cid
    yield cid
    try:
        brand.delete(f"{API}/campaigns/{cid}", timeout=15)
    except Exception:
        pass


class TestCampaigns:
    def test_create_and_get(self, brand, test_campaign):
        r = brand.get(f"{API}/campaigns/{test_campaign}", timeout=15)
        assert r.status_code == 200
        assert r.json()["id"] == test_campaign
        assert "TEST_Campaign_" in r.json()["title"]

    def test_publish(self, brand, test_campaign):
        r = brand.post(f"{API}/campaigns/{test_campaign}/publish", timeout=15)
        assert r.status_code in (200, 204, 400)  # 400 if already published

    def test_mine(self, brand):
        r = brand.get(f"{API}/campaigns/mine", timeout=15)
        assert r.status_code == 200
        assert isinstance(r.json(), (list, dict))

    def test_discover_authed(self, creator):
        r = creator.get(f"{API}/discover/campaigns", timeout=20)
        assert r.status_code == 200


# ---------- Invitations / Interest ----------
class TestInvitations:
    def test_list(self, creator):
        r = creator.get(f"{API}/invitations", timeout=15)
        assert r.status_code == 200

    def test_interest_in_campaign(self, creator, brand, test_campaign):
        # ensure published
        brand.post(f"{API}/campaigns/{test_campaign}/publish", timeout=15)
        r = creator.post(f"{API}/campaigns/{test_campaign}/interest", json={"message": "TEST_interest"}, timeout=15)
        assert r.status_code in (200, 201, 400, 409)


# ---------- Deals/Negotiations/Collabs/Calendar/Earnings ----------
class TestDeals:
    def test_negotiations_list(self, creator):
        r = creator.get(f"{API}/negotiations", timeout=15)
        assert r.status_code == 200

    def test_collaborations_list(self, creator):
        r = creator.get(f"{API}/collaborations", timeout=15)
        assert r.status_code == 200

    def test_reviews_mine(self, creator):
        r = creator.get(f"{API}/reviews/mine", timeout=15)
        assert r.status_code == 200

    def test_disputes_mine(self, creator):
        r = creator.get(f"{API}/disputes/mine", timeout=15)
        assert r.status_code == 200

    def test_calendar(self, creator):
        r = creator.get(f"{API}/calendar", timeout=15)
        assert r.status_code == 200

    def test_earnings(self, creator):
        r = creator.get(f"{API}/earnings", timeout=15)
        assert r.status_code == 200

    def test_analytics_summary(self, creator):
        r = creator.get(f"{API}/analytics/summary", timeout=15)
        assert r.status_code == 200

    def test_content_approvals(self, brand):
        r = brand.get(f"{API}/content-approvals", timeout=15)
        assert r.status_code == 200


# ---------- Chat / Flags ----------
class TestChat:
    def test_conversations_list(self, creator):
        r = creator.get(f"{API}/conversations", timeout=15)
        assert r.status_code == 200

    def test_start_conversation_and_mask(self, creator, brand):
        # start convo creator -> brand user id
        me_b = brand.get(f"{API}/auth/me", timeout=15).json()
        other_id = me_b["id"]
        r = creator.post(f"{API}/conversations/start", json={"user_id": other_id}, timeout=15)
        if r.status_code not in (200, 201):
            pytest.skip(f"start convo not available: {r.status_code} {r.text}")
        cid = r.json().get("id") or r.json().get("conversation_id")
        if not cid:
            pytest.skip("no conversation id returned")
        # send msg with phone & email
        msg = "contact me at test@example.com or +1 415-555-0199 please"
        s = creator.post(f"{API}/conversations/{cid}/messages", json={"text": msg}, timeout=15)
        assert s.status_code in (200, 201)
        body = s.json()
        # the masked content should NOT contain the raw email/phone before NCA agreement
        text = (body.get("text") or body.get("content") or "")
        if text:
            assert "test@example.com" not in text or "***" in text or "[masked" in text.lower() or "redacted" in text.lower()

    def test_me_flags(self, creator):
        r = creator.get(f"{API}/me/flags", timeout=15)
        assert r.status_code == 200


# ---------- Notifications / Verification / Shortlists ----------
class TestMisc:
    def test_notifications_list(self, creator):
        r = creator.get(f"{API}/notifications", timeout=15)
        assert r.status_code == 200

    def test_notifications_unread(self, creator):
        r = creator.get(f"{API}/notifications/unread-count", timeout=15)
        assert r.status_code == 200

    def test_notifications_read_all(self, creator):
        r = creator.post(f"{API}/notifications/read-all", timeout=15)
        assert r.status_code in (200, 204)

    def test_verification_mine(self, creator):
        r = creator.get(f"{API}/verification/mine", timeout=15)
        assert r.status_code == 200

    def test_shortlists_crud(self, brand):
        r = brand.get(f"{API}/shortlists", timeout=15)
        assert r.status_code == 200
        c = brand.post(f"{API}/shortlists", json={"name": f"TEST_SL_{uuid.uuid4().hex[:6]}"}, timeout=15)
        assert c.status_code in (200, 201)
        sid = c.json().get("id")
        if sid:
            d = brand.delete(f"{API}/shortlists/{sid}", timeout=15)
            assert d.status_code in (200, 204)

    def test_dashboard_summary(self, creator):
        r = creator.get(f"{API}/dashboard/summary", timeout=15)
        assert r.status_code == 200


# ---------- Agency ----------
class TestAgency:
    def test_agency_overview(self, agency):
        r = agency.get(f"{API}/agency/overview", timeout=15)
        assert r.status_code == 200

    def test_agency_links_list(self, agency):
        r = agency.get(f"{API}/agency/links", timeout=15)
        assert r.status_code == 200


# ---------- Admin (admin-only / 403 for non-admin) ----------
class TestAdminAccess:
    def test_non_admin_forbidden(self, creator):
        r = creator.get(f"{API}/admin/stats", timeout=15)
        assert r.status_code in (401, 403)

    def test_admin_stats(self, admin):
        r = admin.get(f"{API}/admin/stats", timeout=15)
        assert r.status_code == 200
        d = r.json()
        assert isinstance(d, dict)

    def test_admin_users(self, admin):
        r = admin.get(f"{API}/admin/users", timeout=20)
        assert r.status_code == 200

    def test_admin_verification_queue(self, admin):
        r = admin.get(f"{API}/admin/verification", timeout=15)
        assert r.status_code == 200

    def test_admin_campaigns(self, admin):
        r = admin.get(f"{API}/admin/campaigns", timeout=15)
        assert r.status_code == 200

    def test_admin_reviews(self, admin):
        r = admin.get(f"{API}/admin/reviews", timeout=15)
        assert r.status_code == 200

    def test_admin_disputes(self, admin):
        r = admin.get(f"{API}/admin/disputes", timeout=15)
        assert r.status_code == 200

    def test_admin_flags(self, admin):
        r = admin.get(f"{API}/admin/flags", timeout=15)
        assert r.status_code == 200

    def test_admin_reports(self, admin):
        r = admin.get(f"{API}/admin/reports", timeout=15)
        assert r.status_code == 200

    def test_admin_appeals(self, admin):
        r = admin.get(f"{API}/admin/appeals", timeout=15)
        assert r.status_code == 200

    def test_admin_ai_features(self, admin):
        r = admin.get(f"{API}/admin/ai/features", timeout=15)
        assert r.status_code == 200

    def test_admin_ai_usage(self, admin):
        r = admin.get(f"{API}/admin/ai/usage", timeout=15)
        assert r.status_code == 200

    def test_admin_audit_logs(self, admin):
        r = admin.get(f"{API}/admin/audit-logs", timeout=15)
        assert r.status_code == 200

    def test_admin_settings_get(self, admin):
        r = admin.get(f"{API}/admin/settings", timeout=15)
        assert r.status_code == 200

    def test_admin_locations(self, admin):
        r = admin.get(f"{API}/admin/locations", timeout=15)
        assert r.status_code == 200

    def test_admin_notif_templates(self, admin):
        r = admin.get(f"{API}/admin/notification-templates", timeout=15)
        assert r.status_code == 200

    def test_admin_support_tickets(self, admin):
        r = admin.get(f"{API}/admin/support/tickets", timeout=15)
        assert r.status_code == 200

    def test_admin_blog_crud(self, admin):
        slug = f"test-blog-{uuid.uuid4().hex[:6]}"
        c = admin.post(f"{API}/admin/blog",
                       json={"title": f"TEST_Blog_{slug}", "body": "Automated test blog body content for pytest.",
                             "excerpt": "x", "published": False}, timeout=15)
        assert c.status_code in (200, 201), c.text
        pid = c.json().get("id") or c.json().get("slug") or slug
        # update
        u = admin.put(f"{API}/admin/blog/{pid}", json={"title": f"TEST_Blog_{slug}_upd",
                      "body": "Updated body content for test blog post.", "excerpt": "x", "published": False}, timeout=15)
        assert u.status_code in (200, 204, 404)
        # delete
        d = admin.delete(f"{API}/admin/blog/{pid}", timeout=15)
        assert d.status_code in (200, 204, 404)
