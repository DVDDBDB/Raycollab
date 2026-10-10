import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Check, Edit3, MapPin, MessageSquare, Pause, Play, Send, Trash2, X, XCircle, Bookmark, HeartHandshake } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { api, errMsg, fmtDate, money, range, timeAgo } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { AIButton, DemoBadge, EmptyState, Loader, Prose, StatusBadge, Tone, UserAvatar, VerifiedBadge } from "@/components/common";
import { InterestDialog, ProfileCard } from "@/components/cards";

const List = ({ title, items }) => (items?.length ? <div><p className="text-xs uppercase text-slate-500 mb-2">{title}</p><ul className="space-y-1 text-sm text-slate-300">{items.map((x) => <li key={x}>• {x}</li>)}</ul></div> : null);

function Brief({ c }) {
  const b = c.brief || {};
  return (
    <div className="surface p-6 space-y-5" data-testid="campaign-brief">
      <p className="text-slate-300 whitespace-pre-line">{c.description}</p>
      <div className="grid md:grid-cols-2 gap-5">
        <List title="Deliverables" items={c.deliverables} />
        {b.objectives && <div><p className="text-xs uppercase text-slate-500 mb-2">Objectives</p><p className="text-sm text-slate-300">{b.objectives}</p></div>}
        {b.target_audience && <div><p className="text-xs uppercase text-slate-500 mb-2">Audience</p><p className="text-sm text-slate-300">{b.target_audience}</p></div>}
        <List title="Key messages" items={b.key_messages} />
        <List title="Do's" items={b.dos} />
        <List title="Don'ts" items={b.donts} />
        <List title="Hashtags" items={b.hashtags} />
        {b.disclosure && <div><p className="text-xs uppercase text-slate-500 mb-2">Disclosure</p><p className="text-sm text-slate-300">{b.disclosure}</p></div>}
        <List title="Target industries" items={c.target_industries} />
      </div>
    </div>
  );
}

function Responses({ c, reload }) {
  const navigate = useNavigate();
  const respond = async (id, action) => {
    try {
      const { data } = await api.post(`/invitations/${id}/respond`, { action });
      if (data.negotiation_id) navigate(`/app/negotiations/${data.negotiation_id}`); else reload();
    } catch (e) { toast.error(errMsg(e)); }
  };
  const invs = c.invitations || [];
  if (!invs.length) return <EmptyState title="No invitations or interest yet" text="Use AI matches to invite your best fits." />;
  return (
    <div className="space-y-3">
      {invs.map((i) => {
        const other = i.kind === "interest" ? i.from_user : i.to_user;
        return (
          <div key={i.id} className="surface p-5 flex flex-col md:flex-row gap-4 md:items-center" data-testid={`campaign-response-${i.id}`}>
            <UserAvatar user={other} />
            <div className="flex-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2"><Link to={`/u/${other?.id}`} className="font-medium hover:text-blue-300">{other?.name}</Link>
                <Tone tone={i.kind === "interest" ? "cyan" : "blue"}>{i.kind === "interest" ? "Interested" : "Invited"}</Tone><StatusBadge status={i.status} /></div>
              {i.message && <p className="text-sm text-slate-400 mt-1 line-clamp-2">{i.message}</p>}
              <p className="text-xs text-slate-500 mt-1">{i.proposed_fee ? `Proposed ${money(i.proposed_fee, i.currency)} · ` : ""}{timeAgo(i.created_at)}</p>
            </div>
            {i.kind === "interest" && i.status === "pending" && (
              <div className="flex gap-2">
                <Button size="sm" className="rounded-full" onClick={() => respond(i.id, "accept")} data-testid={`response-accept-${i.id}`}><Check className="h-4 w-4" />Accept & negotiate</Button>
                <Button size="sm" variant="ghost" onClick={() => respond(i.id, "decline")} data-testid={`response-decline-${i.id}`}><X className="h-4 w-4" /></Button>
              </div>
            )}
            {i.negotiation_id && <Button size="sm" variant="secondary" asChild><Link to={`/app/negotiations/${i.negotiation_id}`}>Negotiation</Link></Button>}
          </div>
        );
      })}
    </div>
  );
}

