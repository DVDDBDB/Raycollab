import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Bookmark, MapPin, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api, compact, errMsg } from "@/lib/api";
import { EmptyState, Loader, PageHeader, Tone, UserAvatar, VerifiedBadge } from "@/components/common";

function Member({ m, onRemove }) {
  const p = m.profile || {};
  return (
    <div className="flex flex-col sm:flex-row sm:items-center gap-3 rounded-xl border border-white/5 p-3" data-testid={`shortlist-member-${m.id}`}>
      <UserAvatar user={m} />
      <div className="flex-1 min-w-0">
        <div className="flex flex-wrap items-center gap-2"><Link to={`/u/${m.id}`} className="font-medium hover:text-blue-300">{m.name}</Link>{m.verified && <VerifiedBadge role={m.role} />}</div>
        <p className="text-xs text-slate-400 flex items-center gap-1"><MapPin className="h-3 w-3" />{m.location?.city || m.location?.country || "—"} · {compact(p.total_followers)} followers*</p>
        <div className="flex flex-wrap gap-1 mt-1">{(p.categories || []).slice(0, 3).map((c) => <Tone key={c} tone="blue">{c}</Tone>)}</div>
      </div>
      <div className="flex gap-2">
        <Button size="sm" variant="secondary" className="rounded-full" asChild><Link to={`/u/${m.id}`} data-testid={`shortlist-view-${m.id}`}>View</Link></Button>
        <Button size="sm" variant="ghost" onClick={onRemove} data-testid={`shortlist-remove-${m.id}`}><X className="h-4 w-4" />Remove</Button>
      </div>
    </div>
  );
}

export default function Shortlists() {
  const [lists, setLists] = useState(null);
  const [name, setName] = useState("");
  const load = useCallback(() => api.get("/shortlists").then((r) => setLists(r.data)), []);
  useEffect(() => { load(); }, [load]);
  const create = async () => {
    try { await api.post("/shortlists", { name }); setName(""); toast.success("Shortlist created"); load(); } catch (e) { toast.error(errMsg(e)); }
  };
  const removeMember = async (sid, uid) => { await api.delete(`/shortlists/${sid}/items/${uid}`); load(); };
  const removeList = async (sid) => { await api.delete(`/shortlists/${sid}`); toast.success("Shortlist deleted"); load(); };
  return (
    <div data-testid="shortlists-page">
      <PageHeader title="Shortlists" subtitle="Save creators while you discover, then compare and invite them later." />
      <div className="surface p-4 mb-6 flex flex-col sm:flex-row gap-2 max-w-xl">
        <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="New shortlist name, e.g. Mumbai food creators" data-testid="shortlist-name-input"
          onKeyDown={(e) => { if (e.key === "Enter" && name.trim()) create(); }} />
        <Button className="rounded-full btn-glow" onClick={create} disabled={!name.trim()} data-testid="shortlist-create-btn"><Plus className="h-4 w-4" />Create</Button>
      </div>
      {!lists ? <Loader /> : lists.length === 0 ? (
        <EmptyState icon={Bookmark} title="No shortlists yet" text="Use the bookmark button on any creator card to save them here."
          action={<Button variant="secondary" className="rounded-full" asChild><Link to="/app/discover/creators" data-testid="shortlists-discover-link">Discover creators</Link></Button>} />
      ) : (
        <div className="space-y-6">{lists.map((sl) => (
          <div key={sl.id} className="surface p-6 space-y-3" data-testid={`shortlist-${sl.id}`}>
            <div className="flex items-center justify-between gap-3">
              <p className="font-display text-lg font-semibold">{sl.name} <span className="text-sm text-slate-500 font-mono">({sl.members.length})</span></p>
              <Button size="sm" variant="ghost" className="text-red-300" onClick={() => removeList(sl.id)} data-testid={`shortlist-delete-${sl.id}`}><Trash2 className="h-4 w-4" />Delete</Button>
            </div>
            {sl.members.length === 0 ? <p className="text-sm text-slate-500">Empty — add creators from Discover.</p>
              : sl.members.map((m) => <Member key={m.id} m={m} onRemove={() => removeMember(sl.id, m.id)} />)}
          </div>
        ))}</div>
      )}
    </div>
  );
}
