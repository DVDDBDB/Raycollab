import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Building2, UserPlus, Users, UserRound } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api, errMsg, range } from "@/lib/api";
import { EmptyState, Field, Loader, PageHeader, StatCard, StatusBadge, Stars, Tone, UserAvatar } from "@/components/common";

const PERMS = [["manage_campaigns", "Manage campaigns"], ["negotiate", "Negotiate on their behalf"]];

function InviteCard({ onDone }) {
  const [email, setEmail] = useState("");
  const [perms, setPerms] = useState([]);
  const submit = async () => {
    try { await api.post("/agency/links", { email, permissions: ["view", ...perms] }); toast.success("Access request sent"); setEmail(""); setPerms([]); onDone(); } catch (e) { toast.error(errMsg(e)); }
  };
  return (
    <div className="surface p-6 space-y-4" data-testid="agency-invite-card">
      <p className="font-display font-semibold flex items-center gap-2"><UserPlus className="h-4 w-4 text-blue-400" />Add a client or creator</p>
      <Field label="Account email" hint="They must already have a RayCollab brand or creator account and approve the request.">
        <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@company.com" data-testid="agency-invite-email" />
      </Field>
      <div className="space-y-2">{PERMS.map(([k, label]) => (
        <label key={k} className="flex items-center gap-2 text-sm cursor-pointer">
          <Checkbox checked={perms.includes(k)} onCheckedChange={(v) => setPerms(v ? [...perms, k] : perms.filter((p) => p !== k))} data-testid={`agency-perm-${k}`} />{label}
        </label>
      ))}<p className="text-xs text-slate-500">View access is always included.</p></div>
      <Button className="rounded-full btn-glow" onClick={submit} disabled={!email.includes("@")} data-testid="agency-invite-submit">Send request</Button>
    </div>
  );
}

function MemberRow({ m, onRevoke }) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center gap-3 rounded-xl border border-white/5 p-3" data-testid={`agency-member-${m.id}`}>
      <UserAvatar user={m} />
      <div className="flex-1 min-w-0">
        <Link to={`/u/${m.id}`} className="font-medium hover:text-blue-300">{m.name}</Link>
        <div className="flex flex-wrap gap-1.5 mt-1"><Tone tone={m.role === "brand" ? "cyan" : "blue"}>{m.role}</Tone>{m.permissions.map((p) => <Tone key={p}>{p.replace("_", " ")}</Tone>)}</div>
      </div>
      <div className="text-xs text-slate-400 font-mono flex gap-4"><span>{m.campaigns_active} campaigns</span><span>{m.collaborations_active} collabs</span></div>
      <Stars value={m.stats.rating_avg} count={m.stats.review_count} />
      <Button size="sm" variant="ghost" onClick={() => onRevoke(m.link_id)} data-testid={`agency-revoke-${m.id}`}>Revoke</Button>
    </div>
  );
}

export default function Agency() {
  const [ov, setOv] = useState(null);
  const [links, setLinks] = useState([]);
  const load = useCallback(() => {
    api.get("/agency/overview").then((r) => setOv(r.data));
    api.get("/agency/links").then((r) => setLinks(r.data));
  }, []);
  useEffect(() => { load(); }, [load]);
  const revoke = async (lid) => { try { await api.post(`/agency/links/${lid}/respond`, { action: "revoke" }); toast.success("Access revoked"); load(); } catch (e) { toast.error(errMsg(e)); } };
  if (!ov) return <Loader />;
  const brands = ov.members.filter((m) => m.role === "brand");
  const creators = ov.members.filter((m) => m.role === "creator");
  const pending = links.filter((l) => l.status === "pending");
  return (
    <div data-testid="agency-page">
      <PageHeader title="Clients & roster" subtitle="Brands you manage, creators you represent and every campaign across them." />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <StatCard label="Brand clients" value={brands.length} icon={Building2} testid="agency-stat-brands" />
        <StatCard label="Creators" value={creators.length} icon={UserRound} testid="agency-stat-creators" />
        <StatCard label="Pending requests" value={pending.length} icon={UserPlus} testid="agency-stat-pending" />
        <StatCard label="Campaigns" value={ov.campaigns.length} icon={Users} testid="agency-stat-campaigns" />
      </div>
      <div className="grid lg:grid-cols-3 gap-6 items-start">
        <div className="lg:col-span-2 space-y-6">
          <div className="surface p-6 space-y-3" data-testid="agency-members">
            <p className="font-display font-semibold">Active members</p>
            {ov.members.length === 0 ? <p className="text-sm text-slate-500">No linked accounts yet — send an access request.</p> : ov.members.map((m) => <MemberRow key={m.id} m={m} onRevoke={revoke} />)}
          </div>
          <div className="surface overflow-x-auto" data-testid="agency-campaigns">
            {ov.campaigns.length === 0 ? <EmptyState title="No campaigns yet" text="Campaigns from your clients and creators appear here." /> : (
              <Table>
                <TableHeader><TableRow><TableHead>Campaign</TableHead><TableHead>Owner</TableHead><TableHead>Budget</TableHead><TableHead>Status</TableHead></TableRow></TableHeader>
                <TableBody>{ov.campaigns.map((c) => (
                  <TableRow key={c.id}><TableCell><Link to={`/app/campaigns/${c.id}`} className="hover:text-blue-300">{c.title}</Link></TableCell><TableCell>{c.owner?.name}</TableCell>
                    <TableCell className="font-mono text-xs">{range(c.budget_min, c.budget_max, c.currency)}</TableCell><TableCell><StatusBadge status={c.status} /></TableCell></TableRow>
                ))}</TableBody>
              </Table>
            )}
          </div>
        </div>
        <div className="space-y-6">
          <InviteCard onDone={load} />
          {pending.length > 0 && (
            <div className="surface p-6 space-y-2" data-testid="agency-pending">
              <p className="font-display font-semibold">Awaiting approval</p>
              {pending.map((l) => (
                <div key={l.id} className="flex items-center justify-between gap-2 text-sm"><span className="truncate">{l.member?.name}</span>
                  <Button size="sm" variant="ghost" onClick={() => revoke(l.id)} data-testid={`agency-cancel-${l.id}`}>Cancel</Button></div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
