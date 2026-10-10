import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { MessageSquareQuote, PenLine, Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { api, timeAgo } from "@/lib/api";
import { EmptyState, Loader, PageHeader, StatCard, StatusBadge, UserAvatar } from "@/components/common";

export const StarRow = ({ n }) => (
  <span className="inline-flex gap-0.5" aria-label={`${n} stars`}>
    {[1, 2, 3, 4, 5].map((i) => <Star key={i} className={`h-3.5 w-3.5 ${i <= n ? "fill-amber-400 text-amber-400" : "text-slate-600"}`} />)}
  </span>
);

function ReviewRow({ r, person, given }) {
  return (
    <div className="surface p-5 flex gap-4" data-testid={`review-row-${r.id}`}>
      <UserAvatar user={person} />
      <div className="flex-1 min-w-0 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <Link to={`/u/${person?.id}`} className="font-medium hover:text-blue-300">{person?.name || "User"}</Link>
          <StarRow n={r.rating} />
          {given && <StatusBadge status={r.status} />}
        </div>
        <p className="text-xs text-slate-500">{r.campaign_title} · {timeAgo(r.created_at)}</p>
        {r.text && <p className="text-sm text-slate-300 whitespace-pre-line">{r.text}</p>}
      </div>
    </div>
  );
}

function ToWrite({ items }) {
  if (!items.length) return null;
  return (
    <div className="surface p-6 mb-8 ring-1 ring-amber-500/30" data-testid="reviews-to-write">
      <p className="font-display font-semibold mb-3 flex items-center gap-2"><PenLine className="h-4 w-4 text-amber-300" />Waiting for your review</p>
      <div className="space-y-2">
        {items.map((c) => (
          <div key={c.id} className="flex items-center justify-between gap-3 text-sm border-b border-white/5 last:border-0 pb-2 last:pb-0">
            <span className="truncate">{c.title}</span>
            <Button size="sm" variant="secondary" className="rounded-full shrink-0" asChild><Link to={`/app/collaborations/${c.id}`} data-testid={`write-review-${c.id}`}>Write review</Link></Button>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function Reviews() {
  const [d, setD] = useState(null);
  const [tab, setTab] = useState("received");
  useEffect(() => { api.get("/reviews/mine").then((r) => setD(r.data)); }, []);
  if (!d) return <Loader />;
  const avg = d.received.length ? (d.received.reduce((s, r) => s + r.rating, 0) / d.received.length).toFixed(1) : "—";
  const list = tab === "received" ? d.received : d.given;
  return (
    <div data-testid="reviews-page">
      <PageHeader title="Reviews" subtitle="Mutual reviews unlock only after a collaboration is completed on RayCollab." />
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-4 mb-8">
        <StatCard label="Average rating" value={avg} icon={Star} testid="reviews-avg" accent />
        <StatCard label="Reviews received" value={d.received.length} icon={MessageSquareQuote} testid="reviews-received-count" />
        <StatCard label="Awaiting your review" value={d.to_review.length} icon={PenLine} testid="reviews-to-write-count" />
      </div>
      <ToWrite items={d.to_review} />
      <Tabs value={tab} onValueChange={setTab} className="mb-6">
        <TabsList>
          <TabsTrigger value="received" data-testid="reviews-tab-received">Received ({d.received.length})</TabsTrigger>
          <TabsTrigger value="given" data-testid="reviews-tab-given">Given ({d.given.length})</TabsTrigger>
        </TabsList>
      </Tabs>
      {list.length === 0 ? <EmptyState icon={Star} title="No reviews yet" text="Complete a collaboration to exchange reviews." /> : (
        <div className="space-y-3">{list.map((r) => <ReviewRow key={r.id} r={r} person={tab === "received" ? r.reviewer : r.reviewee} given={tab === "given"} />)}</div>
      )}
    </div>
  );
}
