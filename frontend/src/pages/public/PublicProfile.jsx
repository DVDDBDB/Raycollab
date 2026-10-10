import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ExternalLink, Flag, Globe, MapPin, MessageSquare, Plane, Send, Wifi } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { api, compact, errMsg, fmtDate, range } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { DemoBadge, EmptyState, Loader, Stars, Tone, UserAvatar, VerifiedBadge } from "@/components/common";
import { InviteDialog, CampaignCard } from "@/components/cards";

function Stat({ label, value, testid }) {
  return <div className="surface p-5" data-testid={testid}><p className="font-display text-2xl font-semibold">{value}</p><p className="text-xs text-slate-500 uppercase tracking-wider mt-1">{label}</p></div>;
}

export default function PublicProfile() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [missing, setMissing] = useState(false);
  const [invite, setInvite] = useState(false);
  useEffect(() => { api.get(`/users/${id}/public`).then((r) => setData(r.data)).catch(() => setMissing(true)); }, [id]);
  if (missing) return <div className="max-w-3xl mx-auto py-20 px-4"><EmptyState title="Profile not found" /></div>;
  if (!data) return <Loader />;
  const { user: u, stats, reviews, campaigns } = data;
  const p = u.profile || {};
  const isCreator = u.role === "creator";
  const canInvite = user && ((isCreator && ["brand", "agency"].includes(user.role)) || (!isCreator && user.role === "creator"));
  const message = async () => {
    try { const { data: c } = await api.post("/conversations/start", { user_id: u.id }); navigate(`/app/chat/${c.id}`); } catch (e) { toast.error(errMsg(e)); }
  };
  const report = async () => {
    try { await api.post("/reports", { target_type: "user", target_id: u.id, reason: "fake_profile", details: "Reported from public profile" }); toast.success("Report submitted for review"); } catch (e) { toast.error(errMsg(e)); }
  };
  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12" data-testid="public-profile-page">
      <div className="surface p-6 sm:p-10 grain">
        <div className="flex flex-col md:flex-row gap-8 md:items-center">
          <UserAvatar user={u} size="xl" />
          <div className="flex-1 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight" data-testid="profile-name">{u.name}</h1>
              {u.verified ? <VerifiedBadge role={u.role} testid="profile-verified-badge" /> : <Tone tone="slate" testid="profile-unverified">Not verified</Tone>}
              {u.is_demo && <DemoBadge />}
            </div>
            <p className="text-slate-300">{p.headline}</p>
            <div className="flex flex-wrap gap-4 text-sm text-slate-400">
              <span className="flex items-center gap-1.5"><MapPin className="h-4 w-4" />{[u.location?.city, u.location?.country].filter(Boolean).join(", ") || "—"}</span>
              {isCreator && p.remote_available && <span className="flex items-center gap-1.5"><Wifi className="h-4 w-4" />Remote collaborations</span>}
              {isCreator && p.travel_available && <span className="flex items-center gap-1.5"><Plane className="h-4 w-4" />Available to travel</span>}
              {p.website && <a href={p.website.startsWith("http") ? p.website : `https://${p.website}`} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 hover:text-white"><Globe className="h-4 w-4" />Website</a>}
            </div>
          </div>
          <div className="flex gap-2">
            {canInvite && <Button className="rounded-full btn-glow" onClick={() => setInvite(true)} data-testid="profile-invite-btn"><Send className="h-4 w-4" />Invite</Button>}
            {user && user.id !== u.id && user.role !== "admin" && <Button variant="secondary" className="rounded-full" onClick={message} data-testid="profile-message-btn"><MessageSquare className="h-4 w-4" />Message</Button>}
            {user && user.id !== u.id && <Button variant="ghost" size="icon" className="rounded-full" onClick={report} title="Report profile" data-testid="profile-report-btn"><Flag className="h-4 w-4" /></Button>}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-6">
        <Stat label="Average rating" value={<Stars value={stats.rating_avg} count={stats.review_count} />} testid="profile-rating" />
        <Stat label="Successful projects" value={stats.successful_projects} testid="profile-successful-projects" />
        {!isCreator ? <Stat label="Successfully paid projects" value={stats.successfully_paid_projects} testid="profile-paid-projects" /> : <Stat label="Total followers*" value={compact(p.total_followers)} testid="profile-followers" />}
        <Stat label="Member since" value={<span className="text-lg">{fmtDate(u.created_at)}</span>} />
      </div>
      {!isCreator && <p className="text-[11px] text-slate-500 mt-2">Paid projects count only fully settled brand-to-creator payments confirmed by provider records.</p>}

      <div className="grid lg:grid-cols-3 gap-6 mt-8">
        <div className="lg:col-span-2 space-y-6">
          <div className="surface p-6"><p className="eyebrow mb-3">About</p><p className="text-slate-300 whitespace-pre-line">{p.bio || "No bio yet."}</p>
            <div className="flex flex-wrap gap-2 mt-4">{(p.categories || []).map((c) => <Tone key={c} tone="blue">{c}</Tone>)}</div></div>
          {isCreator && (
            <div className="surface p-6">
              <p className="eyebrow mb-4">Portfolio</p>
              {(p.portfolio || []).length === 0 ? <p className="text-sm text-slate-500">No portfolio items yet.</p> : (
                <div className="grid sm:grid-cols-2 gap-4">
                  {p.portfolio.map((it) => (
                    <a key={it.id} href={it.url || "#"} target="_blank" rel="noreferrer" className="rounded-xl overflow-hidden border border-white/5 hover:border-blue-500/40 transition-colors" data-testid={`portfolio-item-${it.id}`}>
                      {it.image_url && <img src={it.image_url} alt={it.title} className="h-36 w-full object-cover" />}
                      <div className="p-4"><p className="font-medium flex items-center gap-2">{it.title}{it.url && <ExternalLink className="h-3 w-3" />}</p><p className="text-xs text-slate-400 mt-1">{it.brand_name}</p></div>
                    </a>
                  ))}
                </div>
              )}
            </div>
          )}
          <div className="surface p-6">
            <p className="eyebrow mb-4">Reviews from completed collaborations</p>
            {reviews.length === 0 ? <p className="text-sm text-slate-500">No reviews yet.</p> : reviews.map((r) => (
              <div key={r.id} className="border-b border-white/5 last:border-0 py-4" data-testid={`review-${r.id}`}>
                <div className="flex items-center justify-between"><p className="font-medium text-sm">{r.reviewer?.name}</p><Stars value={r.rating} count={1} /></div>
                <p className="text-sm text-slate-400 mt-1">{r.text}</p>
                <p className="text-xs text-slate-600 mt-1">{r.campaign_title} · {fmtDate(r.created_at)}</p>
              </div>
            ))}
          </div>
        </div>
        <div className="space-y-6">
          {isCreator && (
            <div className="surface p-6 space-y-3" data-testid="profile-social-accounts">
              <p className="eyebrow">Social accounts</p>
              {(p.social_accounts || []).map((a) => (
                <div key={a.id} className="flex items-center justify-between text-sm">
                  <span className="capitalize">{a.platform} · @{a.handle}</span>
                  <span className="text-right"><span className="font-mono">{compact(a.followers)}</span> <span className={`text-[10px] ${a.source === "admin_verified" ? "text-cyan-300" : "text-slate-500"}`}>{a.source === "admin_verified" ? "verified" : "self-reported"}</span></span>
                </div>
              ))}
              {(p.audience_locations || []).length > 0 && (
                <div className="pt-3 border-t border-white/5">
                  <p className="text-xs text-slate-500 mb-2">Audience locations (self-reported)</p>
                  {p.audience_locations.map((a) => <p key={a.country} className="text-sm flex justify-between"><span>{a.country}</span><span className="font-mono">{a.pct}%</span></p>)}
                </div>
              )}
              <p className="text-sm text-slate-400 pt-2">Rates: {range(p.rate_card?.min, p.rate_card?.max, p.rate_card?.currency)}</p>
              {(p.service_cities || []).length > 0 && <p className="text-sm text-slate-400">Also works in: {p.service_cities.map((c) => c.city).join(", ")}</p>}
            </div>
          )}
          {!isCreator && p.industry && <div className="surface p-6"><p className="eyebrow mb-2">Industry</p><p>{p.industry}</p>
            {(p.branches || []).length > 0 && <p className="text-sm text-slate-400 mt-3">Branches: {p.branches.map((b) => b.city).join(", ")}</p>}</div>}
        </div>
      </div>
      {campaigns.length > 0 && (
        <div className="mt-10">
          <p className="eyebrow mb-4">Active campaigns</p>
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">{campaigns.map((c) => <CampaignCard key={c.id} item={{ ...c, owner: { ...u, picture: u.picture } }} publicMode={!user} />)}</div>
        </div>
      )}
      {canInvite && <InviteDialog target={u} open={invite} onOpenChange={setInvite} />}
    </div>
  );
}
