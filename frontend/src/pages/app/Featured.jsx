import { useCallback, useEffect, useState } from "react";
import { Crown, Check } from "lucide-react";
import { api, fmtDate, money } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { EmptyState, Loader, PageHeader, StatusBadge, Tone } from "@/components/common";
import { PayButton, PaymentsSetupNote } from "@/components/PayButton";

function PlanCard({ plan, current, onPaid }) {
  const active = current?.plan_id === plan.id && current?.status === "active";
  return (
    <div className={`surface p-6 flex flex-col gap-3 ${active ? "ring-1 ring-emerald-500/40" : plan.period === "annual" ? "ring-1 ring-ray/40" : ""}`} data-testid={`plan-${plan.id}`}>
      <div className="flex items-start justify-between gap-2"><p className="font-display text-lg font-semibold">{plan.name}</p>{active ? <Tone tone="emerald">Current</Tone> : <Tone tone="slate">{plan.period}</Tone>}</div>
      <p className="font-display text-3xl font-semibold">{money(plan.price, plan.currency)}<span className="text-sm text-slate-400 font-sans font-normal"> / {plan.period.replace("ly", "")}</span></p>
      {plan.description && <p className="text-sm text-slate-400">{plan.description}</p>}
      <ul className="text-sm text-slate-300 space-y-1.5 flex-1">{(plan.benefits || []).map((b) => <li key={b} className="flex gap-2"><Check className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />{b}</li>)}</ul>
      <PayButton orderUrl="/subscriptions/order" orderBody={{ plan_id: plan.id }} label={active ? "Extend plan" : "Subscribe"} onPaid={onPaid} testid={`subscribe-btn-${plan.id}`} size="sm" />
    </div>
  );
}

export default function Featured() {
  const { user } = useAuth();
  const kind = user.role === "agency" ? "agency" : "featured";
  const [plans, setPlans] = useState(null);
  const [subs, setSubs] = useState([]);
  const load = useCallback(() => {
    api.get("/plans", { params: { kind } }).then((r) => setPlans(r.data));
    api.get("/subscriptions/mine").then((r) => setSubs(r.data));
  }, [kind]);
  useEffect(() => { load(); }, [load]);
  const current = subs.find((s) => s.status === "active");
  const agency = kind === "agency";
  return (
    <div data-testid="featured-page">
      <PageHeader title={agency ? "Agency plans" : "Featured Creator plans"}
        subtitle={agency ? "Unlock unlimited client and roster links, shared reporting and priority support." : "Sponsored visibility on the homepage, discovery and your city's featured section. Always labeled as sponsored and always separate from the Verified badge."} />
      <PaymentsSetupNote />
      {current && (
        <div className="surface p-5 mb-6 flex flex-wrap items-center gap-3 ring-1 ring-emerald-500/30" data-testid="current-subscription">
          <Crown className="h-5 w-5 text-emerald-300" />
          <p className="text-sm flex-1"><b>{current.plan_name}</b> is active until {fmtDate(current.ends_at)}.</p>
          <StatusBadge status={current.status} />
        </div>
      )}
      {!plans ? <Loader /> : plans.length === 0 ? <EmptyState icon={Crown} title="No plans published yet" /> : (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">{plans.map((p) => <PlanCard key={p.id} plan={p} current={current} onPaid={load} />)}</div>
      )}
      {subs.length > 0 && (
        <div className="surface p-6 mt-8 space-y-2" data-testid="subscription-history">
          <p className="font-display font-semibold">Subscription history</p>
          {subs.map((s) => <div key={s.id} className="flex flex-wrap items-center justify-between gap-2 text-sm py-2 border-b border-white/5 last:border-0"><span>{s.plan_name}</span><span className="text-xs text-slate-400">{fmtDate(s.starts_at)} → {fmtDate(s.ends_at)}</span><StatusBadge status={s.status} /></div>)}
        </div>
      )}
    </div>
  );
}
