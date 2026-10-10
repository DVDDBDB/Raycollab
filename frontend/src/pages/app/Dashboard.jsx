import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, BadgeCheck, BellRing, Briefcase, CalendarClock, CheckSquare, FolderKanban, Handshake, Inbox, PlusCircle, Sparkles, Users } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { api, errMsg, fmtDate } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { AIButton, Loader, PageHeader, StatCard, Stars, Tone } from "@/components/common";
import { CampaignCard, ProfileCard } from "@/components/cards";

function Completeness({ c }) {
  if (!c || c.percent === 100) return null;
  return (
    <div className="surface p-6 space-y-4" data-testid="profile-completeness-card">
      <div className="flex items-center justify-between"><p className="font-display font-semibold">Profile strength</p><span className="font-mono text-sm">{c.percent}%</span></div>
      <Progress value={c.percent} />
      <p className="text-sm text-slate-400">Missing: {c.missing.join(", ")}</p>
      <Button size="sm" variant="secondary" className="rounded-full" asChild><Link to="/app/profile" data-testid="complete-profile-link">Complete profile <ArrowRight className="h-3.5 w-3.5" /></Link></Button>
    </div>
  );
}

function Picks({ role }) {
  const [items, setItems] = useState(null);
  const path = role === "creator" ? "/discover/campaigns" : "/discover/creators";
  useEffect(() => { api.get(path, { params: { scope: "smart", limit: 3 } }).then((r) => setItems(r.data.items)).catch(() => setItems([])); }, [path]);
  return (
    <div>
      <div className="flex items-end justify-between mb-4">
        <div><p className="eyebrow">AI local recommendations</p><p className="font-display text-xl font-semibold mt-1">{role === "creator" ? "Campaigns picked for you" : "Creators picked for you"}</p></div>
        <Button variant="ghost" size="sm" asChild><Link to={role === "creator" ? "/app/discover/campaigns" : "/app/discover/creators"} data-testid="picks-see-all">See all <ArrowRight className="h-3.5 w-3.5" /></Link></Button>
      </div>
      {!items ? <Loader /> : items.length === 0 ? <p className="text-sm text-slate-500">No recommendations yet — add your city and categories to improve matching.</p> : (
        <div className="grid md:grid-cols-3 gap-5">{items.map((it) => role === "creator" ? <CampaignCard key={it.id} item={it} /> : <ProfileCard key={it.id} item={it} />)}</div>
      )}
    </div>
  );
}

export default function Dashboard() {
  const { user } = useAuth();
  const [s, setS] = useState(null);
  const [aiBusy, setAiBusy] = useState(false);
  useEffect(() => { api.get("/dashboard/summary").then((r) => setS(r.data)); }, []);
  const digest = async () => {
    setAiBusy(true);
    try { const { data } = await api.post("/ai/notifications/digest"); toast.success(data.message); } catch (e) { toast.error(errMsg(e)); } finally { setAiBusy(false); }
  };
  if (!s) return <Loader />;
  const role = user.role;
  const cards = [
    ["Active campaigns", s.campaigns_active, FolderKanban, "/app/campaigns"],
    ["Pending invitations", s.invitations_pending, Inbox, "/app/invitations"],
    ["Open negotiations", s.negotiations_open, Handshake, "/app/negotiations"],
    ["Active collaborations", s.collaborations_active, Briefcase, "/app/collaborations"],
  ];
  if (role !== "creator") cards.push(["Content to approve", s.approvals_pending, CheckSquare, "/app/approvals"]);
  return (
    <div data-testid="dashboard-page">
      <PageHeader eyebrow={`${role} dashboard`} title={`Hi, ${user.name.split(" ")[0]}`} subtitle="Here's what needs your attention today."
        actions={<>
          <AIButton loading={aiBusy} onClick={digest} data-testid="ai-reminders-btn"><BellRing className="h-4 w-4" />AI reminders</AIButton>
          {role === "agency" ? <Button className="rounded-full btn-glow" asChild><Link to="/app/agency" data-testid="dashboard-agency-link"><Users className="h-4 w-4" />Clients & roster</Link></Button>
            : <Button className="rounded-full btn-glow" asChild><Link to="/app/campaigns/new" data-testid="dashboard-create-campaign"><PlusCircle className="h-4 w-4" />{role === "creator" ? "Create proposal" : "Create campaign"}</Link></Button>}
        </>} />
      <div className={`grid grid-cols-2 ${cards.length === 5 ? "lg:grid-cols-5" : "lg:grid-cols-4"} gap-4`}>
        {cards.map(([l, v, Icon, to]) => <Link key={l} to={to} className="block"><StatCard label={l} value={v} icon={Icon} testid={`stat-${l.toLowerCase().replace(/ /g, "-")}`} /></Link>)}
      </div>
      <div className="grid lg:grid-cols-3 gap-6 mt-6">
        <div className="lg:col-span-2 space-y-6">
          <Completeness c={s.completeness} />
          {role !== "agency" && <Picks role={role} />}
        </div>
        <div className="space-y-6">
          <div className="surface p-6 space-y-3" data-testid="dashboard-trust-card">
            <p className="eyebrow">Trust & reputation</p>
            <div className="flex items-center gap-2">{s.verified ? <Tone tone="cyan"><BadgeCheck className="h-3.5 w-3.5" />Verified</Tone> : <Tone tone="slate">Not verified yet</Tone>}</div>
            <div className="flex justify-between text-sm"><span className="text-slate-400">Rating</span><Stars value={s.stats.rating_avg} count={s.stats.review_count} /></div>
            <div className="flex justify-between text-sm"><span className="text-slate-400">Successful projects</span><span className="font-mono">{s.stats.successful_projects}</span></div>
            {!s.verified && <Button size="sm" variant="secondary" className="rounded-full w-full" asChild><Link to="/app/verification" data-testid="dashboard-verify-link">Get verified</Link></Button>}
          </div>
          <div className="surface p-6" data-testid="dashboard-upcoming">
            <p className="eyebrow mb-3 flex items-center gap-2"><CalendarClock className="h-3.5 w-3.5" />Upcoming deadlines</p>
            {s.upcoming.length === 0 ? <p className="text-sm text-slate-500">Nothing due.</p> : s.upcoming.map((u) => (
              <Link key={u.link + u.title} to={u.link} className="flex justify-between gap-3 py-2 border-b border-white/5 last:border-0 text-sm hover:text-blue-300">
                <span className="truncate">{u.title} · <span className="text-slate-500">{u.collab}</span></span><span className="font-mono text-xs shrink-0">{fmtDate(u.due_date)}</span>
              </Link>
            ))}
          </div>
          <div className="surface p-6"><p className="eyebrow mb-2 flex items-center gap-2"><Sparkles className="h-3.5 w-3.5" />AI copilot</p><p className="text-sm text-slate-400">Ask for campaign ideas, pitch drafts or negotiation tips.</p>
            <Button size="sm" variant="secondary" className="rounded-full mt-3" asChild><Link to="/app/ai" data-testid="dashboard-ai-link">Open AI Assistant</Link></Button></div>
        </div>
      </div>
    </div>
  );
}
