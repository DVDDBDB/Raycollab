import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { BadgeCheck, FileCheck2, Handshake, Inbox, Megaphone, MessagesSquare, Search, Star, Percent, Clock3 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { api, money } from "@/lib/api";
import { Loader } from "@/components/common";
import { ProfileCard } from "@/components/cards";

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
  const [d, setD] = useState(null);
  useEffect(() => { Promise.all([api.get("/promotions/packages"), api.get("/plans"), api.get("/public/config")]).then(([a, b, c]) => setD({ packages: a.data, plans: b.data, config: c.data })).catch(() => setD({ packages: [], plans: [], config: {} })); }, []);
  const featured = (d?.plans || []).filter((p) => p.kind === "featured");
  const agency = (d?.plans || []).filter((p) => p.kind === "agency");
  return (
    <Wrap testid="pricing-page" eyebrow="Pricing" title="Join free. Pay only when you collaborate." subtitle="Discovery, matching, chat and the AI Studio are free. A platform commission applies only to agreed collaborations, and optional paid visibility is always labeled sponsored.">
      <div className="surface p-8 flex flex-col sm:flex-row gap-6 items-start mb-10" data-testid="pricing-commission">
        <Percent className="h-8 w-8 text-cyan-400 shrink-0" />
        <div><p className="font-display text-xl font-semibold">Collaboration commission</p>
          <p className="text-sm text-slate-400 mt-2 max-w-2xl">Free to join and discover. A platform commission applies only to agreed collaborations, is shown before you accept and is locked into each agreement. Repeat collaborations through RayCollab qualify for a reduced rate. Payments are protected via Razorpay and the creator's share is released as milestones are approved.</p></div>
      </div>
      {!d ? <Loader /> : <>
        <PlanGroup eyebrow="Creator promotion packages" title="Boost a proposal into sponsored placements" items={d.packages} testid="pricing-packages"
          render={(p) => <><p className="font-display text-3xl font-semibold">{money(p.price, p.currency)}</p><p className="text-sm text-slate-400 flex-1">{p.description}</p><p className="text-xs text-slate-500">{p.duration_days} days · {(p.placements || []).join(", ")}</p></>} />
        <PlanGroup eyebrow="Featured Creator subscriptions" title="Sponsored visibility for creators" items={featured} testid="pricing-featured"
          render={(p) => <><p className="font-display text-3xl font-semibold">{money(p.price, p.currency)}<span className="text-sm text-slate-400 font-sans font-normal"> / {p.period.replace("ly", "")}</span></p><ul className="text-sm text-slate-400 space-y-1 flex-1">{(p.benefits || []).map((b) => <li key={b}>• {b}</li>)}</ul></>} />
        <PlanGroup eyebrow="Agency plans" title="For agencies managing clients and rosters" items={agency} testid="pricing-agency"
          render={(p) => <><p className="font-display text-3xl font-semibold">{money(p.price, p.currency)}<span className="text-sm text-slate-400 font-sans font-normal"> / {p.period.replace("ly", "")}</span></p><ul className="text-sm text-slate-400 space-y-1 flex-1">{(p.benefits || []).map((b) => <li key={b}>• {b}</li>)}</ul></>} />
        <p className="text-xs text-slate-500 mt-6 flex items-center gap-2"><Clock3 className="h-3.5 w-3.5" />{d.config.payments_enabled ? "Checkout is live via Razorpay." : "Checkout opens as soon as the payment provider is connected. Prices shown are final."}</p>
        <div className="mt-10 flex gap-3"><Button className="rounded-full btn-glow" asChild><Link to="/signup" data-testid="pricing-signup-cta">Get started free</Link></Button></div>
      </>}
    </Wrap>
  );
}

function PlanGroup({ eyebrow, title, items, render, testid }) {
  if (!items.length) return null;
  return (
    <div className="mb-12" data-testid={testid}>
      <p className="eyebrow">{eyebrow}</p>
      <h2 className="font-display text-2xl font-semibold mt-2 mb-6">{title}</h2>
      <div className="grid md:grid-cols-3 gap-5">{items.map((p) => (
        <div key={p.id} className="surface surface-hover p-7 flex flex-col gap-3" data-testid={`${testid}-${p.id}`}>
          <div className="flex items-center justify-between gap-2"><p className="font-display text-lg font-semibold">{p.name}</p><span className="text-[10px] font-mono uppercase tracking-wider text-amber-300">Sponsored</span></div>
          {render(p)}
        </div>
      ))}</div>
    </div>
  );
}

export function FeaturedCreators() {
  const [items, setItems] = useState(null);
  useEffect(() => { api.get("/featured/creators", { params: { limit: 24 } }).then((r) => setItems(r.data)).catch(() => setItems([])); }, []);
  return (
    <Wrap testid="featured-page" eyebrow="Featured creators" title={items?.length ? "Creators with sponsored placements." : "No featured placements right now."} subtitle="Featured Creators are paid, clearly labeled sponsored placements — always separate from the Verified badge, which is earned through checks.">
      {!items ? <Loader /> : items.length === 0 ? (
        <div className="surface p-8 max-w-2xl grain">
          <p className="text-slate-300">No creator is currently featured. Explore all creators with location-aware matching instead.</p>
          <Button className="rounded-full btn-glow mt-6" asChild><Link to="/discover/creators" data-testid="featured-discover-cta">Discover creators</Link></Button>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5" data-testid="featured-grid">{items.map((u) => <ProfileCard key={u.id} item={u} publicMode />)}</div>
      )}
    </Wrap>
  );
}
