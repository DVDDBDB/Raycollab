import { useCallback, useEffect, useState } from "react";
import { KeyRound, ShieldAlert, Eye, Users, Trash2, Flag } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { api, errMsg, timeAgo } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { Field, PageHeader, StatusBadge, Tone } from "@/components/common";

const Card = ({ icon: Icon, title, children, testid }) => (
  <section className="surface p-6 space-y-4" data-testid={testid}>
    <p className="font-display font-semibold flex items-center gap-2"><Icon className="h-4 w-4 text-blue-400" />{title}</p>
    {children}
  </section>
);

function PasswordCard({ user }) {
  const [f, setF] = useState({ current_password: "", new_password: "" });
  const submit = async () => {
    try { await api.post("/auth/change-password", f); toast.success("Password updated"); setF({ current_password: "", new_password: "" }); } catch (e) { toast.error(errMsg(e)); }
  };
  return (
    <Card icon={KeyRound} title="Password" testid="settings-password-card">
      <p className="text-sm text-slate-400">Signed in as <span className="text-slate-200">{user.email}</span></p>
      {user.auth_provider === "google" ? <p className="text-sm text-slate-400">You sign in with Google — manage your password in your Google account.</p> : <>
        <Field label="Current password"><Input type="password" value={f.current_password} onChange={(e) => setF({ ...f, current_password: e.target.value })} data-testid="settings-current-password" /></Field>
        <Field label="New password" hint="At least 8 characters"><Input type="password" value={f.new_password} onChange={(e) => setF({ ...f, new_password: e.target.value })} data-testid="settings-new-password" /></Field>
        <Button className="rounded-full" onClick={submit} disabled={!f.current_password || f.new_password.length < 8} data-testid="settings-change-password-btn">Update password</Button>
      </>}
    </Card>
  );
}

const PRIVACY = [
  ["profile_public", "Public profile", "Show your profile in discovery and on public pages."],
  ["show_city", "Show my city", "When off, only your country is shown to others."],
  ["location_detection", "Allow location detection", "Lets RayCollab suggest your city from your browser location (asks permission)."],
];

function PrivacyCard({ user, setUser }) {
  const priv = user.privacy || {};
  const toggle = async (k, v) => {
    try { const { data } = await api.put("/me/profile", { privacy: { [k]: v } }); setUser(data.user); toast.success("Privacy updated"); } catch (e) { toast.error(errMsg(e)); }
  };
  return (
    <Card icon={Eye} title="Privacy" testid="settings-privacy-card">
      {PRIVACY.map(([k, label, hint]) => (
        <div key={k} className="flex items-start justify-between gap-4">
          <div><p className="text-sm">{label}</p><p className="text-xs text-slate-500">{hint}</p></div>
          <Switch checked={priv[k] ?? k !== "location_detection"} onCheckedChange={(v) => toggle(k, v)} data-testid={`privacy-${k}`} />
        </div>
      ))}
    </Card>
  );
}

function AgencyAccessCard() {
  const [links, setLinks] = useState(null);
  const load = useCallback(() => api.get("/agency/links").then((r) => setLinks(r.data)), []);
  useEffect(() => { load(); }, [load]);
  const respond = async (id, action) => { try { await api.post(`/agency/links/${id}/respond`, { action }); toast.success("Updated"); load(); } catch (e) { toast.error(errMsg(e)); } };
  return (
    <Card icon={Users} title="Agency access" testid="settings-agency-card">
      {!links?.length ? <p className="text-sm text-slate-500">No agency has requested access to your account.</p> : links.map((l) => (
        <div key={l.id} className="flex flex-col sm:flex-row sm:items-center gap-3 rounded-xl border border-white/5 p-3" data-testid={`agency-link-${l.id}`}>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium">{l.agency?.name || l.agency_name}</p>
            <div className="flex flex-wrap gap-1.5 mt-1">{l.permissions.map((p) => <Tone key={p} tone="blue">{p.replace("_", " ")}</Tone>)}<StatusBadge status={l.status} /></div>
          </div>
          <div className="flex gap-2">
            {l.status === "pending" && <><Button size="sm" className="rounded-full" onClick={() => respond(l.id, "accept")} data-testid={`agency-link-accept-${l.id}`}>Accept</Button>
              <Button size="sm" variant="ghost" onClick={() => respond(l.id, "decline")} data-testid={`agency-link-decline-${l.id}`}>Decline</Button></>}
            {l.status === "active" && <Button size="sm" variant="ghost" onClick={() => respond(l.id, "revoke")} data-testid={`agency-link-revoke-${l.id}`}>Revoke</Button>}
          </div>
        </div>
      ))}
    </Card>
  );
}

