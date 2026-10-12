import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { BarChart3, CreditCard, Eye, Bookmark, Send, Inbox, Handshake, Briefcase, Wallet, Percent, Landmark } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis, Legend } from "recharts";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api, errMsg, fmtDate, money } from "@/lib/api";
import { AIButton, AINote, EmptyState, Field, Loader, PageHeader, Prose, StatCard, StatusBadge } from "@/components/common";
import { PaymentsSetupNote } from "@/components/PayButton";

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
          <div className="flex justify-between text-sm pt-2 border-t border-white/5"><span className="text-slate-400">Paid out</span><span className="font-mono text-emerald-300">{money(t.paid_out, cur)}</span></div>
          <div className="flex justify-between text-sm"><span className="text-slate-400">Pending payout</span><span className="font-mono text-amber-300">{money(t.pending_payout, cur)}</span></div>
        </div>
      ))}
    </div>
  );
}

const BIZ = ["individual", "proprietorship", "partnership", "private_limited", "llp", "other"];
const nul = (v) => (v && String(v).trim() ? v : null);

function PayoutAccount({ account, onSaved }) {
  const has = account && account.status !== "not_set";
  const [edit, setEdit] = useState(!has);
  const d = account?.details || {};
  const [f, setF] = useState({ account_holder: d.account_holder || "", email: d.email || "", phone: d.phone || "", business_type: d.business_type || "individual", legal_business_name: d.legal_business_name || "", pan: d.pan || "", gst: d.gst || "", bank_account_number: "", ifsc: d.ifsc || "", upi_id: d.upi_id || "" });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const submit = async () => {
    try {
      await api.post("/payments/payout-account", { ...f, email: nul(f.email), phone: nul(f.phone), legal_business_name: nul(f.legal_business_name), pan: nul(f.pan), gst: nul(f.gst), bank_account_number: nul(f.bank_account_number), ifsc: nul(f.ifsc), upi_id: nul(f.upi_id) });
      toast.success("Payout details saved"); setEdit(false); onSaved();
    } catch (e) { toast.error(errMsg(e)); }
  };
  return (
    <div className="surface p-6 space-y-4" data-testid="payout-account-card">
      <div className="flex items-center justify-between gap-2">
        <p className="font-display font-semibold flex items-center gap-2"><Landmark className="h-4 w-4 text-slate-400" />Payout account</p>
        {has && <StatusBadge status={account.status} testid="payout-account-status" />}
      </div>
      {!edit ? (
        <div className="text-sm space-y-1.5" data-testid="payout-account-summary">
          <div className="flex justify-between"><span className="text-slate-400">Account holder</span><span>{d.account_holder}</span></div>
          {d.bank_account_last4 && <div className="flex justify-between"><span className="text-slate-400">Bank account</span><span className="font-mono">•••• {d.bank_account_last4}{d.ifsc ? ` · ${d.ifsc}` : ""}</span></div>}
          {d.upi_id && <div className="flex justify-between"><span className="text-slate-400">UPI</span><span className="font-mono">{d.upi_id}</span></div>}
          {account.linked_account_id && <div className="flex justify-between"><span className="text-slate-400">Razorpay linked account</span><span className="font-mono text-xs">{account.linked_account_id}</span></div>}
          {account.error && <p className="text-xs text-amber-300">{account.error}</p>}
          <p className="text-[11px] text-slate-500 pt-2">{account.status === "active" ? "Payouts transfer automatically when a brand approves a milestone." : "Your details are saved. The linked account activates once the payment provider is connected."}</p>
          <Button size="sm" variant="secondary" className="rounded-full mt-2" onClick={() => setEdit(true)} data-testid="payout-account-edit-btn">Edit details</Button>
        </div>
      ) : (
        <div className="space-y-3" data-testid="payout-account-form">
          <p className="text-xs text-slate-400">Where should RayCollab send your share? Details go straight to Razorpay Route — RayCollab never holds your money.</p>
          <div className="grid sm:grid-cols-2 gap-3">
            <Field label="Account holder name"><Input value={f.account_holder} onChange={set("account_holder")} data-testid="payout-holder" /></Field>
            <Field label="Business type"><Select value={f.business_type} onValueChange={(v) => setF({ ...f, business_type: v })}><SelectTrigger data-testid="payout-business-type"><SelectValue /></SelectTrigger><SelectContent>{BIZ.map((b) => <SelectItem key={b} value={b} className="capitalize">{b.replace("_", " ")}</SelectItem>)}</SelectContent></Select></Field>
            <Field label="Email"><Input type="email" value={f.email} onChange={set("email")} data-testid="payout-email" /></Field>
            <Field label="Phone"><Input value={f.phone} onChange={set("phone")} placeholder="10-digit mobile" data-testid="payout-phone" /></Field>
            <Field label="PAN" hint="Required for payouts in India"><Input value={f.pan} onChange={(e) => setF({ ...f, pan: e.target.value.toUpperCase() })} maxLength={10} data-testid="payout-pan" /></Field>
            <Field label="GSTIN (optional)"><Input value={f.gst} onChange={(e) => setF({ ...f, gst: e.target.value.toUpperCase() })} maxLength={15} data-testid="payout-gst" /></Field>
            <Field label="Bank account number"><Input value={f.bank_account_number} onChange={set("bank_account_number")} placeholder={d.bank_account_last4 ? `Saved •••• ${d.bank_account_last4}` : ""} data-testid="payout-bank-account" /></Field>
            <Field label="IFSC"><Input value={f.ifsc} onChange={(e) => setF({ ...f, ifsc: e.target.value.toUpperCase() })} maxLength={11} data-testid="payout-ifsc" /></Field>
            <Field label="UPI ID (optional)" className="sm:col-span-2"><Input value={f.upi_id} onChange={set("upi_id")} placeholder="name@bank" data-testid="payout-upi" /></Field>
          </div>
          <div className="flex gap-2">
            <Button size="sm" className="rounded-full btn-glow" onClick={submit} disabled={f.account_holder.trim().length < 2} data-testid="payout-account-save-btn">Save payout details</Button>
            {has && <Button size="sm" variant="ghost" className="rounded-full" onClick={() => setEdit(false)} data-testid="payout-account-cancel-btn">Cancel</Button>}
          </div>
        </div>
      )}
    </div>
  );
}

