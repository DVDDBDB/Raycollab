import { useCallback, useEffect, useState } from "react";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Banknote, Receipt, RefreshCw, CheckCircle2, Lock, Percent, Rocket, Crown, Wallet } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api, errMsg, fmtDate, money } from "@/lib/api";
import { EmptyState, Field, Loader, PageHeader, StatCard, StatusBadge, Tone } from "@/components/common";

const KIND = { collaboration: "Collaboration", promotion: "Promotion", subscription: "Subscription" };
const Filter = ({ value, onChange, options, testid, width = "w-44" }) => (
  <Select value={value} onValueChange={onChange}><SelectTrigger className={width} data-testid={testid}><SelectValue /></SelectTrigger>
    <SelectContent>{options.map((o) => <SelectItem key={o} value={o} className="capitalize">{o.replace(/_/g, " ")}</SelectItem>)}</SelectContent></Select>
);

export function ProviderBanner({ configured }) {
  return (
    <div className={`surface p-5 mb-6 flex items-start gap-3 ring-1 ${configured ? "ring-emerald-500/30" : "ring-amber-500/30"}`} data-testid="admin-provider-banner">
      <Lock className={`h-5 w-5 shrink-0 ${configured ? "text-emerald-300" : "text-amber-300"}`} />
      <p className="text-sm text-slate-300">{configured ? "Razorpay is connected. Orders, signature verification, Route transfers and webhooks are live." : "Razorpay is not connected. Add RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET and RAZORPAY_WEBHOOK_SECRET to the backend environment — checkout, payouts and webhooks switch on automatically, no code change needed."}</p>
    </div>
  );
}

