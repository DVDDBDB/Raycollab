# RayCollab — PRD

## Original problem statement (customer's words, condensed by the platform)
Build a web marketplace named **RayCollab** (Tagline: Connect. Create. Amplify.). It is an AI-first global creator and influencer marketing marketplace connecting brands and creators.
Phase 1 Scope (Current): Complete functional web marketplace including authentication, onboarding, city-based Google Places discovery, AI matching (OpenAI/Claude), brand/creator campaigns, invitations, negotiation, chat, project tracking, content approval, verification, reviews, and admin controls. (Payment integrations and mobile apps are Phase 2/3 and currently out of scope.)
- Super Admin must be the customer's account: jaineel014@gmail.com
- Customer will paste their own Google Places API key into backend .env (GOOGLE_PLACES_API_KEY). Until then: use built-in list of major world cities (customer choice).

## Users / personas
Brands, Creators, Agencies (manage brand clients + creator roster), Super Admin.

## Architecture
- Backend: FastAPI + Motor (MongoDB), cookie JWT auth (+ Emergent Google login), routers: routes_auth, routes_profile, routes_campaigns, routes_deals, routes_chat, routes_ai, routes_admin, routes_misc; helpers core.py, places.py (Google Places New + sandbox city list), matching.py, moderation.py (contact masking), ai.py (Emergent LLM key, per-feature provider/model/prompt/limits in DB), seed.py (settings, AI features, templates, blog, admin, demo data).
- Frontend: React + Tailwind + shadcn, dark navy/electric-blue theme (design_guidelines.json). Pages in src/pages/{public,auth,app,admin}; layout in components/layout (role-based nav in navConfig.js).

## Implemented (2026-10-10)
- Auth, onboarding, profiles, social accounts, portfolio, public profiles
- City discovery (sandbox world-city list active; Google Places auto-enabled when key is set), AI match scores
- Brand campaigns + creator proposals, invitations/interest, shortlists
- Negotiation with NCA + offers/counter-offers -> agreement + collaboration; chat with contact masking, flags, reports, appeals
- Milestones, content submission, AI content check, approvals, reviews (AI risk moderation), disputes
- Calendar, earnings (contract values; payouts Phase 2), analytics + AI report, notifications + AI reminders, AI Assistant (streaming, saved history), verification requests, settings (password, privacy, agency access, safety/appeals, deletion request)
- Agency: clients & roster with permissioned access requests
- Admin: dashboard, users/brands/creators/agencies (suspend, verify override, AI risk scan), verification queue, campaign moderation, review moderation, disputes, investigations (flags/reports/appeals), AI settings & usage, locations, notification templates + broadcast, support tickets, audit logs, versioned platform settings, blog CMS, demo-data purge
- Phase 2 placeholder pages: promotions, featured, payments, plans, commission, payouts, revenue
- Testing: iteration_1 — backend 58/59 (1 xdist flake), frontend pages/role guards pass. Test data cleaned up.

## Backlog
- P1: Customer adds GOOGLE_PLACES_API_KEY -> verify live Google city search
- P1: Full UI click-through of the deal lifecycle (invite -> NCA -> offer -> collaboration -> approve -> review) and agency invite/accept flow (APIs verified, UI not clicked end-to-end)
- P2 (Phase 2): Stripe/Razorpay payments + milestone payouts, commission rules, paid promotions, featured subscriptions
- P3 (Phase 3): Android/iOS apps on same backend
