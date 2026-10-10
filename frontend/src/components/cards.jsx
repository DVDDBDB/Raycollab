import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Bookmark, BookmarkCheck, MapPin, MessageSquare, Send, Users, Briefcase, HeartHandshake } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { api, errMsg, compact, range } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { AIButton, DemoBadge, Field, MatchScore, Stars, Tone, UserAvatar, VerifiedBadge } from "@/components/common";

export function InviteDialog({ target, open, onOpenChange }) {
  const [campaigns, setCampaigns] = useState([]);
  const [cid, setCid] = useState("");
  const [message, setMessage] = useState("");
  const [fee, setFee] = useState("");
  const [busy, setBusy] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const want = target?.role === "creator" ? "brand_campaign" : "creator_proposal";

  useEffect(() => {
    if (!open) return;
    api.get("/campaigns/mine").then((r) => {
      const list = r.data.filter((c) => c.status === "active" && c.type === want);
      setCampaigns(list);
      setCid(list[0]?.id || "");
    });
  }, [open, want]);

  const pitch = async () => {
    setAiBusy(true);
    try {
      const { data } = await api.post("/ai/proposal", { campaign_id: cid || null, target_user_id: target.id });
      setMessage(data.text);
    } catch (e) { toast.error(errMsg(e)); } finally { setAiBusy(false); }
  };

  const send = async () => {
    setBusy(true);
    try {
      await api.post("/invitations", { campaign_id: cid, to_user_id: target.id, message, proposed_fee: fee ? Number(fee) : null });
      toast.success(`Invitation sent to ${target.name}`);
      onOpenChange(false);
      setMessage(""); setFee("");
    } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg" data-testid="invite-dialog">
        <DialogHeader>
          <DialogTitle>Invite {target?.name}</DialogTitle>
          <DialogDescription>Choose one of your active {want === "brand_campaign" ? "campaigns" : "collaboration proposals"}.</DialogDescription>
        </DialogHeader>
        {campaigns.length === 0 ? (
          <p className="text-sm text-slate-400">You have no active {want === "brand_campaign" ? "campaigns" : "proposals"}. <Link to="/app/campaigns/new" className="text-blue-400 underline">Create and publish one</Link> first.</p>
        ) : (
          <div className="space-y-4">
            <Field label="Campaign">
              <Select value={cid} onValueChange={setCid}>
                <SelectTrigger data-testid="invite-campaign-select"><SelectValue /></SelectTrigger>
                <SelectContent>{campaigns.map((c) => <SelectItem key={c.id} value={c.id}>{c.title}</SelectItem>)}</SelectContent>
              </Select>
            </Field>
            <Field label="Message">
              <Textarea rows={5} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Introduce the collaboration…" data-testid="invite-message-input" />
            </Field>
            <AIButton loading={aiBusy} onClick={pitch} data-testid="invite-ai-pitch-btn">Write pitch with AI</AIButton>
            <Field label="Proposed fee (optional)" hint="Starts the negotiation with this amount once accepted.">
              <Input type="number" min="0" value={fee} onChange={(e) => setFee(e.target.value)} data-testid="invite-fee-input" />
            </Field>
          </div>
        )}
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button disabled={!cid || busy} onClick={send} className="btn-glow" data-testid="invite-send-btn"><Send className="h-4 w-4" />Send invitation</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function InterestDialog({ campaign, open, onOpenChange, onDone }) {
  const [message, setMessage] = useState("");
  const [fee, setFee] = useState("");
  const [busy, setBusy] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const pitch = async () => {
    setAiBusy(true);
    try {
      const { data } = await api.post("/ai/proposal", { campaign_id: campaign.id, target_user_id: campaign.owner_id });
      setMessage(data.text);
    } catch (e) { toast.error(errMsg(e)); } finally { setAiBusy(false); }
  };
  const send = async () => {
    setBusy(true);
    try {
      await api.post(`/campaigns/${campaign.id}/interest`, { message, proposed_fee: fee ? Number(fee) : null });
      toast.success("Interest sent");
      onOpenChange(false);
      onDone?.();
    } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg" data-testid="interest-dialog">
        <DialogHeader>
          <DialogTitle>{campaign?.type === "creator_proposal" ? "Express interest / send offer" : "Apply to campaign"}</DialogTitle>
          <DialogDescription>{campaign?.title}</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <Field label="Message"><Textarea rows={5} value={message} onChange={(e) => setMessage(e.target.value)} data-testid="interest-message-input" /></Field>
          <AIButton loading={aiBusy} onClick={pitch} data-testid="interest-ai-pitch-btn">Write pitch with AI</AIButton>
          <Field label={`Proposed fee (${campaign?.currency}, optional)`}><Input type="number" min="0" value={fee} onChange={(e) => setFee(e.target.value)} data-testid="interest-fee-input" /></Field>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button disabled={busy} onClick={send} className="btn-glow" data-testid="interest-send-btn"><Send className="h-4 w-4" />Send</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ShortlistMenu({ target }) {
  const [lists, setLists] = useState([]);
  const load = () => api.get("/shortlists").then((r) => setLists(r.data));
  const add = async (sid) => {
    await api.post(`/shortlists/${sid}/items/${target.id}`);
    toast.success("Added to shortlist");
  };
  const create = async () => {
    const { data } = await api.post("/shortlists", { name: "My shortlist" });
    await add(data.id);
  };
  return (
    <DropdownMenu onOpenChange={(o) => o && load()}>
      <DropdownMenuTrigger asChild>
        <Button size="icon" variant="ghost" className="rounded-full" data-testid={`shortlist-btn-${target.id}`}><Bookmark className="h-4 w-4" /></Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuLabel>Add to shortlist</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {lists.map((l) => <DropdownMenuItem key={l.id} onClick={() => add(l.id)}>{l.name}</DropdownMenuItem>)}
        <DropdownMenuItem onClick={create} data-testid="shortlist-create-quick">+ New shortlist</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function ProfileCard({ item, publicMode }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [invite, setInvite] = useState(false);
  const p = item.profile || {};
  const isCreator = item.role === "creator";
  const canInvite = user && !publicMode && ((isCreator && ["brand", "agency"].includes(user.role)) || (!isCreator && user.role === "creator"));
  const message = async () => {
    try {
      const { data } = await api.post("/conversations/start", { user_id: item.id });
      navigate(`/app/chat/${data.id}`);
    } catch (e) { toast.error(errMsg(e)); }
  };
  return (
    <div className="surface surface-hover overflow-hidden flex flex-col" data-testid={`profile-card-${item.id}`}>
      <div className="relative h-36 bg-gradient-to-br from-blue-900/60 to-[#0F172A]">
        {item.picture && isCreator && <img src={item.picture} alt="" className="absolute inset-0 h-full w-full object-cover opacity-80" />}
        <div className="absolute inset-0 bg-gradient-to-t from-[#0F172A] via-[#0F172A]/30 to-transparent" />
        <div className="absolute top-3 left-3 right-3 flex justify-between gap-2">
          <MatchScore match={item.match} />
          {item.is_demo && <DemoBadge />}
        </div>
        {!isCreator && <div className="absolute bottom-3 left-4"><UserAvatar user={item} size="lg" /></div>}
      </div>
      <div className="p-5 flex-1 flex flex-col gap-3">
        <div>
          <Link to={`/u/${item.id}`} className="font-display text-lg font-semibold hover:text-blue-300 transition-colors" data-testid={`profile-card-name-${item.id}`}>{item.name}</Link>
          <p className="text-sm text-slate-400 line-clamp-1">{p.headline || p.industry || "—"}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {item.verified && <VerifiedBadge role={item.role} />}
          <span className="inline-flex items-center gap-1 text-xs text-slate-400"><MapPin className="h-3 w-3" />{item.location?.city || item.location?.country || "—"}</span>
          {item.match?.distance_km != null && item.match.distance_km > 0 && <span className="text-xs font-mono text-slate-500">{Math.round(item.match.distance_km)} km</span>}
        </div>
        <div className="flex flex-wrap gap-1.5">{(p.categories || []).slice(0, 3).map((c) => <Tone key={c} tone="blue">{c}</Tone>)}</div>
        <div className="grid grid-cols-3 gap-2 text-center border-t border-white/5 pt-3 mt-auto">
          <div><p className="font-mono text-sm">{isCreator ? compact(p.total_followers) : item.stats?.successfully_paid_projects ?? 0}</p><p className="text-[10px] text-slate-500 uppercase">{isCreator ? "Followers*" : "Paid projects"}</p></div>
          <div><p className="font-mono text-sm">{item.stats?.successful_projects ?? 0}</p><p className="text-[10px] text-slate-500 uppercase">Projects</p></div>
          <div className="flex flex-col items-center"><Stars value={item.stats?.rating_avg} count={item.stats?.review_count} /></div>
        </div>
        {isCreator && <p className="text-[10px] text-slate-500">*Self-reported unless verified · Rates {range(p.rate_card?.min, p.rate_card?.max, p.rate_card?.currency)}</p>}
        <div className="flex gap-2">
          <Button variant="secondary" className="flex-1 rounded-full" onClick={() => navigate(`/u/${item.id}`)} data-testid={`view-profile-btn-${item.id}`}>View</Button>
          {canInvite && <Button className="flex-1 rounded-full btn-glow" onClick={() => setInvite(true)} data-testid={`invite-btn-${item.id}`}><Send className="h-4 w-4" />Invite</Button>}
          {user && !publicMode && user.role !== "admin" && <Button size="icon" variant="ghost" className="rounded-full" onClick={message} data-testid={`message-btn-${item.id}`}><MessageSquare className="h-4 w-4" /></Button>}
          {user && !publicMode && isCreator && ["brand", "agency"].includes(user.role) && <ShortlistMenu target={item} />}
        </div>
      </div>
      {canInvite && <InviteDialog target={item} open={invite} onOpenChange={setInvite} />}
    </div>
  );
}

export function CampaignCard({ item, publicMode, onChange }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [interest, setInterest] = useState(false);
  const [saved, setSaved] = useState(item.saved);
  const want = item.type === "brand_campaign" ? "creator" : "brand";
  const canRespond = user && !publicMode && user.role === want;
  const toggleSave = async () => {
    try {
      const { data } = await api.post(`/campaigns/${item.id}/save`);
      setSaved(data.saved);
    } catch (e) { toast.error(errMsg(e)); }
  };
  const link = publicMode || !user ? `/c/${item.id}` : `/app/campaigns/${item.id}`;
  return (
    <div className="surface surface-hover p-5 flex flex-col gap-4" data-testid={`campaign-card-${item.id}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <UserAvatar user={item.owner} size="md" />
          <div className="min-w-0">
            <p className="text-sm font-medium truncate">{item.owner?.name}</p>
            <p className="text-xs text-slate-500">{item.type === "brand_campaign" ? "Brand campaign" : "Creator proposal"}</p>
          </div>
        </div>
        <MatchScore match={item.match} />
      </div>
      <div>
        <Link to={link} className="font-display text-lg font-semibold leading-snug hover:text-blue-300 transition-colors" data-testid={`campaign-card-title-${item.id}`}>{item.title}</Link>
        <p className="text-sm text-slate-400 line-clamp-2 mt-1">{item.description}</p>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {item.owner?.verified && <VerifiedBadge role={item.owner.role} />}
        {item.is_demo && <DemoBadge />}
        {(item.categories || []).slice(0, 3).map((c) => <Tone key={c} tone="blue">{c}</Tone>)}
        {item.remote_ok && <Tone tone="cyan">Remote OK</Tone>}
      </div>
      <div className="grid grid-cols-2 gap-3 text-xs text-slate-400 border-t border-white/5 pt-3">
        <span className="flex items-center gap-1.5"><Briefcase className="h-3.5 w-3.5" />{range(item.budget_min, item.budget_max, item.currency)}</span>
        <span className="flex items-center gap-1.5 truncate"><MapPin className="h-3.5 w-3.5 shrink-0" />{(item.target_cities || []).map((c) => c.city).join(", ") || "Any location"}</span>
        <span className="flex items-center gap-1.5"><Users className="h-3.5 w-3.5" />{item.deliverables?.length || 0} deliverables</span>
        <span className="font-mono">{item.match?.location_label}</span>
      </div>
      <div className="flex gap-2 mt-auto">
        <Button variant="secondary" className="flex-1 rounded-full" onClick={() => navigate(link)} data-testid={`campaign-view-btn-${item.id}`}>Details</Button>
        {canRespond && <Button className="flex-1 rounded-full btn-glow" onClick={() => setInterest(true)} data-testid={`campaign-interest-btn-${item.id}`}><HeartHandshake className="h-4 w-4" />{want === "brand" ? "Interested" : "Apply"}</Button>}
        {user && !publicMode && user.role !== "admin" && (
          <Button size="icon" variant="ghost" className="rounded-full" onClick={toggleSave} data-testid={`campaign-save-btn-${item.id}`}>
            {saved ? <BookmarkCheck className="h-4 w-4 text-blue-400" /> : <Bookmark className="h-4 w-4" />}
          </Button>
        )}
      </div>
      {canRespond && <InterestDialog campaign={item} open={interest} onOpenChange={setInterest} onDone={onChange} />}
    </div>
  );
}
