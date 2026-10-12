import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Crown, Pencil, Percent, Plus, Rocket, Tags, Trash2, Check, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api, errMsg, fmtDate, money, CURRENCIES } from "@/lib/api";
import { ChipSelect, EmptyState, Field, ListInput, Loader, PageHeader, StatusBadge, Tone, UserAvatar } from "@/components/common";

const save = async (fn, ok, after) => { try { await fn(); toast.success(ok); after?.(); } catch (e) { toast.error(errMsg(e)); } };
const Sel = ({ value, onChange, options, testid }) => (
  <Select value={value} onValueChange={onChange}><SelectTrigger data-testid={testid}><SelectValue /></SelectTrigger>
    <SelectContent>{options.map((o) => <SelectItem key={o} value={o} className="capitalize">{o.replace(/_/g, " ")}</SelectItem>)}</SelectContent></Select>
);
const Active = ({ v, set, testid }) => <label className="flex items-center gap-3 text-sm"><Switch checked={v.active} onCheckedChange={(x) => set("active")(x)} data-testid={testid} />Active (visible to users)</label>;

/* ---------------- Promotion packages + moderation ---------------- */
const EMPTY_PKG = { name: "", description: "", price: "", currency: "INR", duration_days: 30, priority: 1, placements: ["discovery", "homepage"], active: true };