function AppealDialog({ flag, onClose, onDone }) {
  const [reason, setReason] = useState("");
  const submit = async () => { try { await api.post("/appeals", { flag_id: flag.id, reason }); toast.success("Appeal submitted"); onDone(); onClose(); } catch (e) { toast.error(errMsg(e)); } };
  return (
    <Dialog open={!!flag} onOpenChange={(o) => !o && onClose()}>
      <DialogContent data-testid="appeal-dialog">
        <DialogHeader><DialogTitle>Appeal this safety action</DialogTitle></DialogHeader>
        <Field label="Why should this be reviewed?" hint="At least 10 characters"><Textarea rows={4} value={reason} onChange={(e) => setReason(e.target.value)} data-testid="appeal-reason-input" /></Field>
        <DialogFooter><Button onClick={submit} disabled={reason.trim().length < 10} data-testid="appeal-submit-btn">Submit appeal</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function SafetyCard() {
  const [flags, setFlags] = useState(null);
  const [appeal, setAppeal] = useState(null);
  const load = useCallback(() => api.get("/me/flags").then((r) => setFlags(r.data)), []);
  useEffect(() => { load(); }, [load]);
  return (
    <Card icon={ShieldAlert} title="Safety & appeals" testid="settings-safety-card">
      <p className="text-xs text-slate-500">Before an agreement, RayCollab hides contact details and payment links shared in messages. You can appeal any action here.</p>
      {!flags?.length ? <p className="text-sm text-slate-500">No safety actions on your account.</p> : flags.map((f) => (
        <div key={f.id} className="flex flex-col sm:flex-row sm:items-center gap-3 rounded-xl border border-white/5 p-3" data-testid={`my-flag-${f.id}`}>
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2"><Flag className="h-3.5 w-3.5 text-amber-300" /><span className="text-sm capitalize">{f.type.replace(/_/g, " ")}</span><StatusBadge status={f.status} /></div>
            <p className="text-xs text-slate-500 mt-1">{(f.detected || []).join(", ")} · {timeAgo(f.created_at)}</p>
          </div>
          {f.appeal ? <StatusBadge status={f.appeal.status} testid={`my-flag-appeal-status-${f.id}`} />
            : ["open", "confirmed", "masked"].includes(f.status) && <Button size="sm" variant="secondary" className="rounded-full" onClick={() => setAppeal(f)} data-testid={`appeal-btn-${f.id}`}>Appeal</Button>}
        </div>
      ))}
      <AppealDialog flag={appeal} onClose={() => setAppeal(null)} onDone={load} />
    </Card>
  );
}

function DangerCard() {
  const remove = async () => { try { const { data } = await api.delete("/me/account"); toast.success(data.message); } catch (e) { toast.error(errMsg(e)); } };
  return (
    <Card icon={Trash2} title="Delete account" testid="settings-danger-card">
      <p className="text-sm text-slate-400">Your profile is hidden immediately and an administrator processes the deletion request.</p>
      <AlertDialog>
        <AlertDialogTrigger asChild><Button variant="destructive" className="rounded-full" data-testid="settings-delete-account-btn">Request deletion</Button></AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>Request account deletion?</AlertDialogTitle>
            <AlertDialogDescription>Your profile will be hidden from discovery right away. Active collaborations should be completed or resolved first.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel data-testid="delete-account-cancel">Cancel</AlertDialogCancel><AlertDialogAction onClick={remove} data-testid="delete-account-confirm">Request deletion</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}

export default function Settings() {
  const { user, setUser } = useAuth();
  return (
    <div data-testid="settings-page">
      <PageHeader title="Settings" subtitle="Account security, privacy, agency access and safety." />
      <div className="grid lg:grid-cols-2 gap-6 items-start">
        <div className="space-y-6"><PasswordCard user={user} /><PrivacyCard user={user} setUser={setUser} /></div>
        <div className="space-y-6">{user.role !== "agency" && <AgencyAccessCard />}<SafetyCard /><DangerCard /></div>
      </div>
    </div>
  );
}
