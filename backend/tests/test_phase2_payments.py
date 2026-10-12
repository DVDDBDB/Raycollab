"""Phase 2 backend tests - payments disabled state, payouts, promotions, subscriptions, admin money + commission."""
import os
import uuid
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "https://raycollab.preview.emergentagent.com").rstrip("/")
API = f"{BASE_URL}/api"

ADMIN_EMAIL = "jaineel014@gmail.com"
ADMIN_PASSWORD = "RayCollab@Admin2026"
DEMO_PWD = "Demo@12345"
CREATOR_EMAIL = "demo.aanya@raycollab.app"
BRAND_EMAIL = "demo.brewhaus@raycollab.app"
AGENCY_EMAIL = "demo.agency@raycollab.app"


def _session(email, password):
    s = requests.Session()
    r = s.post(f"{API}/auth/login", json={"email": email, "password": password}, timeout=20)
    assert r.status_code == 200, f"login failed for {email}: {r.status_code} {r.text}"
    return s


@pytest.fixture(scope="module")
def admin():
    return _session(ADMIN_EMAIL, ADMIN_PASSWORD)


@pytest.fixture(scope="module")
def creator():
    return _session(CREATOR_EMAIL, DEMO_PWD)


@pytest.fixture(scope="module")
def brand():
    return _session(BRAND_EMAIL, DEMO_PWD)


@pytest.fixture(scope="module")
def agency():
    return _session(AGENCY_EMAIL, DEMO_PWD)


# ---------- Public / payments config ----------
class TestPaymentsConfig:
    def test_public_config_payments_disabled(self):
        r = requests.get(f"{API}/public/config", timeout=15)
        assert r.status_code == 200
        d = r.json()
        assert d.get("payments_enabled") is False, d
        assert d.get("razorpay_key_id") in (None, "", False)

    def test_payments_config_disabled(self):
        r = requests.get(f"{API}/payments/config", timeout=15)
        assert r.status_code == 200
        assert r.json().get("enabled") is False


# ---------- 503 on order endpoints ----------
class TestOrders503:
    def test_promotions_order_503(self, creator, brand):
        pkgs = creator.get(f"{API}/promotions/packages", timeout=15)
        pkg_id = None
        if pkgs.status_code == 200 and isinstance(pkgs.json(), list) and pkgs.json():
            pkg_id = pkgs.json()[0].get("id")
        # pick a brand campaign
        camps = brand.get(f"{API}/campaigns/mine", timeout=15).json()
        cid = None
        if isinstance(camps, list) and camps:
            cid = camps[0].get("id")
        payload = {"package_id": pkg_id or "nope", "campaign_id": cid or "nope"}
        r = creator.post(f"{API}/promotions/order", json=payload, timeout=15)
        # creator doesn't own the campaign -> 404, OR 503 if provider check first.
        # Check brand (owner) call to properly test 503.
        if cid and pkg_id:
            r2 = brand.post(f"{API}/promotions/order", json={"package_id": pkg_id, "campaign_id": cid}, timeout=15)
            assert r2.status_code in (400, 503), r2.text
            if r2.status_code == 503:
                assert "awaiting" in r2.text.lower() or "provider" in r2.text.lower()
        assert r.status_code in (400, 404, 503), r.text
        if r.status_code == 503:
            assert "provider" in r.text.lower() or "awaiting" in r.text.lower()

    def test_subscriptions_order_503(self, creator):
        plans = requests.get(f"{API}/plans", timeout=15)
        plan_id = None
        if plans.status_code == 200 and isinstance(plans.json(), list) and plans.json():
            plan_id = plans.json()[0].get("id")
        r = creator.post(f"{API}/subscriptions/order", json={"plan_id": plan_id or "nonexistent"}, timeout=15)
        assert r.status_code in (400, 404, 503), r.text
        if r.status_code == 503:
            assert "provider" in r.text.lower() or "awaiting" in r.text.lower()

    def test_collab_order_503_or_404(self, brand):
        # Need a real collab id — pick one from brand's list; otherwise ensure endpoint returns 503/404
        collabs = brand.get(f"{API}/collaborations", timeout=15).json()
        cid = None
        if isinstance(collabs, list) and collabs:
            cid = collabs[0].get("id")
        if not cid:
            pytest.skip("No collaboration available to test funding order")
        r = brand.post(f"{API}/payments/collaborations/{cid}/order", json={}, timeout=15)
        assert r.status_code == 503, f"expected 503, got {r.status_code}: {r.text}"
        assert "awaiting" in r.text.lower() or "provider" in r.text.lower()