function Matches({ c }) {
  const [res, setRes] = useState(null);
  const [explain, setExplain] = useState({});
  useEffect(() => { api.get(`/campaigns/${c.id}/matches`).then((r) => setRes(r.data)).catch((e) => toast.error(errMsg(e))); }, [c.id]);
  const why = async (uid) => {
    setExplain((x) => ({ ...x, [uid]: "…" }));
    try { const { data } = await api.post("/ai/match-explain", { target_user_id: uid, campaign_id: c.id }); setExplain((x) => ({ ...x, [uid]: data.text })); } catch (e) { toast.error(errMsg(e)); }
  };
  if (!res) return <Loader label="AI is ranking matches" />;
  if (!res.items.length) return <EmptyState title="No new matches" text="Everyone suitable has already been invited, or widen your target cities." />;
  return (
    <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-5">
      {res.items.map((it) => (
        <div key={it.id} className="space-y-2">
          <ProfileCard item={it} />
          <AIButton onClick={() => why(it.id)} className="w-full" data-testid={`match-explain-btn-${it.id}`}>Why this match?</AIButton>
          {explain[it.id] && <div className="surface p-4"><Prose text={explain[it.id]} /></div>}
        </div>
      ))}
    </div>
  );
}

export default function CampaignDetail({ publicMode }) {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [c, setC] = useState(null);
  const [missing, setMissing] = useState(false);
  const [interest, setInterest] = useState(false);
  const load = useCallback(() => api.get(`/campaigns/${id}`).then((r) => setC(r.data)).catch(() => setMissing(true)), [id]);
  useEffect(() => { load(); }, [load]);
  if (missing) return <div className="py-16"><EmptyState title="Campaign not found" /></div>;
  if (!c) return <Loader />;
  const want = c.type === "brand_campaign" ? "creator" : "brand";
  const canRespond = user && user.role === want && !c.can_manage;
  const mine = (c.my_invitations || [])[0];
  const status = async (s) => { try { await api.post(`/campaigns/${id}/status`, { status: s }); load(); } catch (e) { toast.error(errMsg(e)); } };
  const publish = async () => { try { const { data } = await api.post(`/campaigns/${id}/publish`); toast.info(`Status: ${data.status}`); load(); } catch (e) { toast.error(errMsg(e)); } };
  const remove = async () => { try { await api.delete(`/campaigns/${id}`); navigate("/app/campaigns"); } catch (e) { toast.error(errMsg(e)); } };
  const save = async () => { try { await api.post(`/campaigns/${id}/save`); load(); } catch (e) { toast.error(errMsg(e)); } };
  const message = async () => { try { const { data } = await api.post("/conversations/start", { user_id: c.owner_id, campaign_id: c.id }); navigate(`/app/chat/${data.id}`); } catch (e) { toast.error(errMsg(e)); } };

  return (
    <div className={publicMode ? "max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12" : ""} data-testid="campaign-detail-page">
      <div className="surface p-6 sm:p-8 mb-6 grain">
        <div className="flex flex-col lg:flex-row gap-6 lg:items-start lg:justify-between">
          <div className="space-y-3 min-w-0">
            <div className="flex flex-wrap gap-2"><StatusBadge status={c.status} testid="campaign-status" /><Tone tone="slate">{c.type === "brand_campaign" ? "Brand campaign" : "Creator proposal"}</Tone>
              {c.is_demo && <DemoBadge />}{c.remote_ok && <Tone tone="cyan">Remote OK</Tone>}</div>
            <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight" data-testid="campaign-title">{c.title}</h1>
            <Link to={`/u/${c.owner?.id}`} className="flex items-center gap-2 text-sm text-slate-300 hover:text-white"><UserAvatar user={c.owner} size="sm" />{c.owner?.name}{c.owner?.verified && <VerifiedBadge role={c.owner.role} />}</Link>
            <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-slate-400">
              <span>{range(c.budget_min, c.budget_max, c.currency)}</span>
              <span className="flex items-center gap-1"><MapPin className="h-4 w-4" />{(c.target_cities || []).map((x) => x.city).join(", ") || c.owner_location?.city || "Any"}</span>
              <span>Deadline {fmtDate(c.deadline)}</span>
            </div>
            {c.moderation?.reason && c.can_manage && <p className="text-sm text-amber-300" data-testid="campaign-moderation-note">Moderation: {c.moderation.reason}</p>}
          </div>
          <div className="flex flex-wrap gap-2">
            {c.can_manage && <>
              {c.status !== "closed" && <Button variant="secondary" className="rounded-full" asChild><Link to={`/app/campaigns/${id}/edit`} data-testid="campaign-edit-btn"><Edit3 className="h-4 w-4" />Edit</Link></Button>}
              {["draft", "paused", "rejected"].includes(c.status) && <Button className="rounded-full btn-glow" onClick={publish} data-testid="campaign-detail-publish-btn"><Play className="h-4 w-4" />Publish</Button>}
              {c.status === "active" && <Button variant="secondary" className="rounded-full" onClick={() => status("paused")} data-testid="campaign-pause-btn"><Pause className="h-4 w-4" />Pause</Button>}
              {["active", "paused", "draft", "pending_review", "rejected"].includes(c.status) && c.status !== "draft" && <Button variant="ghost" className="rounded-full" onClick={() => status("closed")} data-testid="campaign-close-btn"><XCircle className="h-4 w-4" />Close</Button>}
              {c.status === "draft" && <Button variant="ghost" className="rounded-full text-red-300" onClick={remove} data-testid="campaign-delete-btn"><Trash2 className="h-4 w-4" />Delete draft</Button>}
            </>}
            {canRespond && !mine && <Button className="rounded-full btn-glow" onClick={() => setInterest(true)} data-testid="campaign-detail-interest-btn"><HeartHandshake className="h-4 w-4" />{want === "brand" ? "Express interest / Send offer" : "Apply"}</Button>}
            {canRespond && mine && <Tone tone="blue" testid="my-invitation-status">Your {mine.kind}: {mine.status}</Tone>}
            {user && !c.can_manage && user.role !== "admin" && <Button variant="secondary" className="rounded-full" onClick={save} data-testid="campaign-detail-save-btn"><Bookmark className="h-4 w-4" />{c.saved ? "Saved" : "Save"}</Button>}
            {user && !c.can_manage && user.role !== "admin" && <Button variant="ghost" className="rounded-full" onClick={message} data-testid="campaign-message-owner-btn"><MessageSquare className="h-4 w-4" />Message</Button>}
            {!user && <Button className="rounded-full btn-glow" asChild><Link to="/signup" data-testid="campaign-signup-cta"><Send className="h-4 w-4" />Sign up to respond</Link></Button>}
          </div>
        </div>
        {c.can_manage && <div className="flex gap-6 mt-6 pt-6 border-t border-white/5 text-sm font-mono text-slate-400" data-testid="campaign-stats">
          <span>{c.stats?.views || 0} unique views</span><span>{c.stats?.interests || 0} interests</span><span>{c.stats?.invites || 0} invites</span><span>{c.stats?.saves || 0} saves</span></div>}
      </div>
      {c.can_manage ? (
        <Tabs defaultValue="brief">
          <TabsList className="mb-6"><TabsTrigger value="brief" data-testid="campaign-tab-brief">Brief</TabsTrigger>
            {c.status === "active" && <TabsTrigger value="matches" data-testid="campaign-tab-matches">AI matches</TabsTrigger>}
            <TabsTrigger value="responses" data-testid="campaign-tab-responses">Invitations & interest ({(c.invitations || []).length})</TabsTrigger></TabsList>
          <TabsContent value="brief"><Brief c={c} /></TabsContent>
          {c.status === "active" && <TabsContent value="matches"><Matches c={c} /></TabsContent>}
          <TabsContent value="responses"><Responses c={c} reload={load} /></TabsContent>
        </Tabs>
      ) : <Brief c={c} />}
      {canRespond && <InterestDialog campaign={c} open={interest} onOpenChange={setInterest} onDone={load} />}
    </div>
  );
}
