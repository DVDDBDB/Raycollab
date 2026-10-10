import { useCallback, useEffect, useState } from "react";
import { AtSign, BadgeCheck, Building2, UserCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { api, errMsg, timeAgo } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { Field, Loader, PageHeader, StatusBadge, Tone, VerifiedBadge } from "@/components/common";

const TYPES = {
  identity: { label: "Identity check", icon: UserCheck, text: "Confirms the person behind the account.",
    fields: [["full_name", "Full legal name"], ["document_type", "Document type (e.g. passport, national ID)"], ["document_reference", "Last 4 characters of the document number"], ["country", "Issuing country"]] },
  business: { label: "Business check", icon: Building2, text: "Confirms a registered business or agency.",
    fields: [["business_name", "Registered business name"], ["registration_number", "Registration number"], ["tax_id", "Tax ID (optional)"], ["website", "Website"], ["country", "Country of registration"]] },
  social: { label: "Social account check", icon: AtSign, text: "Confirms you own a connected social account.", fields: [["profile_url", "Profile URL"]] },
};
const FOR_ROLE = { creator: ["identity", "social"], brand: ["identity", "business"], agency: ["business", "identity"] };

function CheckForm({ type, user, status, required, onDone }) {
  const t = TYPES[type];
  const [f, setF] = useState({});
  const socials = user.profile?.social_accounts || [];
  const locked = status === "pending" || status === "approved";
  const submit = async () => {
    try { await api.post("/verification/requests", { type, details: f }); toast.success("Submitted for review"); setF({}); onDone(); } catch (e) { toast.error(errMsg(e)); }
  };
  return (
    <div className="surface p-6 space-y-4" data-testid={`verification-card-${type}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex gap-3"><span className="h-10 w-10 rounded-xl bg-blue-600/15 grid place-items-center shrink-0"><t.icon className="h-5 w-5 text-blue-400" /></span>
          <div><p className="font-display font-semibold">{t.label}</p><p className="text-xs text-slate-400">{t.text}</p></div></div>
        <div className="flex flex-col items-end gap-1">{required && <Tone tone="cyan">Required</Tone>}<StatusBadge status={status || "not submitted"} testid={`verification-status-${type}`} /></div>
      </div>
      {!locked && <>
        {type === "social" && (
          <Field label="Social account">
            <Select value={f.social_account_id || ""} onValueChange={(v) => setF({ ...f, social_account_id: v })}>
              <SelectTrigger data-testid="verification-social-select"><SelectValue placeholder={socials.length ? "Choose an account" : "Add a social account first"} /></SelectTrigger>
              <SelectContent>{socials.map((s) => <SelectItem key={s.id} value={s.id}>{s.platform} · @{s.handle}</SelectItem>)}</SelectContent>
            </Select>
          </Field>
        )}
        {t.fields.map(([k, label]) => <Field key={k} label={label}><Input value={f[k] || ""} onChange={(e) => setF({ ...f, [k]: e.target.value })} data-testid={`verification-${type}-${k}`} /></Field>)}
        <Field label="Notes for the reviewer"><Textarea rows={2} value={f.notes || ""} onChange={(e) => setF({ ...f, notes: e.target.value })} data-testid={`verification-${type}-notes`} /></Field>
        <Button className="rounded-full btn-glow" onClick={submit} disabled={!Object.values(f).some((v) => v?.trim())} data-testid={`verification-submit-${type}`}>Submit for review</Button>
      </>}
    </div>
  );
}

export default function Verification() {
  const { user } = useAuth();
  const [d, setD] = useState(null);
  const load = useCallback(() => api.get("/verification/mine").then((r) => setD(r.data)), []);
  useEffect(() => { load(); }, [load]);
  if (!d) return <Loader />;
  return (
    <div data-testid="verification-page">
      <PageHeader title="Verification" subtitle="Verified badges are earned after a RayCollab admin reviews the required checks. Never share full document numbers."
        actions={d.verified ? <VerifiedBadge role={user.role} testid="verification-verified-badge" /> : <Tone tone="slate" testid="verification-not-verified"><BadgeCheck className="h-3.5 w-3.5" />Not verified yet</Tone>} />
      <div className="grid lg:grid-cols-2 gap-6 items-start">
        {(FOR_ROLE[user.role] || []).map((t) => <CheckForm key={t} type={t} user={user} status={d.status?.[t]} required={d.required.includes(t)} onDone={load} />)}
      </div>
      {d.requests.length > 0 && (
        <div className="mt-8">
          <p className="eyebrow mb-3">Request history</p>
          <div className="space-y-2">{d.requests.map((r) => (
            <div key={r.id} className="surface p-4 flex flex-wrap items-center gap-3 text-sm" data-testid={`verification-request-${r.id}`}>
              <span className="capitalize font-medium">{r.type}</span><StatusBadge status={r.status} /><span className="text-xs text-slate-500">{timeAgo(r.created_at)}</span>
              {r.notes && <span className="text-xs text-slate-400 w-full">Reviewer note: {r.notes}</span>}
            </div>
          ))}</div>
        </div>
      )}
    </div>
  );
}
