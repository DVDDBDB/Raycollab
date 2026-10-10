import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Eye, FolderKanban, HeartHandshake, PlusCircle, Bookmark, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { api, fmtDate, range } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { EmptyState, Loader, PageHeader, StatusBadge, Tone } from "@/components/common";

export default function MyCampaigns() {
  const { user } = useAuth();
  const [items, setItems] = useState(null);
  const [tab, setTab] = useState("all");
  useEffect(() => { api.get("/campaigns/mine").then((r) => setItems(r.data)); }, []);
  const shown = (items || []).filter((c) => tab === "all" || c.status === tab);
  return (
    <div data-testid="my-campaigns-page">
      <PageHeader title={user.role === "agency" ? "Managed campaigns" : "My campaigns"} subtitle="Track status, reach and responses."
        actions={<Button className="rounded-full btn-glow" asChild><Link to="/app/campaigns/new" data-testid="new-campaign-btn"><PlusCircle className="h-4 w-4" />New</Link></Button>} />
      <Tabs value={tab} onValueChange={setTab} className="mb-6">
        <TabsList className="flex-wrap h-auto">{["all", "active", "draft", "pending_review", "paused", "closed"].map((t) => <TabsTrigger key={t} value={t} className="capitalize" data-testid={`campaigns-tab-${t}`}>{t.replace("_", " ")}</TabsTrigger>)}</TabsList>
      </Tabs>
      {!items ? <Loader /> : shown.length === 0 ? <EmptyState icon={FolderKanban} title="No campaigns here" action={<Button asChild className="rounded-full"><Link to="/app/campaigns/new">Create one</Link></Button>} /> : (
        <div className="space-y-3">
          {shown.map((c) => (
            <Link key={c.id} to={`/app/campaigns/${c.id}`} className="surface surface-hover p-5 flex flex-col md:flex-row md:items-center gap-4" data-testid={`my-campaign-row-${c.id}`}>
              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2"><p className="font-display font-semibold truncate">{c.title}</p><StatusBadge status={c.status} />
                  <Tone tone="slate">{c.type === "brand_campaign" ? "Campaign" : "Proposal"}</Tone>{c.pending_responses > 0 && <Tone tone="blue">{c.pending_responses} new responses</Tone>}</div>
                <p className="text-sm text-slate-400 mt-1">{range(c.budget_min, c.budget_max, c.currency)} · {(c.target_cities || []).map((x) => x.city).join(", ") || "Any city"} · Deadline {fmtDate(c.deadline)}</p>
              </div>
              <div className="flex gap-5 text-sm text-slate-400 font-mono">
                <span className="flex items-center gap-1.5" title="Unique views"><Eye className="h-4 w-4" />{c.stats?.views || 0}</span>
                <span className="flex items-center gap-1.5" title="Interests"><HeartHandshake className="h-4 w-4" />{c.stats?.interests || 0}</span>
                <span className="flex items-center gap-1.5" title="Invites sent"><Send className="h-4 w-4" />{c.stats?.invites || 0}</span>
                <span className="flex items-center gap-1.5" title="Saves"><Bookmark className="h-4 w-4" />{c.stats?.saves || 0}</span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