/* ---------------- Payments ---------------- */
export function AdminPayments() {
  const [status, setStatus] = useState("all");
  const [kind, setKind] = useState("all");
  const [items, setItems] = useState(null);
  const [cfg, setCfg] = useState(null);
  const load = useCallback(() => api.get("/admin/payments", { params: { status: status === "all" ? undefined : status, kind: kind === "all" ? undefined : kind } }).then((r) => setItems(r.data)), [status, kind]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { api.get("/payments/config").then((r) => setCfg(r.data)); }, []);
  return (
    <div data-testid="admin-payments-page">
      <PageHeader title="Payments" subtitle="Every order created through Razorpay, with provider confirmation status. Records are written from provider evidence only."
        actions={<><Filter value={kind} onChange={setKind} options={["all", "collaboration", "promotion", "subscription"]} testid="admin-payments-kind" /><Filter value={status} onChange={setStatus} options={["all", "created", "secured", "settled", "failed", "refunded"]} testid="admin-payments-status" /></>} />
      {cfg && <ProviderBanner configured={cfg.enabled} />}
      {!items ? <Loader /> : items.length === 0 ? <EmptyState icon={Banknote} title="No payments" text="Orders appear here as soon as a brand funds a collaboration or someone buys a promotion or plan." /> : (
        <div className="surface overflow-x-auto">
          <Table data-testid="admin-payments-table">
            <TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Type</TableHead><TableHead>Description</TableHead><TableHead>Payer</TableHead><TableHead>Creator</TableHead><TableHead>Amount</TableHead><TableHead>Commission</TableHead><TableHead>Status</TableHead><TableHead>Provider ref</TableHead></TableRow></TableHeader>
            <TableBody>{items.map((p) => (
              <TableRow key={p.id} data-testid={`admin-payment-${p.id}`}>
                <TableCell className="text-xs text-slate-400 whitespace-nowrap">{fmtDate(p.created_at)}</TableCell>
                <TableCell><Tone tone="blue">{KIND[p.kind]}</Tone></TableCell>
                <TableCell className="max-w-[220px] truncate">{p.description}</TableCell>
                <TableCell className="text-sm">{p.payer?.name || "—"}</TableCell>
                <TableCell className="text-sm">{p.creator?.name || "—"}</TableCell>
                <TableCell className="font-mono">{money(p.amount, p.currency)}</TableCell>
                <TableCell className="font-mono text-slate-400">{p.kind === "collaboration" ? `${money(p.commission_amount, p.currency)} (${p.commission_pct}%)` : "—"}</TableCell>
                <TableCell><StatusBadge status={p.status} /></TableCell>
                <TableCell className="font-mono text-[11px] text-slate-400">{p.provider_payment_id || p.provider_order_id || "—"}</TableCell>
              </TableRow>
            ))}</TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}

/* ---------------- Payouts ---------------- */
function MarkPaidDialog({ payout, onClose, onDone }) {
  const [ref, setRef] = useState("");
  const submit = async () => { try { await api.post(`/admin/payouts/${payout.id}/mark-paid`, { reference: ref }); toast.success("Payout marked as paid"); onClose(); onDone(); } catch (e) { toast.error(errMsg(e)); } };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent data-testid="mark-paid-dialog">
        <DialogHeader><DialogTitle>Mark payout as paid manually</DialogTitle></DialogHeader>
        <p className="text-sm text-slate-400">{payout.creator?.name} · {payout.milestone_title} · <span className="font-mono">{money(payout.amount, payout.currency)}</span></p>
        <Field label="Bank / UPI reference" hint="Recorded in the audit log and shown to the creator."><Input value={ref} onChange={(e) => setRef(e.target.value)} data-testid="mark-paid-reference" /></Field>
        <DialogFooter><Button onClick={submit} disabled={ref.trim().length < 2} data-testid="mark-paid-confirm"><CheckCircle2 className="h-4 w-4" />Confirm</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function AdminPayouts() {
  const [status, setStatus] = useState("all");
  const [items, setItems] = useState(null);
  const [mark, setMark] = useState(null);
  const load = useCallback(() => api.get("/admin/payouts", { params: { status: status === "all" ? undefined : status } }).then((r) => setItems(r.data)), [status]);
  useEffect(() => { load(); }, [load]);
  const retry = async (id) => { try { await api.post(`/admin/payouts/${id}/retry`); toast.success("Transfer sent"); load(); } catch (e) { toast.error(errMsg(e)); } };
  return (
    <div data-testid="admin-payouts-page">
      <PageHeader title="Payouts" subtitle="Creator shares released per approved milestone. Route transfers run automatically; anything stuck can be retried or settled manually."
        actions={<Filter value={status} onChange={setStatus} options={["all", "pending", "pending_account", "transferred", "paid_manual", "failed"]} testid="admin-payouts-status" />} />
      {!items ? <Loader /> : items.length === 0 ? <EmptyState icon={Receipt} title="No payouts yet" text="Payouts are created when a brand approves a milestone on a funded collaboration." /> : (
        <div className="surface overflow-x-auto">
          <Table data-testid="admin-payouts-table">
            <TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Creator</TableHead><TableHead>Collaboration</TableHead><TableHead>Gross</TableHead><TableHead>Net payout</TableHead><TableHead>Status</TableHead><TableHead>Account</TableHead><TableHead /></TableRow></TableHeader>
            <TableBody>{items.map((p) => (
              <TableRow key={p.id} data-testid={`admin-payout-${p.id}`}>
                <TableCell className="text-xs text-slate-400 whitespace-nowrap">{fmtDate(p.created_at)}</TableCell>
                <TableCell className="text-sm">{p.creator?.name || "—"}</TableCell>
                <TableCell className="text-sm max-w-[220px]"><p className="truncate">{p.collaboration_title}</p><p className="text-xs text-slate-500 truncate">{p.milestone_title}</p></TableCell>
                <TableCell className="font-mono text-slate-400">{money(p.gross_amount, p.currency)}</TableCell>
                <TableCell className="font-mono">{money(p.amount, p.currency)}<span className="block text-[10px] text-slate-500">after {p.commission_pct}%</span></TableCell>
                <TableCell><StatusBadge status={p.status} />{p.error && <p className="text-[10px] text-red-300 mt-1 max-w-[160px] truncate" title={p.error}>{p.error}</p>}{p.reference && <p className="text-[10px] text-slate-400 mt-1 font-mono">{p.reference}</p>}</TableCell>
                <TableCell><StatusBadge status={p.account_status} /></TableCell>
                <TableCell>
                  {!["transferred", "paid_manual"].includes(p.status) && (
                    <div className="flex gap-1">
                      <Button size="sm" variant="ghost" onClick={() => retry(p.id)} data-testid={`payout-retry-${p.id}`}><RefreshCw className="h-3.5 w-3.5" />Retry</Button>
                      <Button size="sm" variant="secondary" onClick={() => setMark(p)} data-testid={`payout-mark-paid-${p.id}`}>Mark paid</Button>
                    </div>
                  )}
                </TableCell>
              </TableRow>
            ))}</TableBody>
          </Table>
        </div>
      )}
      {mark && <MarkPaidDialog payout={mark} onClose={() => setMark(null)} onDone={load} />}
    </div>
  );
}

/* ---------------- Revenue ---------------- */
const sumBy = (obj) => Object.entries(obj || {}).map(([cur, v]) => money(v, cur)).join(" · ") || "—";

export function AdminRevenue() {
  const [d, setD] = useState(null);
  useEffect(() => { api.get("/admin/revenue").then((r) => setD(r.data)); }, []);
  if (!d) return <Loader />;
  const c = d.counts;
  return (
    <div data-testid="admin-revenue-page">
      <PageHeader title="Revenue reports" subtitle="Separate figures per revenue stream, from provider-confirmed payments only." />
      <ProviderBanner configured={d.provider_configured} />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <StatCard label="Commission earned" value={sumBy(d.commission)} icon={Percent} hint={`${c.payments} confirmed payments`} testid="revenue-commission" accent />
        <StatCard label="Promotion sales" value={sumBy(d.promotions)} icon={Rocket} hint={`${c.active_promotions} active promotions`} testid="revenue-promotions" />
        <StatCard label="Subscriptions" value={sumBy(d.subscriptions)} icon={Crown} hint={`${c.active_subscriptions} active plans`} testid="revenue-subscriptions" />
        <StatCard label="GMV funded" value={sumBy(d.gmv)} icon={Banknote} hint="Collaboration value secured" testid="revenue-gmv" />
        <StatCard label="Pending payouts" value={sumBy(d.pending_payouts)} icon={Wallet} hint="Owed to creators" testid="revenue-pending-payouts" />
        <StatCard label="Payouts completed" value={c.payouts_done} icon={Receipt} testid="revenue-payouts-done" />
        <StatCard label="Failed payments" value={c.failed} icon={Lock} testid="revenue-failed" />
      </div>
      <div className="surface p-6" data-testid="revenue-weekly-chart">
        <p className="font-display font-semibold mb-4">Revenue — last 8 weeks</p>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={d.weekly.map((w) => ({ ...w, week: w.week.slice(5) }))}>
              <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
              <XAxis dataKey="week" stroke="#64748b" fontSize={11} /><YAxis stroke="#64748b" fontSize={11} width={48} />
              <Tooltip contentStyle={{ background: "#0F172A", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 12 }} cursor={{ fill: "rgba(37,99,235,0.08)" }} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="commission" name="Commission" stackId="a" fill="#2563EB" />
              <Bar dataKey="promotions" name="Promotions" stackId="a" fill="#06B6D4" />
              <Bar dataKey="subscriptions" name="Subscriptions" stackId="a" fill="#F59E0B" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