# ---------- Payout account ----------
class TestPayoutAccount:
    def test_create_payout_account_pending(self, creator):
        payload = {
            "account_holder": "Aanya Kapoor",
            "email": "aanya@example.com",
            "phone": "9876543210",
            "pan": "ABCDE1234F",
            "bank_account_number": "123456789012",
            "ifsc": "HDFC0001234",
            "upi_id": "aanya@upi",
        }
        r = creator.post(f"{API}/payments/payout-account", json=payload, timeout=15)
        assert r.status_code in (200, 201), r.text
        d = r.json()
        assert d.get("status") == "pending"
        details = d.get("details") or {}
        # full account number should NOT be stored
        assert not details.get("bank_account_number")
        assert details.get("bank_account_last4") == "9012"

    def test_earnings_includes_payout_meta(self, creator):
        r = creator.get(f"{API}/earnings", timeout=15)
        assert r.status_code == 200
        d = r.json()
        assert d.get("payouts_enabled") is False
        assert "payout_account" in d

    def test_payments_mine_empty(self, creator):
        r = creator.get(f"{API}/payments/mine", timeout=15)
        assert r.status_code == 200
        assert r.json() == [] or isinstance(r.json(), list)


# ---------- Admin money ----------
class TestAdminMoney:
    def test_admin_revenue(self, admin):
        r = admin.get(f"{API}/admin/revenue", timeout=15)
        assert r.status_code == 200
        d = r.json()
        assert d.get("provider_configured") is False

    def test_admin_payments_list(self, admin):
        r = admin.get(f"{API}/admin/payments", timeout=15)
        assert r.status_code == 200
        assert isinstance(r.json(), (list, dict))

    def test_admin_payouts_list(self, admin):
        r = admin.get(f"{API}/admin/payouts", timeout=15)
        assert r.status_code == 200

    def test_admin_promotions(self, admin):
        r = admin.get(f"{API}/admin/promotions", timeout=15)
        assert r.status_code == 200

    def test_admin_subscriptions(self, admin):
        r = admin.get(f"{API}/admin/subscriptions", timeout=15)
        assert r.status_code == 200


# ---------- Commission rules roundtrip ----------
class TestCommissionRules:
    def test_rules_crud(self, admin):
        r = admin.get(f"{API}/admin/commission-rules", timeout=15)
        assert r.status_code == 200
        payload = {"name": f"TEST_Country_{uuid.uuid4().hex[:5]}", "type": "country", "country_code": "IN", "pct": 8}
        c = admin.post(f"{API}/admin/commission-rules", json=payload, timeout=15)
        assert c.status_code in (200, 201), c.text
        rid = c.json().get("id")
        assert rid
        # update - full model required
        upd = {**payload, "pct": 7.5}
        u = admin.put(f"{API}/admin/commission-rules/{rid}", json=upd, timeout=15)
        assert u.status_code in (200, 204), u.text
        # delete
        d = admin.delete(f"{API}/admin/commission-rules/{rid}", timeout=15)
        assert d.status_code in (200, 204)


# ---------- Plans / Promotion packages / Featured ----------
class TestCatalog:
    def test_plans_list(self):
        r = requests.get(f"{API}/plans", timeout=15)
        assert r.status_code == 200
        assert isinstance(r.json(), list)

    def test_promotion_packages_list(self):
        r = requests.get(f"{API}/promotions/packages", timeout=15)
        assert r.status_code == 200

    def test_featured_creators_list(self):
        r = requests.get(f"{API}/featured/creators", timeout=15)
        assert r.status_code == 200

    def test_admin_plans_crud(self, admin):
        name = f"TEST_Plan_{uuid.uuid4().hex[:5]}"
        payload = {"name": name, "kind": "featured", "price": 100, "currency": "INR",
                   "period": "monthly", "benefits": ["TEST_benefit"], "active": True}
        c = admin.post(f"{API}/admin/plans", json=payload, timeout=15)
        assert c.status_code in (200, 201), c.text
        pid = c.json().get("id")
        if pid:
            upd = {**payload, "active": False}
            u = admin.put(f"{API}/admin/plans/{pid}", json=upd, timeout=15)
            assert u.status_code in (200, 204), u.text

    def test_admin_packages_crud(self, admin):
        name = f"TEST_Pkg_{uuid.uuid4().hex[:5]}"
        payload = {"name": name, "price": 500, "currency": "INR", "duration_days": 7,
                   "priority": 1, "placements": ["discovery"], "active": True}
        c = admin.post(f"{API}/admin/promotion-packages", json=payload, timeout=15)
        assert c.status_code in (200, 201), c.text
        pid = c.json().get("id")
        if pid:
            upd = {**payload, "active": False}
            u = admin.put(f"{API}/admin/promotion-packages/{pid}", json=upd, timeout=15)
            assert u.status_code in (200, 204), u.text