function PackageDialog({ pkg, onClose, onSaved }) {
  const [v, setV] = useState(pkg.id ? { ...EMPTY_PKG, ...pkg } : EMPTY_PKG);
  const set = (k) => (x) => setV({ ...v, [k]: x?.target ? x.target.value : x });
  const body = { ...v, price: Number(v.price), duration_days: Number(v.duration_days), priority: Number(v.priority) };
  const submit = () => save(() => (pkg.id ? api.put(`/admin/promotion-packages/${pkg.id}`, body) : api.post("/admin/promotion-packages", body)), "Package saved", () => { onClose(); onSaved(); });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg" data-testid="package-dialog">
        <DialogHeader><DialogTitle>{pkg.id ? "Edit package" : "New promotion package"}</DialogTitle></DialogHeader>
        <Field label="Name"><Input value={v.name} onChange={set("name")} data-testid="package-name" /></Field>
        <Field label="Description"><Textarea rows={2} value={v.description} onChange={set("description")} data-testid="package-description" /></Field>
        <div className="grid grid-cols-3 gap-3">
          <Field label="Price" className="col-span-2"><Input type="number" min="1" value={v.price} onChange={set("price")} data-testid="package-price" /></Field>
          <Field label="Currency"><Sel value={v.currency} onChange={set("currency")} options={CURRENCIES} testid="package-currency" /></Field>
          <Field label="Duration (days)"><Input type="number" min="1" max="365" value={v.duration_days} onChange={set("duration_days")} data-testid="package-duration" /></Field>
          <Field label="Priority (1–10)" className="col-span-2"><Input type="number" min="1" max="10" value={v.priority} onChange={set("priority")} data-testid="package-priority" /></Field>
        </div>
        <Field label="Placements"><ChipSelect options={["discovery", "homepage", "city", "category"]} value={v.placements} onChange={set("placements")} testid="package-placements" /></Field>
        <Active v={v} set={set} testid="package-active" />
        <DialogFooter><Button onClick={submit} disabled={v.name.length < 2 || !Number(v.price)} data-testid="package-save">Save package</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function PromotionRow({ p, reload }) {
  const [note, setNote] = useState("");
  const moderate = (action) => save(() => api.post(`/admin/promotions/${p.id}/moderate`, { action, note }), `Promotion ${action}d`, reload);
  return (
    <div className="rounded-xl border border-white/5 p-4 space-y-2 text-sm" data-testid={`admin-promotion-${p.id}`}>
      <div className="flex flex-wrap items-center justify-between gap-2"><div><p className="font-medium">{p.campaign_title}</p><p className="text-xs text-slate-400">{p.owner?.name} · {p.package_name} · {fmtDate(p.starts_at)} → {fmtDate(p.ends_at)}</p></div><StatusBadge status={p.status} /></div>
      {p.status === "pending_moderation" && (
        <div className="flex flex-col sm:flex-row gap-2">
          <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Moderation note (optional)" data-testid={`promotion-note-${p.id}`} />
          <Button size="sm" onClick={() => moderate("approve")} data-testid={`promotion-approve-${p.id}`}><Check className="h-4 w-4" />Approve</Button>
          <Button size="sm" variant="ghost" onClick={() => moderate("reject")} data-testid={`promotion-reject-${p.id}`}><X className="h-4 w-4" />Reject</Button>
        </div>
      )}
    </div>
  );
}

export function AdminPromotions() {
  const [pkgs, setPkgs] = useState(null);
  const [promos, setPromos] = useState([]);
  const [edit, setEdit] = useState(null);
  const load = useCallback(() => { api.get("/admin/promotion-packages").then((r) => setPkgs(r.data)); api.get("/admin/promotions").then((r) => setPromos(r.data)); }, []);
  useEffect(() => { load(); }, [load]);
  return (
    <div data-testid="admin-promotions-page">
      <PageHeader title="Promotions" subtitle="Promotion packages creators can buy, and every purchased promotion with its moderation status. Pricing is versioned — existing purchases keep their terms."
        actions={<Button className="rounded-full btn-glow" onClick={() => setEdit(EMPTY_PKG)} data-testid="package-new-btn"><Plus className="h-4 w-4" />New package</Button>} />
      <div className="grid lg:grid-cols-3 gap-6 items-start">
        <div className="lg:col-span-2">
          {!pkgs ? <Loader /> : pkgs.length === 0 ? <EmptyState icon={Rocket} title="No packages yet" /> : (
            <div className="surface overflow-x-auto">
              <Table data-testid="admin-packages-table">
                <TableHeader><TableRow><TableHead>Package</TableHead><TableHead>Price</TableHead><TableHead>Duration</TableHead><TableHead>Priority</TableHead><TableHead>Placements</TableHead><TableHead>Status</TableHead><TableHead /></TableRow></TableHeader>
                <TableBody>{pkgs.map((p) => (
                  <TableRow key={p.id} data-testid={`admin-package-${p.id}`}>
                    <TableCell><p className="font-medium">{p.name}</p><p className="text-xs text-slate-500 max-w-[260px] truncate">{p.description}</p></TableCell>
                    <TableCell className="font-mono">{money(p.price, p.currency)}</TableCell><TableCell className="font-mono">{p.duration_days}d</TableCell><TableCell className="font-mono">{p.priority}</TableCell>
                    <TableCell className="text-xs text-slate-400">{(p.placements || []).join(", ")}</TableCell>
                    <TableCell><StatusBadge status={p.active ? "active" : "hidden"} /><span className="block text-[10px] text-slate-500 mt-1">v{p.version}</span></TableCell>
                    <TableCell><Button size="sm" variant="secondary" onClick={() => setEdit(p)} data-testid={`package-edit-${p.id}`}><Pencil className="h-3.5 w-3.5" />Edit</Button></TableCell>
                  </TableRow>
                ))}</TableBody>
              </Table>
            </div>
          )}
        </div>
        <div className="surface p-6 space-y-3" data-testid="admin-promotions-list">
          <p className="font-display font-semibold">Purchased promotions</p>
          {promos.length === 0 ? <p className="text-sm text-slate-500">No promotions purchased yet.</p> : promos.map((p) => <PromotionRow key={p.id} p={p} reload={load} />)}
        </div>
      </div>
      {edit && <PackageDialog pkg={edit} onClose={() => setEdit(null)} onSaved={load} />}
    </div>
  );
}

/* ---------------- Subscription plans ---------------- */
const EMPTY_PLAN = { name: "", kind: "featured", description: "", price: "", currency: "INR", period: "monthly", benefits: [], countries: [], active: true };

function PlanDialog({ plan, onClose, onSaved }) {
  const [v, setV] = useState(plan.id ? { ...EMPTY_PLAN, ...plan } : EMPTY_PLAN);
  const set = (k) => (x) => setV({ ...v, [k]: x?.target ? x.target.value : x });
  const body = { ...v, price: Number(v.price) };
  const submit = () => save(() => (plan.id ? api.put(`/admin/plans/${plan.id}`, body) : api.post("/admin/plans", body)), "Plan saved", () => { onClose(); onSaved(); });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto" data-testid="plan-dialog">
        <DialogHeader><DialogTitle>{plan.id ? "Edit plan" : "New subscription plan"}</DialogTitle></DialogHeader>
        <Field label="Name"><Input value={v.name} onChange={set("name")} data-testid="plan-name" /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Audience"><Sel value={v.kind} onChange={set("kind")} options={["featured", "agency"]} testid="plan-kind" /></Field>
          <Field label="Billing period"><Sel value={v.period} onChange={set("period")} options={["monthly", "quarterly", "annual"]} testid="plan-period" /></Field>
          <Field label="Price"><Input type="number" min="1" value={v.price} onChange={set("price")} data-testid="plan-price" /></Field>
          <Field label="Currency"><Sel value={v.currency} onChange={set("currency")} options={CURRENCIES} testid="plan-currency" /></Field>
        </div>
        <Field label="Description"><Textarea rows={2} value={v.description} onChange={set("description")} data-testid="plan-description" /></Field>
        <Field label="Benefits"><ListInput value={v.benefits} onChange={set("benefits")} placeholder="Add a benefit" testid="plan-benefits" /></Field>
        <Active v={v} set={set} testid="plan-active" />
        <DialogFooter><Button onClick={submit} disabled={v.name.length < 2 || !Number(v.price)} data-testid="plan-save">Save plan</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function AdminPlans() {
  const [plans, setPlans] = useState(null);
  const [edit, setEdit] = useState(null);
  const load = useCallback(() => api.get("/admin/plans").then((r) => setPlans(r.data)), []);
  useEffect(() => { load(); }, [load]);
  return (
    <div data-testid="admin-plans-page">
      <PageHeader title="Subscription plans" subtitle="Featured Creator and Agency tiers. Monthly, quarterly and annual billing through Razorpay."
        actions={<Button className="rounded-full btn-glow" onClick={() => setEdit(EMPTY_PLAN)} data-testid="plan-new-btn"><Plus className="h-4 w-4" />New plan</Button>} />
      {!plans ? <Loader /> : plans.length === 0 ? <EmptyState icon={Tags} title="No plans yet" /> : (
        <div className="surface overflow-x-auto">
          <Table data-testid="admin-plans-table">
            <TableHeader><TableRow><TableHead>Plan</TableHead><TableHead>Audience</TableHead><TableHead>Price</TableHead><TableHead>Period</TableHead><TableHead>Benefits</TableHead><TableHead>Status</TableHead><TableHead /></TableRow></TableHeader>
            <TableBody>{plans.map((p) => (
              <TableRow key={p.id} data-testid={`admin-plan-${p.id}`}>
                <TableCell className="font-medium">{p.name}</TableCell><TableCell><Tone tone={p.kind === "agency" ? "cyan" : "amber"}>{p.kind}</Tone></TableCell>
                <TableCell className="font-mono">{money(p.price, p.currency)}</TableCell><TableCell className="capitalize">{p.period}</TableCell>
                <TableCell className="text-xs text-slate-400 max-w-[260px] truncate">{(p.benefits || []).join(" · ")}</TableCell>
                <TableCell><StatusBadge status={p.active ? "active" : "hidden"} /></TableCell>
                <TableCell><Button size="sm" variant="secondary" onClick={() => setEdit(p)} data-testid={`plan-edit-${p.id}`}><Pencil className="h-3.5 w-3.5" />Edit</Button></TableCell>
              </TableRow>
            ))}</TableBody>
          </Table>
        </div>
      )}
      {edit && <PlanDialog plan={edit} onClose={() => setEdit(null)} onSaved={load} />}
    </div>
  );
}

/* ---------------- Featured creators & subscriptions ---------------- */
export function AdminFeatured() {
  const [subs, setSubs] = useState(null);
  const [featured, setFeatured] = useState([]);
  useEffect(() => { api.get("/admin/subscriptions").then((r) => setSubs(r.data)); api.get("/featured/creators", { params: { limit: 50 } }).then((r) => setFeatured(r.data)); }, []);
  return (
    <div data-testid="admin-featured-page">
      <PageHeader title="Featured & plans" subtitle="Who is currently featured and every subscription purchase. Featured status is always labeled sponsored and never implies verification."
        actions={<Button variant="secondary" className="rounded-full" asChild><Link to="/admin/plans" data-testid="admin-featured-plans-link"><Tags className="h-4 w-4" />Manage plans</Link></Button>} />
      <div className="grid lg:grid-cols-3 gap-6 items-start">
        <div className="lg:col-span-2">
          {!subs ? <Loader /> : subs.length === 0 ? <EmptyState icon={Crown} title="No subscriptions yet" text="Purchases appear here once a creator or agency subscribes to a plan." /> : (
            <div className="surface overflow-x-auto">
              <Table data-testid="admin-subscriptions-table">
                <TableHeader><TableRow><TableHead>User</TableHead><TableHead>Plan</TableHead><TableHead>Period</TableHead><TableHead>Active until</TableHead><TableHead>Status</TableHead></TableRow></TableHeader>
                <TableBody>{subs.map((s) => (
                  <TableRow key={s.id} data-testid={`admin-subscription-${s.id}`}>
                    <TableCell><div className="flex items-center gap-2"><UserAvatar user={s.user} size="sm" /><span className="text-sm">{s.user?.name || "—"}</span></div></TableCell>
                    <TableCell>{s.plan_name}</TableCell><TableCell className="capitalize">{s.period}</TableCell>
                    <TableCell className="text-xs text-slate-400">{fmtDate(s.ends_at)}</TableCell><TableCell><StatusBadge status={s.status} /></TableCell>
                  </TableRow>
                ))}</TableBody>
              </Table>
            </div>
          )}
        </div>
        <div className="surface p-6 space-y-3" data-testid="admin-featured-list">
          <p className="font-display font-semibold">Currently featured</p>
          {featured.length === 0 ? <p className="text-sm text-slate-500">No creator is featured right now.</p> : featured.map((u) => (
            <Link key={u.id} to={`/u/${u.id}`} className="flex items-center gap-3 rounded-lg px-2 py-2 hover:bg-white/5" data-testid={`featured-creator-${u.id}`}>
              <UserAvatar user={u} size="sm" /><div className="min-w-0 flex-1"><p className="text-sm font-medium truncate">{u.name}</p><p className="text-xs text-slate-500">{u.featured_plan}</p></div><Tone tone="amber">Sponsored</Tone>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ---------------- Commission rules ---------------- */
const EMPTY_RULE = { name: "", type: "global", pct: 10, fixed: 0, priority: 0, country_code: "", role: "", user_id: "", active: true };

function RuleDialog({ rule, onClose, onSaved }) {
  const [v, setV] = useState(rule.id ? { ...EMPTY_RULE, ...rule, country_code: rule.country_code || "", role: rule.role || "", user_id: rule.user_id || "" } : EMPTY_RULE);
  const set = (k) => (x) => setV({ ...v, [k]: x?.target ? x.target.value : x });
  const body = { ...v, pct: Number(v.pct), fixed: Number(v.fixed), priority: Number(v.priority), country_code: v.country_code || null, role: v.role || null, user_id: v.user_id || null };
  const submit = () => save(() => (rule.id ? api.put(`/admin/commission-rules/${rule.id}`, body) : api.post("/admin/commission-rules", body)), "Rule saved", () => { onClose(); onSaved(); });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg" data-testid="rule-dialog">
        <DialogHeader><DialogTitle>{rule.id ? "Edit rule" : "New commission rule"}</DialogTitle></DialogHeader>
        <Field label="Name"><Input value={v.name} onChange={set("name")} data-testid="rule-name" /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Applies to"><Sel value={v.type} onChange={set("type")} options={["global", "country", "role", "user", "repeat"]} testid="rule-type" /></Field>
          <Field label="Priority (higher wins)"><Input type="number" min="0" max="100" value={v.priority} onChange={set("priority")} data-testid="rule-priority" /></Field>
          <Field label="Commission %"><Input type="number" step="0.5" min="0" max="50" value={v.pct} onChange={set("pct")} data-testid="rule-pct" /></Field>
          <Field label="Fixed fee"><Input type="number" min="0" value={v.fixed} onChange={set("fixed")} data-testid="rule-fixed" /></Field>
          {v.type === "country" && <Field label="Country code"><Input maxLength={2} value={v.country_code} onChange={(e) => setV({ ...v, country_code: e.target.value.toUpperCase() })} data-testid="rule-country" /></Field>}
          {v.type === "role" && <Field label="Role"><Sel value={v.role || "brand"} onChange={set("role")} options={["brand", "creator", "agency"]} testid="rule-role" /></Field>}
          {v.type === "user" && <Field label="User ID" className="col-span-2"><Input value={v.user_id} onChange={set("user_id")} placeholder="user_…" data-testid="rule-user" /></Field>}
        </div>
        <Active v={v} set={set} testid="rule-active" />
        <DialogFooter><Button onClick={submit} disabled={v.name.length < 2} data-testid="rule-save">Save rule</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function AdminCommission() {
  const [rules, setRules] = useState(null);
  const [settings, setSettings] = useState(null);
  const [edit, setEdit] = useState(null);
  const load = useCallback(() => { api.get("/admin/commission-rules").then((r) => setRules(r.data)); api.get("/admin/settings").then((r) => setSettings(r.data.settings)); }, []);
  useEffect(() => { load(); }, [load]);
  const remove = (id) => save(() => api.delete(`/admin/commission-rules/${id}`), "Rule deleted", load);
  return (
    <div data-testid="admin-commission-page">
      <PageHeader title="Commission rules" subtitle="Rules are evaluated by priority when an agreement forms; the winning rate is locked into that agreement forever."
        actions={<Button className="rounded-full btn-glow" onClick={() => setEdit(EMPTY_RULE)} data-testid="rule-new-btn"><Plus className="h-4 w-4" />New rule</Button>} />
      <div className="surface p-5 mb-6 flex items-start gap-3" data-testid="commission-default-note">
        <Percent className="h-5 w-5 text-blue-400 shrink-0" />
        <p className="text-sm text-slate-300">Global default: <b className="font-mono" data-testid="commission-default-pct">{settings ? `${settings.default_commission_pct}%` : "…"}</b> — used when no rule matches. Change it in <Link to="/admin/settings" className="text-blue-300 hover:underline">Platform settings</Link>.</p>
      </div>
      {!rules ? <Loader /> : rules.length === 0 ? <EmptyState icon={Percent} title="No rules yet" text="Add a rule for repeat collaborations, specific countries, roles or users." /> : (
        <div className="surface overflow-x-auto">
          <Table data-testid="admin-rules-table">
            <TableHeader><TableRow><TableHead>Rule</TableHead><TableHead>Applies to</TableHead><TableHead>Commission</TableHead><TableHead>Priority</TableHead><TableHead>Status</TableHead><TableHead /></TableRow></TableHeader>
            <TableBody>{rules.map((r) => (
              <TableRow key={r.id} data-testid={`admin-rule-${r.id}`}>
                <TableCell className="font-medium">{r.name}</TableCell>
                <TableCell><Tone tone="blue">{r.type}</Tone>{r.country_code && <span className="ml-2 text-xs font-mono">{r.country_code}</span>}{r.role && <span className="ml-2 text-xs capitalize">{r.role}</span>}{r.user_id && <span className="ml-2 text-xs font-mono">{r.user_id}</span>}</TableCell>
                <TableCell className="font-mono">{r.pct}%{r.fixed ? ` + ${r.fixed}` : ""}</TableCell><TableCell className="font-mono">{r.priority}</TableCell>
                <TableCell><StatusBadge status={r.active ? "active" : "hidden"} /></TableCell>
                <TableCell><div className="flex gap-1"><Button size="sm" variant="secondary" onClick={() => setEdit(r)} data-testid={`rule-edit-${r.id}`}><Pencil className="h-3.5 w-3.5" /></Button><Button size="sm" variant="ghost" className="text-red-300" onClick={() => remove(r.id)} data-testid={`rule-delete-${r.id}`}><Trash2 className="h-3.5 w-3.5" /></Button></div></TableCell>
              </TableRow>
            ))}</TableBody>
          </Table>
        </div>
      )}
      {edit && <RuleDialog rule={edit} onClose={() => setEdit(null)} onSaved={load} />}
    </div>
  );
}
