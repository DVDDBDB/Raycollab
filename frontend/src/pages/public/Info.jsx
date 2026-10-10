import { Link } from "react-router-dom";
import { BadgeCheck, Crown, FileCheck2, Handshake, Inbox, Megaphone, MessagesSquare, Search, Star, Percent, Clock3, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";

const Wrap = ({ eyebrow, title, subtitle, children, testid }) => (
  <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-20" data-testid={testid}>
    <p className="eyebrow">{eyebrow}</p>
    <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight mt-3 max-w-3xl">{title}</h1>
    {subtitle && <p className="text-slate-400 mt-5 max-w-2xl text-base sm:text-lg">{subtitle}</p>}
    <div className="mt-14">{children}</div>
  </div>
);

const STEPS = [
  [Search, "Discover", "Search same city, nearby radius, state, country, worldwide or remote. AI ranks by fit and explains why."],
  [Megaphone, "Create campaigns", "Brands post campaigns; creators post collaboration proposals. AI turns a sentence into a full brief."],
  [Inbox, "Invite & express interest", "Send invitations or respond to campaigns with a pitch and optional proposed fee."],
  [Handshake, "Negotiate & agree", "Offers, counteroffers and milestones. Both sides accept the non-circumvention agreement, then terms lock."],
  [MessagesSquare, "Collaborate", "Secure in-app chat with AI drafting, summaries and translation."],
  [FileCheck2, "Deliver & approve", "Creators submit content per milestone; brands approve or request revisions, with an AI brief check."],
  [Star, "Review", "Mutual reviews unlock only after completion — building genuine reputations."],
  [BadgeCheck, "Get verified", "Identity, business and social checks reviewed by RayCollab admins."],
];

export function HowItWorks() {
  return (
    <Wrap testid="how-it-works-page" eyebrow="How it works" title="From first match to finished collaboration." subtitle="One workflow for brands, creators and agencies — with AI handling the busywork and people making the decisions.">
      <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-5">
        {STEPS.map(([Icon, t, d], i) => (
          <div key={t} className="surface surface-hover p-6">
            <div className="flex items-center justify-between"><Icon className="h-5 w-5 text-blue-400" /><span className="font-mono text-xs text-slate-500">{String(i + 1).padStart(2, "0")}</span></div>
            <p className="font-display text-lg font-semibold mt-5">{t}</p>
            <p className="text-sm text-slate-400 mt-2">{d}</p>
          </div>
        ))}
      </div>
      <div className="mt-12 flex gap-3"><Button className="rounded-full btn-glow" asChild><Link to="/signup" data-testid="how-signup-cta">Get started</Link></Button></div>
    </Wrap>
  );
}

export function Pricing() {
  const tiers = [
    [Percent, "Collaboration commission", "Free to join and discover. A platform commission applies only to agreed collaborations. The applicable rate is shown and locked into each agreement before you accept.", "Shown before you agree"],
    [Sparkles, "Creator promotion packages", "Boost creator proposals into clearly labeled sponsored placements targeted by city, country and industry.", "Coming in Phase 2"],
    [Crown, "Featured Creator subscriptions", "Monthly, quarterly and annual plans for homepage and discovery visibility. Separate from Verified status.", "Coming in Phase 2"],
  ];
  return (
    <Wrap testid="pricing-page" eyebrow="Pricing" title="Join free. Pay only when you collaborate." subtitle="Paid plans and secure provider-managed payments are being prepared. Prices will be published here when they launch.">
      <div className="grid md:grid-cols-3 gap-5">
        {tiers.map(([Icon, t, d, tag]) => (
          <div key={t} className="surface p-8 flex flex-col gap-4">
            <Icon className="h-6 w-6 text-cyan-400" />
            <p className="font-display text-xl font-semibold">{t}</p>
            <p className="text-sm text-slate-400 flex-1">{d}</p>
            <span className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-amber-300"><Clock3 className="h-3.5 w-3.5" />{tag}</span>
          </div>
        ))}
      </div>
    </Wrap>
  );
}

export function FeaturedCreators() {
  return (
    <Wrap testid="featured-page" eyebrow="Featured creators" title="Featured placements are coming soon." subtitle="Featured Creators will be paid, clearly labeled sponsored placements — always separate from the Verified badge, which is earned through checks.">
      <div className="surface p-8 max-w-2xl grain">
        <p className="text-slate-300">Until subscriptions launch, no creator is shown as Featured. Explore all creators with location-aware matching instead.</p>
        <Button className="rounded-full btn-glow mt-6" asChild><Link to="/discover/creators" data-testid="featured-discover-cta">Discover creators</Link></Button>
      </div>
    </Wrap>
  );
}
