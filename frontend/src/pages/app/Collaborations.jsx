import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Briefcase, CheckSquare, ExternalLink, Gavel, MessagesSquare, Star, Upload, Check, RotateCcw, CreditCard } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { api, errMsg, fmtDate, money, timeAgo } from "@/lib/api";
import { AIButton, EmptyState, Field, Loader, PageHeader, StatusBadge, Tone, UserAvatar } from "@/components/common";
import { PayButton } from "@/components/PayButton";

export function CollaborationsList() {
  const [items, setItems] = useState(null);
  useEffect(() => { api.get("/collaborations").then((r) => setItems(r.data)); }, []);
  return (
    <div data-testid="collaborations-page">
      <PageHeader title="Collaborations" subtitle="Agreed projects: milestones, content delivery and approvals." />
      {!items ? <Loader /> : items.length === 0 ? <EmptyState icon={Briefcase} title="No collaborations yet" text="Collaborations start when an offer is accepted." /> : (
        <div className="space-y-3">
          {items.map((c) => {
            const done = c.milestones.filter((m) => m.status === "approved").length;
            return (
              <Link key={c.id} to={`/app/collaborations/${c.id}`} className="surface surface-hover p-5 flex flex-col md:flex-row md:items-center gap-4" data-testid={`collab-row-${c.id}`}>
                <div className="flex -space-x-2"><UserAvatar user={c.brand} /><UserAvatar user={c.creator} /></div>
                <div className="flex-1 min-w-0"><p className="font-display font-semibold truncate">{c.title}</p><p className="text-sm text-slate-400">{c.brand?.name} ↔ {c.creator?.name}</p></div>
                <p className="text-sm font-mono">{money(c.amount, c.currency)}</p>
                <p className="text-xs text-slate-400 font-mono">{done}/{c.milestones.length} milestones</p>
                <StatusBadge status={c.status} />
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}

function SubmitForm({ col, ms, onDone }) {
  const [f, setF] = useState({ content_url: "", caption: "", notes: "" });
  const submit = async () => {
    try { await api.post(`/collaborations/${col.id}/milestones/${ms.id}/submit`, f); toast.success("Submitted for approval"); onDone(); } catch (e) { toast.error(errMsg(e)); }
  };
  return (
    <div className="mt-4 space-y-3 rounded-xl border border-white/5 p-4" data-testid={`submit-form-${ms.id}`}>
      <Field label="Content link"><Input value={f.content_url} onChange={(e) => setF({ ...f, content_url: e.target.value })} placeholder="https://instagram.com/reel/… or a private draft link" data-testid={`submit-url-${ms.id}`} /></Field>
      <Field label="Caption / script"><Textarea rows={3} value={f.caption} onChange={(e) => setF({ ...f, caption: e.target.value })} data-testid={`submit-caption-${ms.id}`} /></Field>
      <Field label="Notes for the brand"><Input value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} data-testid={`submit-notes-${ms.id}`} /></Field>
      <Button size="sm" className="rounded-full btn-glow" onClick={submit} disabled={!f.content_url} data-testid={`submit-content-btn-${ms.id}`}><Upload className="h-4 w-4" />Submit content</Button>
    </div>
  );
}

function AICheck({ check }) {
  if (!check) return null;
  const tone = check.overall === "pass" ? "emerald" : check.overall === "fail" ? "red" : "amber";
  return (
    <div className="mt-3 rounded-xl border border-cyan-500/20 bg-cyan-500/5 p-4 space-y-2" data-testid="ai-content-check-result">
      <div className="flex items-center gap-2"><Tone tone={tone}>AI check: {check.overall?.replace("_", " ")}</Tone>{check.disclosure_ok === false && <Tone tone="red">Disclosure missing</Tone>}</div>
      <p className="text-sm text-slate-300">{check.summary}</p>
      <ul className="text-xs space-y-1">{(check.checks || []).map((c, i) => <li key={i} className="flex gap-2"><span className={c.status === "met" ? "text-emerald-300" : c.status === "missing" ? "text-red-300" : "text-amber-300"}>●</span><span><b className="text-slate-200">{c.requirement}</b> — {c.note}</span></li>)}</ul>
      <p className="text-[10px] text-slate-500">{check.scope_note}</p>
    </div>
  );
}

function Submission({ col, s, side, reload }) {
  const [busy, setBusy] = useState(false);
  const [fb, setFb] = useState("");
  const check = async () => {
    setBusy(true);
    try { await api.post(`/ai/content-check/${col.id}/${s.id}`); reload(); } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  };
  const review = async (action) => {
    try { await api.post(`/collaborations/${col.id}/submissions/${s.id}/review`, { action, feedback: fb }); toast.success(action === "approve" ? "Approved" : "Revision requested"); reload(); } catch (e) { toast.error(errMsg(e)); }
  };
  return (
    <div className="rounded-xl border border-white/5 p-4" data-testid={`submission-${s.id}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <a href={s.content_url} target="_blank" rel="noreferrer" className="text-sm text-blue-300 hover:underline inline-flex items-center gap-1 break-all">{s.content_url}<ExternalLink className="h-3 w-3 shrink-0" /></a>
        <StatusBadge status={s.status} />
      </div>
      {s.caption && <p className="text-sm text-slate-300 mt-2 whitespace-pre-line">{s.caption}</p>}
      {s.notes && <p className="text-xs text-slate-500 mt-1">Notes: {s.notes}</p>}
      {s.feedback && <p className="text-xs text-amber-300 mt-1">Feedback: {s.feedback}</p>}
      <p className="text-[10px] text-slate-500 mt-1">{timeAgo(s.created_at)}</p>
      <AICheck check={s.ai_check} />
      {s.status === "pending_review" && (
        <div className="mt-3 space-y-2">
          <AIButton loading={busy} onClick={check} size="sm" data-testid={`ai-content-check-btn-${s.id}`}>Run AI content check</AIButton>
          {side === "brand" && <>
            <Textarea rows={2} value={fb} onChange={(e) => setFb(e.target.value)} placeholder="Feedback (required for revisions)" data-testid={`review-feedback-${s.id}`} />
            <div className="flex gap-2">
              <Button size="sm" className="rounded-full" onClick={() => review("approve")} data-testid={`approve-submission-${s.id}`}><Check className="h-4 w-4" />Approve</Button>
              <Button size="sm" variant="secondary" className="rounded-full" onClick={() => review("revision")} data-testid={`revision-submission-${s.id}`}><RotateCcw className="h-4 w-4" />Request revision</Button>
            </div>
          </>}
        </div>
      )}
    </div>
  );
}

function ReviewBox({ col, onDone }) {
  const [rating, setRating] = useState(5);
  const [text, setText] = useState("");
  const submit = async () => { try { const { data } = await api.post(`/collaborations/${col.id}/review`, { rating, text }); toast.success("Review submitted"); onDone(data); } catch (e) { toast.error(errMsg(e)); } };
  if (col.my_review) return <div className="surface p-6" data-testid="my-review"><p className="font-display font-semibold">Your review</p><p className="mt-2 text-sm">{"★".repeat(col.my_review.rating)} · <StatusBadge status={col.my_review.status} /></p><p className="text-sm text-slate-400 mt-1">{col.my_review.text}</p></div>;
  return (
    <div className="surface p-6 space-y-3" data-testid="review-form">
      <p className="font-display font-semibold flex items-center gap-2"><Star className="h-4 w-4 text-amber-400" />Leave a review</p>
      <div className="flex gap-1">{[1, 2, 3, 4, 5].map((n) => <button key={n} onClick={() => setRating(n)} data-testid={`review-star-${n}`}><Star className={`h-6 w-6 ${n <= rating ? "fill-amber-400 text-amber-400" : "text-slate-600"}`} /></button>)}</div>
      <Textarea rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder="How was working together?" data-testid="review-text-input" />
      <Button className="rounded-full" onClick={submit} data-testid="review-submit-btn">Submit review</Button>
    </div>
  );
}

function DisputeDialog({ col, open, onOpenChange, reload }) {
  const [reason, setReason] = useState("quality");
  const [description, setDescription] = useState("");
  const submit = async () => { try { await api.post("/disputes", { collaboration_id: col.id, reason, description }); toast.success("Dispute opened — an administrator will review"); onOpenChange(false); reload(); } catch (e) { toast.error(errMsg(e)); } };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent data-testid="dispute-dialog"><DialogHeader><DialogTitle>Open a dispute</DialogTitle></DialogHeader>
        <Field label="Reason"><Select value={reason} onValueChange={setReason}><SelectTrigger data-testid="dispute-reason-select"><SelectValue /></SelectTrigger>
          <SelectContent>{["quality", "deadline", "non_delivery", "scope", "payment", "conduct", "other"].map((r) => <SelectItem key={r} value={r} className="capitalize">{r.replace("_", " ")}</SelectItem>)}</SelectContent></Select></Field>
        <Field label="Describe the issue"><Textarea rows={4} value={description} onChange={(e) => setDescription(e.target.value)} data-testid="dispute-description-input" /></Field>
        <DialogFooter><Button onClick={submit} disabled={description.length < 10} data-testid="dispute-submit-btn"><Gavel className="h-4 w-4" />Open dispute</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function PaymentCard({ col, side, reload }) {
  const pay = col.payment;
  const a = col.agreement || {};
  const share = col.amount * (1 - (a.commission_pct || 0) / 100);
  return (
    <div className="surface p-6 space-y-3" data-testid="payment-status-card">
      <div className="flex items-center justify-between gap-2"><p className="font-display font-semibold flex items-center gap-2"><CreditCard className="h-4 w-4 text-slate-400" />Payment</p><StatusBadge status={col.payment_status} testid="collab-payment-status" /></div>
      <div className="text-sm space-y-1">
        <div className="flex justify-between"><span className="text-slate-400">Total</span><span className="font-mono">{money(col.amount, col.currency)}</span></div>
        <div className="flex justify-between"><span className="text-slate-400">Creator receives</span><span className="font-mono">{money(share, col.currency)}</span></div>
      </div>
      {pay ? <p className="text-xs text-slate-400" data-testid="collab-payment-secured">Secured via Razorpay on {fmtDate(pay.confirmed_at)} · ref <span className="font-mono">{pay.provider_payment_id}</span></p>
        : side === "brand" && col.status === "active" ? <>
          <p className="text-xs text-slate-400">Fund the full amount now. Razorpay holds it and the creator's share is transferred as you approve each milestone.</p>
          <PayButton orderUrl={`/payments/collaborations/${col.id}/order`} label={`Fund ${money(col.amount, col.currency)}`} onPaid={reload} testid="fund-collab-btn" size="sm" />
        </> : col.payment_status === "awaiting_funding" ? <p className="text-xs text-slate-400">Waiting for the brand to fund this collaboration. Payouts release per approved milestone once funded.</p> : null}
      {col.payouts?.length > 0 && (
        <div className="pt-2 border-t border-white/5 space-y-1.5" data-testid="collab-payouts">
          <p className="text-xs text-slate-500">Milestone payouts</p>
          {col.payouts.map((p) => <div key={p.id} className="flex items-center justify-between gap-2 text-xs"><span className="text-slate-400 truncate">{p.milestone_title}</span><span className="flex items-center gap-2 font-mono shrink-0">{money(p.amount, p.currency)}<StatusBadge status={p.status} /></span></div>)}
        </div>
      )}
      {pay && <Link to="/app/payments" className="text-xs text-blue-300 hover:underline inline-block" data-testid="collab-invoice-link">View invoice</Link>}
    </div>
  );
}

export function CollaborationDetail() {
  const { id } = useParams();
  const [col, setCol] = useState(null);
  const [dispute, setDispute] = useState(false);
  const load = useCallback(() => api.get(`/collaborations/${id}`).then((r) => setCol(r.data)), [id]);
  useEffect(() => { load(); }, [load]);
  if (!col) return <Loader />;
  const side = col.my_side;
  const a = col.agreement || {};
  return (
    <div data-testid="collaboration-detail-page">
      <PageHeader eyebrow="Collaboration" title={col.title} subtitle={`${col.brand?.name} ↔ ${col.creator?.name} · you are the ${side || "viewer"}`}
        actions={<>
          <StatusBadge status={col.status} testid="collab-status" />
          {col.conversation_id && <Button variant="secondary" className="rounded-full" asChild><Link to={`/app/chat/${col.conversation_id}`} data-testid="collab-chat-link"><MessagesSquare className="h-4 w-4" />Chat</Link></Button>}
          {side && ["active", "completed"].includes(col.status) && <Button variant="ghost" className="rounded-full" onClick={() => setDispute(true)} data-testid="open-dispute-btn"><Gavel className="h-4 w-4" />Dispute</Button>}
        </>} />
      <div className="grid lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-4">
          {col.milestones.map((m, i) => {
            const subs = col.submissions.filter((s) => s.milestone_id === m.id);
            return (
              <div key={m.id} className="surface p-6" data-testid={`milestone-${m.id}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div><p className="text-xs font-mono text-slate-500">Milestone {i + 1}</p><p className="font-display font-semibold">{m.title}</p></div>
                  <div className="flex items-center gap-3"><span className="font-mono text-sm">{money(m.amount, col.currency)}</span><StatusBadge status={m.status} testid={`milestone-status-${m.id}`} /></div>
                </div>
                {m.due_date && <p className="text-xs text-slate-500 mt-1">Due {fmtDate(m.due_date)}</p>}
                <div className="space-y-3 mt-4">{subs.map((s) => <Submission key={s.id} col={col} s={s} side={side} reload={load} />)}</div>
                {side === "creator" && col.status === "active" && ["pending", "revision_requested"].includes(m.status) && <SubmitForm col={col} ms={m} onDone={load} />}
              </div>
            );
          })}
          {col.status === "completed" && side && <ReviewBox col={col} onDone={(r) => { setCol((c) => ({ ...c, my_review: r })); load(); }} />}
        </div>
        <div className="space-y-6">
          <div className="surface p-6 space-y-3 text-sm" data-testid="agreement-card">
            <p className="font-display font-semibold">Agreement</p>
            <div className="flex justify-between"><span className="text-slate-400">Total</span><span className="font-mono">{money(a.amount, a.currency)}</span></div>
            <div className="flex justify-between"><span className="text-slate-400">Platform commission (locked)</span><span className="font-mono">{a.commission_pct}%</span></div>
            <div className="flex justify-between"><span className="text-slate-400">Final deadline</span><span>{fmtDate(a.deadline)}</span></div>
            <div className="flex justify-between"><span className="text-slate-400">Agreed</span><span>{fmtDate(a.created_at)}</span></div>
            {a.deliverables?.length > 0 && <ul className="text-slate-300 pt-2 border-t border-white/5 space-y-0.5">{a.deliverables.map((d) => <li key={d}>• {d}</li>)}</ul>}
            <p className="text-[11px] text-slate-500 pt-2 border-t border-white/5">Agreement ID <span className="font-mono">{a.id}</span> · NCA accepted by both parties</p>
          </div>
          <PaymentCard col={col} side={side} reload={load} />
          {col.disputes?.length > 0 && <div className="surface p-6 space-y-2"><p className="font-display font-semibold">Disputes</p>{col.disputes.map((d) => <div key={d.id} className="text-sm"><StatusBadge status={d.status} /> <span className="capitalize">{d.reason.replace("_", " ")}</span>{d.resolution && <p className="text-xs text-slate-400 mt-1">{d.resolution}</p>}</div>)}</div>}
        </div>
      </div>
      <DisputeDialog col={col} open={dispute} onOpenChange={setDispute} reload={load} />
    </div>
  );
}

export function ContentApprovals() {
  const [items, setItems] = useState(null);
  useEffect(() => { api.get("/content-approvals").then((r) => setItems(r.data)); }, []);
  return (
    <div data-testid="content-approvals-page">
      <PageHeader title="Content approval" subtitle="Submissions waiting for your review." />
      {!items ? <Loader /> : items.length === 0 ? <EmptyState icon={CheckSquare} title="Nothing to review" /> : (
        <div className="space-y-3">{items.map((s) => (
          <Link key={s.id} to={`/app/collaborations/${s.collaboration_id}`} className="surface surface-hover p-5 flex items-center gap-4" data-testid={`approval-row-${s.id}`}>
            <UserAvatar user={s.creator} /><div className="flex-1 min-w-0"><p className="font-medium truncate">{s.collaboration_title}</p><p className="text-sm text-slate-400">{s.milestone_title} · {s.creator?.name} · {timeAgo(s.created_at)}</p></div>
            <Button size="sm" variant="secondary" className="rounded-full">Review</Button>
          </Link>
        ))}</div>
      )}
    </div>
  );
}