function PayoutsTable({ payouts }) {
  if (!payouts.length) return null;
  return (
    <div className="surface overflow-x-auto" data-testid="payouts-section">
      <Table data-testid="payouts-table">
        <TableHeader><TableRow><TableHead>Milestone</TableHead><TableHead>Collaboration</TableHead><TableHead>Gross</TableHead><TableHead>Your share</TableHead><TableHead>Status</TableHead><TableHead>Date</TableHead></TableRow></TableHeader>
        <TableBody>{payouts.map((p) => (
          <TableRow key={p.id} data-testid={`payout-row-${p.id}`}>
            <TableCell>{p.milestone_title}</TableCell>
            <TableCell><Link to={`/app/collaborations/${p.collaboration_id}`} className="hover:text-blue-300">{p.collaboration_title}</Link></TableCell>
            <TableCell className="font-mono text-slate-400">{money(p.gross_amount, p.currency)}</TableCell>
            <TableCell className="font-mono">{money(p.amount, p.currency)}<span className="block text-[10px] text-slate-500">after {p.commission_pct}% commission</span></TableCell>
            <TableCell><StatusBadge status={p.status} />{p.reference && <span className="block text-[10px] font-mono text-slate-500 mt-1">{p.reference}</span>}</TableCell>
            <TableCell className="text-slate-400 text-xs">{fmtDate(p.paid_at || p.created_at)}</TableCell>
          </TableRow>
        ))}</TableBody>
      </Table>
    </div>
  );
}

export function Earnings() {
  const [d, setD] = useState(null);
  const load = useCallback(() => api.get("/earnings").then((r) => setD(r.data)), []);
  useEffect(() => { load(); }, [load]);
  if (!d) return <Loader />;
  return (
    <div data-testid="earnings-page">
      <PageHeader title="Earnings & payouts" subtitle="Contracted value from your agreements, and your share released per approved milestone."
        actions={<Button variant="secondary" className="rounded-full" asChild><Link to="/app/payments" data-testid="earnings-payments-link"><CreditCard className="h-4 w-4" />Payments & invoices</Link></Button>} />
      <PaymentsSetupNote />
      <div className="grid lg:grid-cols-3 gap-6 items-start">
        <div className="lg:col-span-2 space-y-6">
          {d.rows.length === 0 ? <EmptyState icon={Wallet} title="No agreements yet" text="When a brand accepts your offer, the agreed amount shows up here." /> : <>
            <Totals totals={d.totals} />
            <PayoutsTable payouts={d.payouts || []} />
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
        <PayoutAccount key={d.payout_account?.updated_at || "new"} account={d.payout_account} onSaved={load} />
      </div>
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
