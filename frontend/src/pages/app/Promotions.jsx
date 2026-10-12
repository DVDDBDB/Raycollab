import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Rocket, Eye, HeartHandshake, Clock3 } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { api, fmtDate, money } from "@/lib/api";
import { EmptyState, Field, Loader, PageHeader, StatusBadge, Tone } from "@/components/common";
import { PayButton, PaymentsSetupNote } from "@/components/PayButton";

function PackageCard({ pkg, campaignId, onPaid }) {
  return (
    <div className={`surface p-6 flex flex-col gap-3 ${pkg.priority >= 3 ? "ring-1 ring-ray/40" : ""}`} data-testid={`package-${pkg.id}`}>
      <div className="flex items-start justify-between gap-2"><p className="font-display text-lg font-semibold">{pkg.name}</p><Tone tone="amber">Priority {pkg.priority}</Tone></div>
      <p className="font-display text-3xl font-semibold">{money(pkg.price, pkg.currency)}</p>
      <p className="text-sm text-slate-400 flex-1">{pkg.description}</p>
      <ul className="text-xs text-slate-400 space-y-1"><li>• {pkg.duration_days} days of sponsored placement</li><li>• Shown in: {(pkg.placements || []).join(", ")}</li><li>• Clearly labeled as sponsored</li></ul>
      <PayButton orderUrl="/promotions/order" orderBody={{ package_id: pkg.id, campaign_id: campaignId }} label={`Promote for ${money(pkg.price, pkg.currency)}`} disabled={!campaignId} onPaid={onPaid} testid={`promote-btn-${pkg.id}`} size="sm" />
    </div>
  );
}

export default function Promotions() {
  const [packages, setPackages] = useState(null);
  const [campaigns, setCampaigns] = useState([]);
  const [mine, setMine] = useState([]);
  const [cid, setCid] = useState("");
  const load = useCallback(() => {
    api.get("/promotions/packages").then((r) => setPackages(r.data));
    api.get("/promotions/mine").then((r) => setMine(r.data));
    api.get("/campaigns/mine").then((r) => { const list = r.data.filter((c) => c.status === "active"); setCampaigns(list); setCid((v) => v || list[0]?.id || ""); });
  }, []);
  useEffect(() => { load(); }, [load]);
  return (
    <div data-testid="promotions-page">
      <PageHeader title="Paid promotions" subtitle="Boost one of your published proposals into clearly labeled sponsored placements that matching brands see first." />
      <PaymentsSetupNote />
      <div className="grid lg:grid-cols-3 gap-6 items-start">
        <div className="lg:col-span-2 space-y-6">
          <div className="surface p-6" data-testid="promotion-campaign-picker">
            <Field label="Campaign to promote" hint={campaigns.length === 0 ? "Publish a campaign first — only active campaigns can be promoted." : "Only your published (active) campaigns are listed."}>
              <Select value={cid} onValueChange={setCid} disabled={campaigns.length === 0}><SelectTrigger data-testid="promotion-campaign-select"><SelectValue placeholder="Choose a campaign" /></SelectTrigger>
                <SelectContent>{campaigns.map((c) => <SelectItem key={c.id} value={c.id}>{c.title}</SelectItem>)}</SelectContent></Select>
            </Field>
          </div>
          {!packages ? <Loader /> : packages.length === 0 ? <EmptyState icon={Rocket} title="No packages available" text="The administrator hasn't published promotion packages yet." /> : (
            <div className="grid md:grid-cols-3 gap-4">{packages.map((p) => <PackageCard key={p.id} pkg={p} campaignId={cid} onPaid={load} />)}</div>
          )}
        </div>
        <div className="surface p-6 space-y-3" data-testid="my-promotions">
          <p className="font-display font-semibold">Your promotions</p>
          {mine.length === 0 ? <p className="text-sm text-slate-500">No promotions yet.</p> : mine.map((p) => (
            <div key={p.id} className="rounded-xl border border-white/5 p-3 text-sm space-y-1.5" data-testid={`promotion-${p.id}`}>
              <div className="flex items-center justify-between gap-2"><Link to={`/app/campaigns/${p.campaign_id}`} className="font-medium truncate hover:text-blue-300">{p.campaign_title}</Link><StatusBadge status={p.status} /></div>
              <p className="text-xs text-slate-400">{p.package_name} · {fmtDate(p.starts_at)} → {fmtDate(p.ends_at)}</p>
              <div className="flex gap-4 text-xs text-slate-400"><span className="inline-flex items-center gap-1"><Eye className="h-3 w-3" />{p.stats?.views ?? 0} views</span><span className="inline-flex items-center gap-1"><HeartHandshake className="h-3 w-3" />{p.stats?.interests ?? 0} interests</span><span className="inline-flex items-center gap-1"><Clock3 className="h-3 w-3" />{p.stats?.impressions ?? 0} impressions</span></div>
            </div>
          ))}
          <p className="text-[11px] text-slate-500 pt-2 border-t border-white/5">Promotions go live after payment is confirmed{" "}and any required moderation. Stats are genuine platform activity.</p>
        </div>
      </div>
    </div>
  );
}
