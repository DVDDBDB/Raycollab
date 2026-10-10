import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { BadgeCheck, Gavel, Megaphone, ScanSearch, Star } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { api, errMsg, range, timeAgo } from "@/lib/api";
import { EmptyState, Field, Loader, PageHeader, StatusBadge, Tone, UserAvatar } from "@/components/common";
import { StarRow } from "@/pages/app/Reviews";

const act = async (fn, ok, reload) => { try { await fn(); toast.success(ok); reload(); } catch (e) { toast.error(errMsg(e)); } };

function StatusTabs({ value, onChange, options, testid }) {
  return (
    <Tabs value={value} onValueChange={onChange} className="mb-6">
      <TabsList className="flex-wrap h-auto">{options.map((o) => <TabsTrigger key={o} value={o} className="capitalize" data-testid={`${testid}-${o}`}>{o.replace(/_/g, " ")}</TabsTrigger>)}</TabsList>
    </Tabs>
  );
}

function useList(path, params) {
  const [items, setItems] = useState(null);
  const key = JSON.stringify(params);
  const load = useCallback(() => { setItems(null); api.get(path, { params: JSON.parse(key) }).then((r) => setItems(r.data)); }, [path, key]);
  useEffect(() => { load(); }, [load]);
  return [items, load];
}

function Person({ u, label }) {
  return <span className="inline-flex items-center gap-2 text-sm"><UserAvatar user={u} size="sm" /><span><Link to={`/u/${u?.id}`} className="hover:text-blue-300">{u?.name || "Unknown"}</Link>{label && <span className="text-xs text-slate-500 ml-1">{label}</span>}</span></span>;
}

function VerificationRow({ v, reload }) {
  const [notes, setNotes] = useState("");
  const decide = (decision) => act(() => api.post(`/admin/verification/${v.id}/decide`, { decision, notes }), `Request ${decision}`, reload);
  return (
    <div className="surface p-5 space-y-3" data-testid={`admin-verification-${v.id}`}>
      <div className="flex flex-wrap items-center gap-3"><Person u={v.user} label={v.role} /><Tone tone="blue" className="capitalize">{v.type}</Tone><StatusBadge status={v.status} /><span className="text-xs text-slate-500">{timeAgo(v.created_at)}</span></div>
      <dl className="grid sm:grid-cols-2 gap-x-6 gap-y-1 text-sm">{Object.entries(v.details).map(([k, val]) => (
        <div key={k} className="flex gap-2 min-w-0"><dt className="text-slate-500 capitalize shrink-0">{k.replace(/_/g, " ")}:</dt><dd className="break-all">{val}</dd></div>))}</dl>
      {v.status === "pending" ? (
        <div className="flex flex-col sm:flex-row gap-2">
          <Input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Notes shown to the user (optional)" data-testid={`admin-verification-notes-${v.id}`} />
          <Button className="rounded-full" onClick={() => decide("approved")} data-testid={`admin-verification-approve-${v.id}`}>Approve</Button>
          <Button variant="destructive" className="rounded-full" onClick={() => decide("rejected")} data-testid={`admin-verification-reject-${v.id}`}>Reject</Button>
        </div>
      ) : v.notes && <p className="text-xs text-slate-400">Notes: {v.notes}</p>}
    </div>
  );
}

export function AdminVerification() {
  const [status, setStatus] = useState("pending");
  const [items, reload] = useList("/admin/verification", { status });
  return (
    <div data-testid="admin-verification-page">
      <PageHeader title="Verification queue" subtitle="Review identity, business and social checks. Verified badges are granted when all required checks pass." />
      <StatusTabs value={status} onChange={setStatus} options={["pending", "approved", "rejected"]} testid="admin-verification-tab" />
      {!items ? <Loader /> : items.length === 0 ? <EmptyState icon={BadgeCheck} title="Queue is empty" /> : <div className="space-y-3">{items.map((v) => <VerificationRow key={v.id} v={v} reload={reload} />)}</div>}
    </div>
  );
}

