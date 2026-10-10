import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Check, Handshake, MessagesSquare, Plus, ShieldCheck, X, Briefcase, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { api, errMsg, fmtDate, money, timeAgo, CURRENCIES } from "@/lib/api";
import { AIButton, AINote, EmptyState, Field, ListInput, Loader, PageHeader, StatusBadge, Tone, UserAvatar } from "@/components/common";

export function NegotiationsList() {
  const [items, setItems] = useState(null);
  useEffect(() => { api.get("/negotiations").then((r) => setItems(r.data)); }, []);
  return (
    <div data-testid="negotiations-page">
      <PageHeader title="Negotiations" subtitle="Offers, counteroffers and agreements in progress." />
      {!items ? <Loader /> : items.length === 0 ? <EmptyState icon={Handshake} title="No negotiations yet" text="Accept an invitation or interest to open a negotiation room." /> : (
        <div className="space-y-3">
          {items.map((n) => {
            const last = n.offers[n.offers.length - 1];
            return (
              <Link key={n.id} to={`/app/negotiations/${n.id}`} className="surface surface-hover p-5 flex flex-col md:flex-row md:items-center gap-4" data-testid={`negotiation-row-${n.id}`}>
                <div className="flex -space-x-2"><UserAvatar user={n.brand} /><UserAvatar user={n.creator} /></div>
                <div className="flex-1 min-w-0"><p className="font-display font-semibold truncate">{n.campaign_title}</p><p className="text-sm text-slate-400">{n.brand?.name} ↔ {n.creator?.name}</p></div>
                <div className="text-sm font-mono">{last ? money(last.amount, last.currency) : "No offer yet"}</div>
                <StatusBadge status={n.status} />
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}

function MilestoneEditor({ value, onChange }) {
  const add = () => onChange([...value, { title: "", amount: "", due_date: "" }]);
  const set = (i, k, v) => onChange(value.map((m, j) => (j === i ? { ...m, [k]: v } : m)));
  return (
    <div className="space-y-2" data-testid="milestone-editor">
      {value.map((m, i) => (
        <div key={i} className="grid grid-cols-12 gap-2">
          <Input className="col-span-5" placeholder="Milestone" value={m.title} onChange={(e) => set(i, "title", e.target.value)} data-testid={`milestone-title-${i}`} />
          <Input className="col-span-3" type="number" placeholder="Amount" value={m.amount} onChange={(e) => set(i, "amount", e.target.value)} data-testid={`milestone-amount-${i}`} />
          <Input className="col-span-3" type="date" value={m.due_date} onChange={(e) => set(i, "due_date", e.target.value)} data-testid={`milestone-date-${i}`} />
          <Button type="button" size="icon" variant="ghost" className="col-span-1" onClick={() => onChange(value.filter((_, j) => j !== i))}><Trash2 className="h-4 w-4" /></Button>
        </div>
      ))}
      <Button type="button" size="sm" variant="secondary" onClick={add} data-testid="milestone-add-btn"><Plus className="h-4 w-4" />Add milestone</Button>
      <p className="text-xs text-slate-500">Optional. Milestone amounts must add up to the total.</p>
    </div>
  );
}

function OfferForm({ neg, onDone }) {
  const prev = neg.offers[neg.offers.length - 1];
  const [f, setF] = useState({ amount: prev?.amount || "", currency: prev?.currency || neg.campaign?.currency || "USD", deliverables: prev?.deliverables || neg.campaign?.deliverables || [], milestones: [], deadline: prev?.deadline || neg.campaign?.deadline || "", notes: "" });
  const [ai, setAi] = useState(null);
  const [busy, setBusy] = useState(false);
  const suggest = async () => {
    setBusy(true);
    try { const { data } = await api.post("/ai/pricing", { negotiation_id: neg.id, deliverables: f.deliverables }); setAi(data); } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  };
  const submit = async () => {
    try {
      await api.post(`/negotiations/${neg.id}/offers`, { ...f, amount: Number(f.amount), deadline: f.deadline || null, milestones: f.milestones.filter((m) => m.title).map((m) => ({ ...m, amount: Number(m.amount) || 0, due_date: m.due_date || null })) });
      toast.success("Offer sent");
      onDone();
    } catch (e) { toast.error(errMsg(e)); }
  };
  return (
    <div className="surface p-6 space-y-4" data-testid="offer-form">
      <div className="flex items-center justify-between flex-wrap gap-2"><p className="font-display font-semibold">{prev ? "Make a counteroffer" : "Make an offer"}</p>
        <AIButton loading={busy} onClick={suggest} data-testid="ai-pricing-btn">AI pricing assistant</AIButton></div>
      {ai && (
        <div className="rounded-xl border border-cyan-500/25 bg-cyan-500/5 p-4 space-y-2 text-sm" data-testid="ai-pricing-result">
          <p className="font-mono text-cyan-200">{money(ai.suggested_min, ai.currency)} – {money(ai.suggested_max, ai.currency)} · confidence {ai.confidence}</p>
          <p className="text-slate-300">{ai.rationale}</p>
          {ai.missing_data?.length > 0 && <p className="text-xs text-slate-400">Missing data: {ai.missing_data.join(", ")}</p>}
          <AINote>{ai.disclaimer}</AINote>
        </div>
      )}
      <div className="grid grid-cols-3 gap-3">
        <Field label="Total amount" className="col-span-2"><Input type="number" min="0" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} data-testid="offer-amount-input" /></Field>
        <Field label="Currency"><Select value={f.currency} onValueChange={(v) => setF({ ...f, currency: v })}><SelectTrigger data-testid="offer-currency"><SelectValue /></SelectTrigger><SelectContent>{CURRENCIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent></Select></Field>
      </div>
      <Field label="Deliverables"><ListInput value={f.deliverables} onChange={(v) => setF({ ...f, deliverables: v })} testid="offer-deliverables" /></Field>
      <Field label="Final deadline"><Input type="date" value={f.deadline?.slice(0, 10) || ""} onChange={(e) => setF({ ...f, deadline: e.target.value })} data-testid="offer-deadline-input" /></Field>
      <Field label="Milestones"><MilestoneEditor value={f.milestones} onChange={(v) => setF({ ...f, milestones: v })} /></Field>
      <Field label="Notes"><Textarea rows={2} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} data-testid="offer-notes-input" /></Field>
      <Button className="rounded-full btn-glow" disabled={!f.amount} onClick={submit} data-testid="offer-submit-btn">Send offer</Button>
    </div>
  );
}

function NCA({ neg, reload }) {
  const [ok, setOk] = useState(false);
  const mine = neg.my_side && neg.nca?.[neg.my_side];
  const accept = async () => { try { await api.post(`/negotiations/${neg.id}/nca`); reload(); } catch (e) { toast.error(errMsg(e)); } };
  return (
    <div className="surface p-6 space-y-4" data-testid="nca-card">
      <p className="font-display font-semibold flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-cyan-400" />Non-circumvention agreement</p>
      <div className="flex gap-3 text-sm">
        {["brand", "creator"].map((s) => <Tone key={s} tone={neg.nca?.[s] ? "emerald" : "amber"} testid={`nca-status-${s}`}>{s}: {neg.nca?.[s] ? "accepted" : "pending"}</Tone>)}
      </div>
      {!mine && neg.my_side && neg.status === "open" && (
        <>
          <p className="text-xs text-slate-400 leading-relaxed max-h-40 overflow-y-auto">{neg.nca_text}</p>
          <label className="flex gap-2 text-sm items-start"><Checkbox checked={ok} onCheckedChange={(v) => setOk(!!v)} data-testid="nca-checkbox" className="mt-0.5" />I have read and accept this agreement (v{neg.nca_version}).</label>
          <Button size="sm" className="rounded-full" disabled={!ok} onClick={accept} data-testid="nca-accept-btn">Accept agreement</Button>
        </>
      )}
      {mine && <p className="text-xs text-slate-500">You accepted on {fmtDate(mine.accepted_at)}.</p>}
    </div>
  );
}

export function NegotiationDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [neg, setNeg] = useState(null);
  const load = useCallback(() => api.get(`/negotiations/${id}`).then((r) => setNeg(r.data)), [id]);
  useEffect(() => { load(); }, [load]);
  if (!neg) return <Loader />;
  const act = async (oid, action) => {
    try {
      const { data } = await api.post(`/negotiations/${id}/offers/${oid}/${action}`);
      if (data.collaboration_id) { toast.success("Agreement formed!"); navigate(`/app/collaborations/${data.collaboration_id}`); } else load();
    } catch (e) { toast.error(errMsg(e)); }
  };
  const cancel = async () => { try { await api.post(`/negotiations/${id}/cancel`); load(); } catch (e) { toast.error(errMsg(e)); } };
  const bothNca = neg.nca?.brand && neg.nca?.creator;
  return (
    <div data-testid="negotiation-detail-page">
      <PageHeader eyebrow="Negotiation" title={neg.campaign_title} subtitle={`${neg.brand?.name} (brand) ↔ ${neg.creator?.name} (creator) · you are the ${neg.my_side || "viewer"}`}
        actions={<>
          <StatusBadge status={neg.status} testid="negotiation-status" />
          {neg.conversation_id && <Button variant="secondary" className="rounded-full" asChild><Link to={`/app/chat/${neg.conversation_id}`} data-testid="negotiation-chat-link"><MessagesSquare className="h-4 w-4" />Chat</Link></Button>}
          {neg.collaboration_id && <Button className="rounded-full btn-glow" asChild><Link to={`/app/collaborations/${neg.collaboration_id}`} data-testid="negotiation-collab-link"><Briefcase className="h-4 w-4" />Collaboration</Link></Button>}
          {neg.status === "open" && neg.my_side && <Button variant="ghost" className="rounded-full" onClick={cancel} data-testid="negotiation-cancel-btn">Cancel</Button>}
        </>} />
      <div className="grid lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <div className="surface p-6" data-testid="offers-timeline">
            <p className="font-display font-semibold mb-4">Offers</p>
            {neg.offers.length === 0 && <p className="text-sm text-slate-500">No offers yet. Make the first offer.</p>}
            <div className="space-y-4">
              {[...neg.offers].reverse().map((o) => (
                <div key={o.id} className={`rounded-2xl border p-5 ${o.status === "pending" ? "border-blue-500/40 bg-blue-600/5" : "border-white/5"}`} data-testid={`offer-${o.id}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-mono text-lg">{money(o.amount, o.currency)}</p>
                    <div className="flex items-center gap-2"><Tone tone="slate">by {o.by_side}</Tone><StatusBadge status={o.status} /></div>
                  </div>
                  {o.deliverables?.length > 0 && <ul className="mt-3 text-sm text-slate-300 space-y-0.5">{o.deliverables.map((d) => <li key={d}>• {d}</li>)}</ul>}
                  {o.milestones?.length > 0 && <div className="mt-3 text-xs text-slate-400 space-y-0.5">{o.milestones.map((m) => <p key={m.title}>◦ {m.title} — {money(m.amount, o.currency)}{m.due_date ? ` · due ${fmtDate(m.due_date)}` : ""}</p>)}</div>}
                  <p className="text-xs text-slate-500 mt-2">{o.deadline ? `Deadline ${fmtDate(o.deadline)} · ` : ""}{timeAgo(o.created_at)}</p>
                  {o.notes && <p className="text-sm text-slate-400 mt-2 whitespace-pre-line">{o.notes}</p>}
                  {o.status === "pending" && neg.my_side && o.by_side !== neg.my_side && neg.status === "open" && (
                    <div className="flex gap-2 mt-4">
                      <Button size="sm" className="rounded-full" disabled={!bothNca} onClick={() => act(o.id, "accept")} data-testid={`offer-accept-${o.id}`}><Check className="h-4 w-4" />Accept & form agreement</Button>
                      <Button size="sm" variant="ghost" onClick={() => act(o.id, "reject")} data-testid={`offer-reject-${o.id}`}><X className="h-4 w-4" />Reject</Button>
                    </div>
                  )}
                  {o.status === "pending" && !bothNca && o.by_side !== neg.my_side && <p className="text-xs text-amber-300 mt-2">Both parties must accept the non-circumvention agreement before accepting.</p>}
                </div>
              ))}
            </div>
          </div>
          {neg.status === "open" && neg.my_side && <OfferForm neg={neg} onDone={load} />}
        </div>
        <div className="space-y-6">
          <NCA neg={neg} reload={load} />
          <div className="surface p-6 text-sm space-y-2"><p className="font-display font-semibold">Campaign</p>
            <Link to={`/app/campaigns/${neg.campaign_id}`} className="text-blue-300 hover:underline">{neg.campaign_title}</Link>
            <p className="text-slate-400">AI never accepts offers or makes financial decisions — every agreement is confirmed by a person.</p></div>
        </div>
      </div>
    </div>
  );
}
