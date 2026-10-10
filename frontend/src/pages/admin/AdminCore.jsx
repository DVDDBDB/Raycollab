import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { BadgeCheck, Bot, Briefcase, Building2, Gavel, Handshake, LifeBuoy, Megaphone, ScanSearch, Search, Star, UserRound, Users, Layers, ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api, cityLabel, errMsg, fmtDate } from "@/lib/api";
import { AIButton, Field, Loader, PageHeader, StatCard, StatusBadge, Stars, Tone, UserAvatar } from "@/components/common";

function SignupChart({ data }) {
  return (
    <div className="surface p-6" data-testid="admin-signups-chart">
      <p className="font-display font-semibold mb-4">Sign-ups — last 14 days</p>
      <div className="h-56">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data.map((d) => ({ ...d, day: d.day.slice(5) }))}>
            <defs><linearGradient id="su" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#2563EB" stopOpacity={0.5} /><stop offset="100%" stopColor="#2563EB" stopOpacity={0} /></linearGradient></defs>
            <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
            <XAxis dataKey="day" stroke="#64748b" fontSize={11} />
            <YAxis allowDecimals={false} stroke="#64748b" fontSize={11} width={28} />
            <Tooltip contentStyle={{ background: "#0F172A", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 12 }} />
            <Area type="monotone" dataKey="count" stroke="#3B82F6" fill="url(#su)" strokeWidth={2} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

export function AdminDashboard() {
  const [s, setS] = useState(null);
  useEffect(() => { api.get("/admin/stats").then((r) => setS(r.data)); }, []);
  if (!s) return <Loader />;
  const u = s.users;
  const total = Object.values(u).reduce((a, b) => a + b, 0);
  const queues = [
    ["Verification requests", s.verification_pending, BadgeCheck, "/admin/verification"], ["Campaigns to moderate", s.campaigns_pending, Megaphone, "/admin/campaigns"],
    ["Open disputes", s.disputes_open, Gavel, "/admin/disputes"], ["Open flags", s.flags_open, ScanSearch, "/admin/investigations"],
    ["Appeals", s.appeals_open, ShieldAlert, "/admin/investigations"], ["Reviews to moderate", s.reviews_pending, Star, "/admin/reviews"],
    ["Support tickets", s.tickets_open, LifeBuoy, "/admin/support"],
  ];
  return (
    <div data-testid="admin-dashboard-page">
      <PageHeader eyebrow="Super admin" title="Platform overview" subtitle="Marketplace health, moderation queues and AI usage." />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <StatCard label="Total users" value={total} icon={Users} testid="admin-stat-users" accent />
        <StatCard label="Creators" value={u.creator || 0} icon={UserRound} testid="admin-stat-creators" />
        <StatCard label="Brands" value={u.brand || 0} icon={Building2} testid="admin-stat-brands" />
        <StatCard label="Agencies" value={u.agency || 0} icon={Layers} testid="admin-stat-agencies" />
        <StatCard label="Active campaigns" value={s.campaigns_active} icon={Megaphone} testid="admin-stat-campaigns" />
        <StatCard label="Open negotiations" value={s.negotiations_open} icon={Handshake} testid="admin-stat-negotiations" />
        <StatCard label="Collaborations" value={`${s.collaborations.active || 0} / ${s.collaborations.completed || 0}`} hint="active / completed" icon={Briefcase} testid="admin-stat-collabs" />
        <StatCard label="AI usage (30d)" value={s.ai_30d.calls} hint={`≈ $${(s.ai_30d.cost || 0).toFixed(2)} estimated`} icon={Bot} testid="admin-stat-ai" />
      </div>
      <div className="grid lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2"><SignupChart data={s.signups} /></div>
        <div className="surface p-6 space-y-1" data-testid="admin-queues">
          <p className="font-display font-semibold mb-2">Moderation queues</p>
          {queues.map(([l, n, Icon, to]) => (
            <Link key={l} to={to} className="flex items-center justify-between rounded-lg px-2 py-2 text-sm hover:bg-white/5" data-testid={`admin-queue-${l.toLowerCase().replace(/ /g, "-")}`}>
              <span className="flex items-center gap-2 text-slate-300"><Icon className="h-4 w-4 text-blue-400" />{l}</span>
              <span className={`font-mono ${n ? "text-amber-300" : "text-slate-500"}`}>{n}</span>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}

function UserActions({ d, onChanged }) {
  const [reason, setReason] = useState("");
  const [risk, setRisk] = useState(null);
  const [busy, setBusy] = useState(false);
  const u = d.user;
  const run = async (fn, ok) => { try { await fn(); toast.success(ok); onChanged(); } catch (e) { toast.error(errMsg(e)); } };
  const scan = async () => { setBusy(true); try { const { data } = await api.post(`/admin/risk-scan/${u.id}`); setRisk(data); } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); } };
  return (
    <div className="space-y-3">
      <Field label="Reason (logged in audit trail)"><Input value={reason} onChange={(e) => setReason(e.target.value)} data-testid="admin-user-reason" /></Field>
      <div className="flex flex-wrap gap-2">
        {u.status === "suspended"
          ? <Button size="sm" onClick={() => run(() => api.post(`/admin/users/${u.id}/status`, { status: "active", reason }), "Account reactivated")} data-testid="admin-user-activate">Reactivate</Button>
          : <Button size="sm" variant="destructive" onClick={() => run(() => api.post(`/admin/users/${u.id}/status`, { status: "suspended", reason }), "Account suspended")} data-testid="admin-user-suspend">Suspend</Button>}
        <Button size="sm" variant="secondary" disabled={reason.trim().length < 3} onClick={() => run(() => api.post(`/admin/users/${u.id}/verified`, { verified: !u.verified, reason }), "Verification updated")} data-testid="admin-user-verify-toggle">
          {u.verified ? "Remove verified badge" : "Grant verified badge"}
        </Button>
        <AIButton size="sm" loading={busy} onClick={scan} data-testid="admin-user-risk-scan">AI risk scan</AIButton>
      </div>
      {risk && (
        <div className="rounded-xl border border-cyan-500/20 bg-cyan-500/5 p-4 space-y-1 text-sm" data-testid="admin-risk-result">
          <StatusBadge status={risk.risk_level} /><ul className="text-xs text-slate-300 space-y-0.5 mt-2">{(risk.signals || []).map((x) => <li key={x}>• {x}</li>)}</ul>
          <p className="text-xs text-slate-400">{risk.recommendation}</p>
        </div>
      )}
    </div>
  );
}

function UserSheet({ uid, onClose, onChanged }) {
  const [d, setD] = useState(null);
  const load = useCallback(() => uid && api.get(`/admin/users/${uid}`).then((r) => setD(r.data)), [uid]);
  useEffect(() => { setD(null); load(); }, [load]);
  const u = d?.user;
  return (
    <Sheet open={!!uid} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full sm:max-w-lg overflow-y-auto" data-testid="admin-user-sheet">
        <SheetHeader><SheetTitle>User details</SheetTitle></SheetHeader>
        {!d ? <Loader /> : (
          <div className="space-y-5 mt-4">
            <div className="flex items-center gap-3"><UserAvatar user={u} size="lg" /><div><p className="font-display text-lg font-semibold">{u.name}</p><p className="text-sm text-slate-400">{u.email}</p>
              <div className="flex flex-wrap gap-1.5 mt-1"><Tone tone="blue">{u.role || "no role"}</Tone><StatusBadge status={u.status} />{u.verified && <Tone tone="cyan">verified</Tone>}{u.is_demo && <Tone tone="amber">demo</Tone>}</div></div></div>
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div><p className="text-xs text-slate-500">Location</p><p>{cityLabel(u.location) || "—"}</p></div>
              <div><p className="text-xs text-slate-500">Joined</p><p>{fmtDate(u.created_at)}</p></div>
              <div><p className="text-xs text-slate-500">Rating</p><Stars value={d.stats.rating_avg} count={d.stats.review_count} /></div>
              <div><p className="text-xs text-slate-500">Campaigns / projects</p><p className="font-mono">{d.campaigns} / {d.stats.successful_projects}</p></div>
              <div><p className="text-xs text-slate-500">Warnings</p><p className="font-mono">{u.warnings || 0}</p></div>
              <div><p className="text-xs text-slate-500">Flags</p><p className="font-mono">{d.flags.length}</p></div>
            </div>
            {u.deletion_requested_at && <Tone tone="red">Deletion requested {fmtDate(u.deletion_requested_at)}</Tone>}
            {u.role !== "admin" && <UserActions d={d} onChanged={() => { load(); onChanged(); }} />}
            <Button variant="ghost" size="sm" asChild><Link to={`/u/${u.id}`} target="_blank" data-testid="admin-user-public-link">Open public profile</Link></Button>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}

export function AdminUsers({ role }) {
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("all");
  const [skip, setSkip] = useState(0);
  const [data, setData] = useState(null);
  const [sel, setSel] = useState(null);
  const load = useCallback(() => api.get("/admin/users", { params: { role, q: q || undefined, status: status === "all" ? undefined : status, skip } }).then((r) => setData(r.data)), [role, q, status, skip]);
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [load]);
  const title = role ? `${role[0].toUpperCase()}${role.slice(1)}s` : "Users";
  return (
    <div data-testid={`admin-users-page-${role || "all"}`}>
      <PageHeader title={title} subtitle="Search accounts, review details, suspend or verify." />
      <div className="flex flex-col sm:flex-row gap-3 mb-4">
        <div className="relative flex-1 max-w-md"><Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
          <Input className="pl-9" value={q} onChange={(e) => { setQ(e.target.value); setSkip(0); }} placeholder="Name, email or city" data-testid="admin-users-search" /></div>
        <Select value={status} onValueChange={(v) => { setStatus(v); setSkip(0); }}><SelectTrigger className="w-40" data-testid="admin-users-status-filter"><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="all">All statuses</SelectItem><SelectItem value="active">Active</SelectItem><SelectItem value="suspended">Suspended</SelectItem></SelectContent></Select>
      </div>
      {!data ? <Loader /> : (
        <div className="surface overflow-x-auto">
          <Table data-testid="admin-users-table">
            <TableHeader><TableRow><TableHead>User</TableHead><TableHead>Role</TableHead><TableHead>Location</TableHead><TableHead>Status</TableHead><TableHead>Verified</TableHead><TableHead>Joined</TableHead></TableRow></TableHeader>
            <TableBody>{data.items.map((u) => (
              <TableRow key={u.id} className="cursor-pointer" onClick={() => setSel(u.id)} data-testid={`admin-user-row-${u.id}`}>
                <TableCell><div className="flex items-center gap-3"><UserAvatar user={u} size="sm" /><div className="min-w-0"><p className="font-medium truncate">{u.name}{u.is_demo && <span className="ml-2 text-[10px] text-amber-300">DEMO</span>}</p><p className="text-xs text-slate-500 truncate">{u.email}</p></div></div></TableCell>
                <TableCell className="capitalize">{u.role || "—"}</TableCell><TableCell className="text-sm text-slate-400">{u.location?.city || "—"}</TableCell>
                <TableCell><StatusBadge status={u.status} /></TableCell><TableCell>{u.verified ? <Tone tone="cyan">Yes</Tone> : <span className="text-slate-500 text-xs">No</span>}</TableCell>
                <TableCell className="text-xs text-slate-400">{fmtDate(u.created_at)}</TableCell>
              </TableRow>
            ))}</TableBody>
          </Table>
          <div className="flex items-center justify-between p-4 text-sm text-slate-400">
            <span data-testid="admin-users-total">{data.total} accounts</span>
            <div className="flex gap-2"><Button size="sm" variant="ghost" disabled={skip === 0} onClick={() => setSkip(Math.max(0, skip - 50))} data-testid="admin-users-prev">Previous</Button>
              <Button size="sm" variant="ghost" disabled={skip + 50 >= data.total} onClick={() => setSkip(skip + 50)} data-testid="admin-users-next">Next</Button></div>
          </div>
        </div>
      )}
      <UserSheet uid={sel} onClose={() => setSel(null)} onChanged={load} />
    </div>
  );
}
