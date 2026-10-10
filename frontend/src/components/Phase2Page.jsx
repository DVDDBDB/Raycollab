import { Clock3, ShieldCheck } from "lucide-react";
import { PageHeader } from "@/components/common";

const PAGES = {
  promotions: ["Paid Promotions", "Boost your creator campaigns into clearly labeled sponsored placements for matching brands.",
    ["Choose a promotion package and target brands by city, country, industry and category", "Campaigns appear only after verified payment and moderation approval", "Track genuine impressions, views, brand interest, offers and conversions"]],
  featured: ["Featured Creator Subscription", "Monthly, quarterly and annual plans for sponsored visibility on the homepage, discovery and city/category sections.",
    ["Featured status is always separate from Verified status", "Every sponsored placement is clearly labeled", "Existing purchases keep their agreed pricing and benefits"]],
  payments: ["Payments", "Brand-to-creator payments through approved providers with milestone-based releases.",
    ["Brand pays through RayCollab, the provider confirms the payment", "Creator share is transferred by the provider when milestones are approved", "Invoices, refunds, disputes and tax details recorded from provider evidence"]],
  admin_promotions: ["Promotion Packages", "Create, edit, archive, activate and deactivate creator promotion packages.",
    ["Pricing, currency, duration, targeting locations and visibility priority", "Placement limits and notification entitlements", "Versioned pricing — existing purchases keep their terms"]],
  admin_featured: ["Featured Creators", "Manage featured placements and their priority by city and category.",
    ["Placement priority rules per section", "Eligibility checks before activation", "Clear sponsored labeling enforced platform-wide"]],
  admin_plans: ["Subscription Plans", "Database-configurable Featured Creator and Agency subscription tiers.",
    ["Monthly, quarterly and annual billing", "Country availability, discounts, renewals and cancellation policies", "Provider-verified billing only"]],
  admin_commission: ["Commission Settings", "Rule-based commission with clear priority, locked into each agreement.",
    ["Global %, fixed fees, brand/creator/agency/country-specific rules", "Repeat collaboration discounts", "Today: the global default commission (Platform Settings) is locked into every agreement"]],
  admin_payments: ["Payments", "Immutable payment evidence from provider records and webhooks.",
    ["Stripe Connect / Razorpay Route / Cashfree where supported", "Webhook signature verification", "Unavailable corridors clearly disabled"]],
  admin_payouts: ["Payouts", "Creator payout onboarding, milestone releases and reconciliation.", ["Provider-managed payout accounts", "Reconciliation against provider records", "No self-custody of funds"]],
  admin_revenue: ["Revenue Reports", "Separate financial reports per revenue stream.", ["Collaboration commissions", "Creator promotion sales", "Featured and agency subscriptions"]],
};

export default function Phase2Page({ k }) {
  const [title, desc, bullets] = PAGES[k];
  return (
    <div data-testid={`phase2-page-${k}`}>
      <PageHeader eyebrow="Coming in Phase 2" title={title} subtitle={desc} />
      <div className="surface p-8 max-w-3xl grain">
        <div className="flex items-center gap-3 mb-6">
          <span className="h-10 w-10 rounded-xl bg-amber-500/15 grid place-items-center"><Clock3 className="h-5 w-5 text-amber-300" /></span>
          <div>
            <p className="font-display font-semibold">Not active yet</p>
            <p className="text-sm text-slate-400">No payments are processed on RayCollab until secure provider integration is live.</p>
          </div>
        </div>
        <ul className="space-y-3">
          {bullets.map((b) => (
            <li key={b} className="flex gap-3 text-sm text-slate-300"><ShieldCheck className="h-4 w-4 text-cyan-400 mt-0.5 shrink-0" />{b}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}