function CampaignRow({ c, reload }) {
  const [notes, setNotes] = useState("");
  const moderate = (action) => act(() => api.post(`/admin/campaigns/${c.id}/moderate`, { action, notes }), "Campaign updated", reload);
  return (
    <div className="surface p-5 space-y-3" data-testid={`admin-campaign-${c.id}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0"><Link to={`/c/${c.id}`} className="font-display font-semibold hover:text-blue-300">{c.title}</Link>
          <p className="text-xs text-slate-500 mt-0.5">{c.type === "creator_proposal" ? "Creator proposal" : "Brand campaign"} · {range(c.budget_min, c.budget_max, c.currency)} · {timeAgo(c.created_at)}</p></div>
        <div className="flex items-center gap-2">{c.is_demo && <Tone tone="amber">demo</Tone>}<StatusBadge status={c.status} /></div>
      </div>
      <Person u={c.owner} label={c.owner_role} />
      <p className="text-sm text-slate-400 line-clamp-2">{c.description}</p>
      <div className="flex flex-col sm:flex-row gap-2">
        <Input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Moderation notes" data-testid={`admin-campaign-notes-${c.id}`} />
        {c.status !== "active" && <Button className="rounded-full" onClick={() => moderate("approve")} data-testid={`admin-campaign-approve-${c.id}`}>Approve</Button>}
        {c.status === "active" && <Button variant="secondary" className="rounded-full" onClick={() => moderate("pause")} data-testid={`admin-campaign-pause-${c.id}`}>Pause</Button>}
        {c.status !== "rejected" && <Button variant="destructive" className="rounded-full" onClick={() => moderate("reject")} data-testid={`admin-campaign-reject-${c.id}`}>Reject</Button>}
      </div>
    </div>
  );
}

export function AdminCampaigns() {
  const [status, setStatus] = useState("all");
  const [items, reload] = useList("/admin/campaigns", status === "all" ? {} : { status });
  return (
    <div data-testid="admin-campaigns-page">
      <PageHeader title="Campaign oversight" subtitle="Approve, pause or reject brand campaigns and creator proposals." />
      <StatusTabs value={status} onChange={setStatus} options={["all", "pending_review", "active", "paused", "draft", "rejected", "closed"]} testid="admin-campaigns-tab" />
      {!items ? <Loader /> : items.length === 0 ? <EmptyState icon={Megaphone} title="No campaigns" /> : <div className="space-y-3">{items.map((c) => <CampaignRow key={c.id} c={c} reload={reload} />)}</div>}
    </div>
  );
}

export function AdminReviews() {
  const [status, setStatus] = useState("pending_moderation");
  const [items, reload] = useList("/admin/reviews", { status });
  const moderate = (id, action) => act(() => api.post(`/admin/reviews/${id}/moderate`, { action }), action === "publish" ? "Review published" : "Review hidden", reload);
  return (
    <div data-testid="admin-reviews-page">
      <PageHeader title="Reviews moderation" subtitle="Reviews flagged by AI risk detection wait here before publishing." />
      <StatusTabs value={status} onChange={setStatus} options={["pending_moderation", "published", "hidden"]} testid="admin-reviews-tab" />
      {!items ? <Loader /> : items.length === 0 ? <EmptyState icon={Star} title="Nothing to moderate" /> : (
        <div className="space-y-3">{items.map((r) => (
          <div key={r.id} className="surface p-5 space-y-2" data-testid={`admin-review-${r.id}`}>
            <div className="flex flex-wrap items-center gap-3"><Person u={r.reviewer} /><span className="text-slate-500">→</span><Person u={r.reviewee} /><StarRow n={r.rating} /><StatusBadge status={r.status} /></div>
            <p className="text-xs text-slate-500">{r.campaign_title} · {timeAgo(r.created_at)}</p>
            {r.text && <p className="text-sm text-slate-300">{r.text}</p>}
            {r.ai_risk && <p className="text-xs text-amber-300">AI risk {r.ai_risk.risk_score}/100 — {r.ai_risk.summary}</p>}
            <div className="flex gap-2">
              {r.status !== "published" && <Button size="sm" className="rounded-full" onClick={() => moderate(r.id, "publish")} data-testid={`admin-review-publish-${r.id}`}>Publish</Button>}
              {r.status !== "hidden" && <Button size="sm" variant="secondary" className="rounded-full" onClick={() => moderate(r.id, "hide")} data-testid={`admin-review-hide-${r.id}`}>Hide</Button>}
            </div>
          </div>
        ))}</div>
      )}
    </div>
  );
}

function ResolveDialog({ d, onClose, reload }) {
  const [f, setF] = useState({ status: "resolved", resolution: "", collaboration_action: "none" });
  const submit = () => act(() => api.post(`/admin/disputes/${d.id}/resolve`, f), "Dispute updated", () => { onClose(); reload(); });
  const sel = (k, opts, testid) => (
    <Select value={f[k]} onValueChange={(v) => setF({ ...f, [k]: v })}><SelectTrigger data-testid={testid}><SelectValue /></SelectTrigger>
      <SelectContent>{opts.map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent></Select>
  );
  return (
    <Dialog open={!!d} onOpenChange={(o) => !o && onClose()}>
      <DialogContent data-testid="admin-dispute-dialog">
        <DialogHeader><DialogTitle>Update dispute</DialogTitle></DialogHeader>
        <Field label="Status">{sel("status", [["under_review", "Under review"], ["resolved", "Resolved"], ["rejected", "Rejected"]], "admin-dispute-status")}</Field>
        <Field label="Collaboration action">{sel("collaboration_action", [["none", "No change"], ["resume", "Resume (set active)"], ["complete", "Mark completed"], ["cancel", "Cancel collaboration"]], "admin-dispute-collab-action")}</Field>
        <Field label="Resolution notes (shared with both parties)"><Textarea rows={4} value={f.resolution} onChange={(e) => setF({ ...f, resolution: e.target.value })} data-testid="admin-dispute-resolution" /></Field>
        <DialogFooter><Button onClick={submit} data-testid="admin-dispute-submit">Save</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function AdminDisputes() {
  const [items, reload] = useList("/admin/disputes", {});
  const [sel, setSel] = useState(null);
  return (
    <div data-testid="admin-disputes-page">
      <PageHeader title="Disputes" subtitle="Review issues between brands and creators and decide the outcome." />
      {!items ? <Loader /> : items.length === 0 ? <EmptyState icon={Gavel} title="No disputes" /> : (
        <div className="space-y-3">{items.map((d) => (
          <div key={d.id} className="surface p-5 space-y-2" data-testid={`admin-dispute-${d.id}`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="font-display font-semibold">{d.collaboration_title}</p>
              <div className="flex items-center gap-2"><Tone tone="amber" className="capitalize">{d.reason.replace("_", " ")}</Tone><StatusBadge status={d.status} /></div>
            </div>
            <div className="flex flex-wrap gap-4"><Person u={d.brand} label="brand" /><Person u={d.creator} label="creator" /></div>
            <p className="text-sm text-slate-300 whitespace-pre-line">{d.description}</p>
            <p className="text-xs text-slate-500">Opened by the {d.opened_by_side} · {timeAgo(d.created_at)}</p>
            {d.resolution && <p className="text-xs text-emerald-300">Resolution: {d.resolution}</p>}
            <Button size="sm" variant="secondary" className="rounded-full" onClick={() => setSel(d)} data-testid={`admin-dispute-resolve-${d.id}`}>Update</Button>
          </div>
        ))}</div>
      )}
      {sel && <ResolveDialog d={sel} onClose={() => setSel(null)} reload={reload} />}
    </div>
  );
}

function Flags() {
  const [status, setStatus] = useState("open");
  const [items, reload] = useList("/admin/flags", { status });
  const decide = (id, action) => act(() => api.post(`/admin/flags/${id}/decide`, { action }), "Flag updated", reload);
  return <>
    <StatusTabs value={status} onChange={setStatus} options={["open", "confirmed", "dismissed", "released", "resolved", "overturned"]} testid="admin-flags-tab" />
    {!items ? <Loader /> : items.length === 0 ? <EmptyState icon={ScanSearch} title="No flags" /> : <div className="space-y-3">{items.map((f) => (
      <div key={f.id} className="surface p-5 space-y-2" data-testid={`admin-flag-${f.id}`}>
        <div className="flex flex-wrap items-center gap-3"><Person u={f.user} /><Tone tone="blue" className="capitalize">{f.type.replace(/_/g, " ")}</Tone><StatusBadge status={f.severity} /><StatusBadge status={f.status} /><span className="text-xs text-slate-500">{f.source} · {timeAgo(f.created_at)}</span></div>
        {f.detected?.length > 0 && <p className="text-xs text-amber-300">Detected: {f.detected.join(", ")}</p>}
        {f.excerpt && <p className="text-sm text-slate-300 bg-white/[0.03] rounded-lg p-3 break-words">{f.excerpt}</p>}
        {f.status === "open" && <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" className="rounded-full" onClick={() => decide(f.id, "dismiss")} data-testid={`admin-flag-dismiss-${f.id}`}>Dismiss</Button>
          <Button size="sm" variant="destructive" className="rounded-full" onClick={() => decide(f.id, "confirm")} data-testid={`admin-flag-confirm-${f.id}`}>Confirm & warn</Button>
          {f.source === "message" && <Button size="sm" variant="ghost" onClick={() => decide(f.id, "release")} data-testid={`admin-flag-release-${f.id}`}>Release message</Button>}
        </div>}
      </div>))}</div>}
  </>;
}

function Reports() {
  const [status, setStatus] = useState("open");
  const [items, reload] = useList("/admin/reports", { status });
  const decide = (id, action) => act(() => api.post(`/admin/reports/${id}/decide`, { action }), "Report updated", reload);
  return <>
    <StatusTabs value={status} onChange={setStatus} options={["open", "actioned", "dismissed"]} testid="admin-reports-tab" />
    {!items ? <Loader /> : items.length === 0 ? <EmptyState icon={ScanSearch} title="No reports" /> : <div className="space-y-3">{items.map((r) => (
      <div key={r.id} className="surface p-5 space-y-2" data-testid={`admin-report-${r.id}`}>
        <div className="flex flex-wrap items-center gap-3"><Person u={r.reporter} label="reported" /><Tone tone="amber" className="capitalize">{r.reason.replace("_", " ")}</Tone><span className="text-xs text-slate-500 font-mono">{r.target_type}:{r.target_id}</span><StatusBadge status={r.status} /></div>
        {r.details && <p className="text-sm text-slate-300">{r.details}</p>}
        {r.status === "open" && <div className="flex gap-2">
          <Button size="sm" className="rounded-full" onClick={() => decide(r.id, "actioned")} data-testid={`admin-report-action-${r.id}`}>Mark actioned</Button>
          <Button size="sm" variant="secondary" className="rounded-full" onClick={() => decide(r.id, "dismissed")} data-testid={`admin-report-dismiss-${r.id}`}>Dismiss</Button>
        </div>}
      </div>))}</div>}
  </>;
}

function Appeals() {
  const [status, setStatus] = useState("open");
  const [items, reload] = useList("/admin/appeals", { status });
  const decide = (id, action) => act(() => api.post(`/admin/appeals/${id}/decide`, { action }), "Appeal updated", reload);
  return <>
    <StatusTabs value={status} onChange={setStatus} options={["open", "upheld", "rejected"]} testid="admin-appeals-tab" />
    {!items ? <Loader /> : items.length === 0 ? <EmptyState icon={ScanSearch} title="No appeals" /> : <div className="space-y-3">{items.map((a) => (
      <div key={a.id} className="surface p-5 space-y-2" data-testid={`admin-appeal-${a.id}`}>
        <div className="flex flex-wrap items-center gap-3"><Person u={a.user} /><StatusBadge status={a.status} /><span className="text-xs text-slate-500">{timeAgo(a.created_at)}</span></div>
        <p className="text-sm text-slate-300">{a.reason}</p>
        {a.flag && <p className="text-xs text-slate-400">Flag: {a.flag.type?.replace(/_/g, " ")} — {(a.flag.detected || []).join(", ")}{a.flag.excerpt ? ` · "${a.flag.excerpt}"` : ""}</p>}
        {a.status === "open" && <div className="flex gap-2">
          <Button size="sm" className="rounded-full" onClick={() => decide(a.id, "upheld")} data-testid={`admin-appeal-uphold-${a.id}`}>Uphold appeal</Button>
          <Button size="sm" variant="secondary" className="rounded-full" onClick={() => decide(a.id, "rejected")} data-testid={`admin-appeal-reject-${a.id}`}>Reject</Button>
        </div>}
      </div>))}</div>}
  </>;
}

export function AdminInvestigations() {
  const [tab, setTab] = useState("flags");
  return (
    <div data-testid="admin-investigations-page">
      <PageHeader title="Investigations" subtitle="Anti-circumvention flags, AI risk signals, user reports and appeals." />
      <Tabs value={tab} onValueChange={setTab} className="mb-4">
        <TabsList><TabsTrigger value="flags" data-testid="admin-inv-flags">Flags</TabsTrigger><TabsTrigger value="reports" data-testid="admin-inv-reports">Reports</TabsTrigger><TabsTrigger value="appeals" data-testid="admin-inv-appeals">Appeals</TabsTrigger></TabsList>
      </Tabs>
      {tab === "flags" ? <Flags /> : tab === "reports" ? <Reports /> : <Appeals />}
    </div>
  );
}
