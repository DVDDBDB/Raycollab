# RayCollab — PRD

## Original problem statement (customer's words, condensed by the platform)
Build a web marketplace named **RayCollab** (Tagline: Connect. Create. Amplify.). AI-first global creator and influencer marketing marketplace connecting brands and creators.
- Phase 1 (done): auth, onboarding, city-based discovery, AI matching, campaigns, invitations, negotiation (NCA), chat, collaboration tracking, content approval, verification, reviews, admin.
- Phase 2: Payments via **Razorpay** (escrow-style funding, **Route linked accounts** for creator payouts), INR-first. Keys are empty placeholders until the customer provides them.
- Phase 3: Mobile via **installable PWA** (not native binaries).
- Dark-first theme with Light/Dark toggle (from customer's Claude artifact); Public AI Studio with instant demos on the landing page.
- Super Admin: jaineel014@gmail.com. Google Places key pending (static world-city fallback active).

## Users / personas
Brands, Creators, Agencies (manage brand clients + creator roster), Super Admin.

## Architecture
- Backend: FastAPI + Motor (MongoDB), cookie JWT auth (+ Emergent Google login). Routers: routes_auth, routes_profile, routes_campaigns, routes_deals, routes_chat, routes_ai, routes_admin, routes_misc, **routes_payments**. Helpers: core.py, places.py, matching.py, moderation.py, ai.py (Emergent LLM key), **payments.py** (Razorpay client, order/verify/webhook, Route transfer, commission resolution, milestone payout release), seed.py (settings, packages, plans, commission rule, templates, blog, admin, demo data).
- Frontend: React + Tailwind + shadcn. Dark-first CSS variables in index.css; PrefsContext (theme/side/PWA install) **mounted in App.js**. PWA: manifest.json linked in index.html, sw.js registered in production builds, InstallDialog. Pages in src/pages/{public,auth,app,admin}; layout in components/layout.
- Payments UI: lib/razorpay.js (loads checkout.js, opens Razorpay, POST /payments/verify) + components/PayButton.jsx (renders disabled "Payments open soon" while `public/config.payments_enabled` is false; PaymentsSetupNote banner).

## Implemented
### 2026-10-10 (Phase 1)
- Full marketplace, admin, AI features, agency flows. iteration_1: backend 58/59, frontend pass.
### 2026-10-11 (previous fork)
- Razorpay backend scaffolding (routes_payments.py, payments.py), INR default, Dark-first theme CSS, PWA files, landing page rebuild (Home/AIStudio/Sections/More), InstallDialog.
### 2026-10-12 (this session)
- FIXED crash: PrefsProvider was never mounted (whole app errored). Fixed public header wrapping at 1920px. Linked manifest + registered service worker + iOS meta tags.
- Razorpay Checkout/Payout UI wired end-to-end (works the moment keys are added to backend/.env):
  - Collaboration detail: payment card (total, creator share, status, Fund button for brand, milestone payouts list, invoice link).
  - Earnings & payouts (creator): paid-out/pending totals, payout account form (Route linked account; stores bank last4 only), payouts table.
  - /app/payments: payments list + invoice dialog (print). /app/promotions (creator): packages + campaign picker + my promotions. /app/featured (creator/agency): plans + subscription history.
  - Admin: Payments, Payouts (retry / mark paid), Revenue (per-stream totals + weekly chart), Promotions (package CRUD + moderation), Subscription Plans CRUD, Featured & Plans, Commission Rules CRUD.
  - Public Pricing shows live packages/plans; /featured lists featured creators.
- Added /app/ai-studio in-app route (nav + bottom nav previously pointed to a missing route).
- Backend: fixed None-safe country rule in resolve_commission (blocked offer acceptance), subscription extension start date.
- Testing: iteration_2 — backend 18 pass / 1 skip; full UI deal lifecycle (invite → accept → NCA → offer → agreement → submit → approve → complete → review) PASSED; all new pages verified; disabled payment state verified.

## Backlog
- P0: Customer adds RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET / RAZORPAY_WEBHOOK_SECRET to backend/.env → E2E test checkout (test cards), webhook, Route transfer on milestone approval.
- P1: Customer adds GOOGLE_PLACES_API_KEY → verify live Google city search.
- P1: Promotions `sponsored` ranking in discovery + impression counting for promotion stats.
- P2: Admin edit for plans/packages uses full-body PUT (fine for UI; add PATCH if partial updates needed).
- P2: Push notifications for PWA; offline queue.
