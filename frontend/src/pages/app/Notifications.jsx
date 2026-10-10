import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Bell, CheckCheck, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { api, errMsg, timeAgo } from "@/lib/api";
import { EmptyState, Loader, PageHeader } from "@/components/common";

function Row({ n, onOpen }) {
  const Icon = n.type === "ai_digest" ? Sparkles : Bell;
  return (
    <button type="button" onClick={() => onOpen(n)} data-testid={`notification-${n.id}`}
      className={`surface surface-hover w-full text-left p-4 flex gap-4 items-start ${n.read ? "opacity-70" : "ring-1 ring-blue-500/30"}`}>
      <span className={`h-9 w-9 shrink-0 rounded-xl grid place-items-center ${n.type === "ai_digest" ? "bg-cyan-500/15" : "bg-blue-600/15"}`}>
        <Icon className={`h-4 w-4 ${n.type === "ai_digest" ? "text-cyan-300" : "text-blue-400"}`} />
      </span>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium">{n.title}</p>
        {n.body && <p className="text-sm text-slate-400 mt-0.5">{n.body}</p>}
        <p className="text-[11px] text-slate-500 mt-1">{timeAgo(n.created_at)}</p>
      </div>
      {!n.read && <span className="h-2 w-2 rounded-full bg-blue-500 mt-2 shrink-0" data-testid={`notification-unread-${n.id}`} />}
    </button>
  );
}

export default function Notifications() {
  const navigate = useNavigate();
  const [items, setItems] = useState(null);
  const [filter, setFilter] = useState("all");
  const load = useCallback(() => api.get("/notifications").then((r) => setItems(r.data)), []);
  useEffect(() => { load(); }, [load]);
  const open = async (n) => {
    if (!n.read) await api.post(`/notifications/${n.id}/read`).catch(() => null);
    if (n.link) navigate(n.link); else load();
  };
  const readAll = async () => {
    try { await api.post("/notifications/read-all"); toast.success("All caught up"); load(); } catch (e) { toast.error(errMsg(e)); }
  };
  const shown = (items || []).filter((n) => filter === "all" || !n.read);
  return (
    <div data-testid="notifications-page">
      <PageHeader title="Notifications" subtitle="Invitations, offers, approvals, reviews and platform updates."
        actions={<Button variant="secondary" className="rounded-full" onClick={readAll} data-testid="notifications-read-all"><CheckCheck className="h-4 w-4" />Mark all read</Button>} />
      <Tabs value={filter} onValueChange={setFilter} className="mb-6">
        <TabsList><TabsTrigger value="all" data-testid="notifications-tab-all">All</TabsTrigger><TabsTrigger value="unread" data-testid="notifications-tab-unread">Unread</TabsTrigger></TabsList>
      </Tabs>
      {!items ? <Loader /> : shown.length === 0 ? <EmptyState icon={Bell} title="You're all caught up" /> : (
        <div className="space-y-2">{shown.map((n) => <Row key={n.id} n={n} onOpen={open} />)}</div>
      )}
    </div>
  );
}
