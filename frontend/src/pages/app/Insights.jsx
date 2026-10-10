import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { BarChart3, CreditCard, Eye, Bookmark, Send, Inbox, Handshake, Briefcase, Wallet, Percent } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis, Legend } from "recharts";
import { toast } from "sonner";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api, errMsg, fmtDate, money } from "@/lib/api";
import { AIButton, AINote, EmptyState, Loader, PageHeader, Prose, StatCard, StatusBadge } from "@/components/common";

function Totals({ totals }) {
  return (
    <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4 mb-8">
      {Object.entries(totals).map(([cur, t]) => (
        <div key={cur} className="surface p-6 space-y-2" data-testid={`earnings-total-${cur}`}>
          <p className="eyebrow">{cur}</p>
          <p className="font-display text-3xl font-semibold">{money(t.contracted, cur)}</p>
          <p className="text-xs text-slate-500">Total contracted</p>
          <div className="flex justify-between text-sm pt-2 border-t border-white/5"><span className="text-slate-400">Active</span><span className="font-mono">{money(t.active, cur)}</span></div>
          <div className="flex justify-between text-sm"><span className="text-slate-400">Completed</span><span className="font-mono">{money(t.completed, cur)}</span></div>
        </div>
      ))}
    </div>
  );
}

export function Earnings() {
  const [d, setD] = useState(null);
  useEffect(() => { api.get("/earnings").then((r) => setD(r.data)); }, []);
  if (!d) return <Loader />;
  return (
    <div data-testid="earnings-page">
      <PageHeader title="Earnings" subtitle="Contracted value from your RayCollab agreements." />
      <div className="surface p-5 mb-6 flex gap-3 items-start ring-1 ring-amber-500/20" data-testid="payouts-disabled-note">
        <CreditCard className="h-5 w-5 text-amber-300 shrink-0 mt-0.5" />
        <p className="text-sm text-slate-300">Payouts are not enabled yet (Phase 2). Amounts below are agreed contract values — no money moves through RayCollab today.</p>
      </div>
      {d.rows.length === 0 ? <EmptyState icon={Wallet} title="No agreements yet" text="When a brand accepts your offer, the agreed amount shows up here." /> : <>
        <Totals totals={d.totals} />
        <div className="surface overflow-x-auto">
          <Table data-testid="earnings-table">
            <TableHeader><TableRow><TableHead>Collaboration</TableHead><TableHead>Amount</TableHead><TableHead>Commission</TableHead><TableHead>Status</TableHead><TableHead>Payment</TableHead><TableHead>Agreed</TableHead></TableRow></TableHeader>
            <TableBody>
              {d.rows.map((r) => (
                <TableRow key={r.agreement_id} data-testid={`earnings-row-${r.agreement_id}`}>
                  <TableCell>{r.collaboration_id ? <Link to={`/app/collaborations/${r.collaboration_id}`} className="hover:text-blue-300">{r.title}</Link> : r.title}</TableCell>
                  <TableCell className="font-mono">{money(r.amount, r.currency)}</TableCell>
                  <TableCell className="font-mono">{r.commission_pct}%</TableCell>
                  <TableCell><StatusBadge status={r.status} /></TableCell>
                  <TableCell><StatusBadge status={r.payment_status} /></TableCell>
                  <TableCell className="text-slate-400">{fmtDate(r.created_at)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </>}
    </div>
  );
}

function WeeklyChart({ data }) {
  return (
    <div className="surface p-6" data-testid="analytics-weekly-chart">
      <p className="font-display font-semibold mb-4">Collaborations — last 8 weeks</p>
      <div className="h-64">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data.map((w) => ({ ...w, week: w.week.slice(5) }))}>
            <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
            <XAxis dataKey="week" stroke="#64748b" fontSize={11} />
            <YAxis allowDecimals={false} stroke="#64748b" fontSize={11} width={28} />
            <Tooltip contentStyle={{ background: "#0F172A", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 12 }} cursor={{ fill: "rgba(37,99,235,0.08)" }} />
            <Legend wrapperStyle={{ fontSize: 12 }} />
            <Bar dataKey="collaborations" name="Started" fill="#2563EB" radius={[6, 6, 0, 0]} />
            <Bar dataKey="completed" name="Completed" fill="#06B6D4" radius={[6, 6, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

function AIReport() {
  const [busy, setBusy] = useState(false);
  const [text, setText] = useState("");
  const run = async () => {
    setBusy(true);
    try { const { data } = await api.post("/ai/analytics"); setText(data.text); } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  };
  return (
    <div className="surface p-6 space-y-3" data-testid="analytics-ai-report">
      <div className="flex items-center justify-between gap-3"><p className="font-display font-semibold">AI performance report</p>
        <AIButton loading={busy} onClick={run} size="sm" data-testid="analytics-ai-report-btn">{text ? "Regenerate" : "Generate report"}</AIButton></div>
      {text ? <><Prose text={text} testid="analytics-ai-report-text" /><AINote>AI analysis of your genuine platform metrics — verify before sharing.</AINote></>
        : <p className="text-sm text-slate-400">Get a short written summary of what is working and what to improve, based on your RayCollab data.</p>}
    </div>
  );
}

export function Analytics() {
  const [d, setD] = useState(null);
  useEffect(() => { api.get("/analytics/summary").then((r) => setD(r.data)); }, []);
  if (!d) return <Loader />;
  const cards = [
    ["Active campaigns", `${d.campaigns_active}/${d.campaigns_total}`, BarChart3], ["Campaign views", d.unique_views, Eye], ["Saves", d.saves, Bookmark],
    ["Invitations sent", d.invitations_sent, Send], ["Invitations received", d.invitations_received, Inbox],
    ["Acceptance rate", d.acceptance_rate == null ? "—" : `${d.acceptance_rate}%`, Percent],
    ["Negotiations", d.negotiations, Handshake], ["Collaborations active / done", `${d.collaborations_active} / ${d.collaborations_completed}`, Briefcase],
  ];
  return (
    <div data-testid="analytics-page">
      <PageHeader title="Analytics" subtitle="Genuine activity on RayCollab — no estimated or inflated metrics." />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        {cards.map(([l, v, Icon]) => <StatCard key={l} label={l} value={v} icon={Icon} testid={`analytics-${l.toLowerCase().replace(/[^a-z]+/g, "-")}`} />)}
      </div>
      <div className="grid lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <WeeklyChart data={d.weekly} />
          {d.campaigns.length > 0 && (
            <div className="surface overflow-x-auto">
              <Table data-testid="analytics-campaigns-table">
                <TableHeader><TableRow><TableHead>Campaign</TableHead><TableHead>Status</TableHead><TableHead>Views</TableHead><TableHead>Interests</TableHead><TableHead>Invites</TableHead><TableHead>Saves</TableHead></TableRow></TableHeader>
                <TableBody>{d.campaigns.map((c) => (
                  <TableRow key={c.id}><TableCell><Link to={`/app/campaigns/${c.id}`} className="hover:text-blue-300">{c.title}</Link></TableCell><TableCell><StatusBadge status={c.status} /></TableCell>
                    <TableCell className="font-mono">{c.views ?? 0}</TableCell><TableCell className="font-mono">{c.interests ?? 0}</TableCell><TableCell className="font-mono">{c.invites ?? 0}</TableCell><TableCell className="font-mono">{c.saves ?? 0}</TableCell></TableRow>
                ))}</TableBody>
              </Table>
            </div>
          )}
        </div>
        <div className="space-y-6">
          <div className="surface p-6 space-y-2" data-testid="analytics-contracted">
            <p className="eyebrow">Contracted value</p>
            {Object.keys(d.contracted_value).length === 0 ? <p className="text-sm text-slate-500">No agreements yet.</p>
              : Object.entries(d.contracted_value).map(([cur, v]) => <p key={cur} className="font-display text-2xl font-semibold">{money(v, cur)}</p>)}
            <p className="text-xs text-slate-500 pt-2">Rating {d.rating.rating_avg ? d.rating.rating_avg.toFixed(1) : "—"} · {d.rating.review_count} reviews</p>
          </div>
          <AIReport />
        </div>
      </div>
    </div>
  );
}
