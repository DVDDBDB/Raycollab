import { useEffect, useState } from "react";
import { Plus, Save, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { api, errMsg, CURRENCIES } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { AIButton, AINote, ChipSelect, Field, ListInput, Loader, PageHeader, Tone } from "@/components/common";
import { CityPicker, MultiCityPicker } from "@/components/CityPicker";

function RangeInput({ label, value = {}, onChange, testid }) {
  return (
    <div className="grid grid-cols-3 gap-3">
      <Field label={`${label} from`}><Input type="number" min="0" value={value.min ?? ""} onChange={(e) => onChange({ ...value, min: e.target.value })} data-testid={`${testid}-min`} /></Field>
      <Field label="to"><Input type="number" min="0" value={value.max ?? ""} onChange={(e) => onChange({ ...value, max: e.target.value })} data-testid={`${testid}-max`} /></Field>
      <Field label="Currency"><Select value={value.currency || "USD"} onValueChange={(v) => onChange({ ...value, currency: v })}><SelectTrigger data-testid={`${testid}-currency`}><SelectValue /></SelectTrigger><SelectContent>{CURRENCIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent></Select></Field>
    </div>
  );
}

function AudienceInput({ value = [], onChange }) {
  const [c, setC] = useState("");
  const [pct, setPct] = useState("");
  return (
    <div className="space-y-2" data-testid="audience-input">
      <div className="flex gap-2">
        <Input placeholder="Country" value={c} onChange={(e) => setC(e.target.value)} data-testid="audience-country-input" />
        <Input placeholder="%" type="number" className="w-24" value={pct} onChange={(e) => setPct(e.target.value)} data-testid="audience-pct-input" />
        <Button type="button" size="icon" variant="secondary" onClick={() => { if (c) { onChange([...value, { country: c, pct: Number(pct) || 0 }]); setC(""); setPct(""); } }} data-testid="audience-add-btn"><Plus className="h-4 w-4" /></Button>
      </div>
      <div className="flex flex-wrap gap-2">{value.map((a, i) => <span key={i} className="inline-flex items-center gap-1 rounded-full bg-white/5 px-3 py-1 text-xs">{a.country} · {a.pct}%<button type="button" onClick={() => onChange(value.filter((_, j) => j !== i))}><X className="h-3 w-3" /></button></span>)}</div>
    </div>
  );
}

function AIPanel({ role, form, setForm }) {
  const [busy, setBusy] = useState(false);
  const [sugg, setSugg] = useState(null);
  const [site, setSite] = useState(form.profile.website || "");
  const run = async () => {
    setBusy(true);
    try {
      const { data } = role === "creator" ? await api.post("/ai/onboarding/creator") : await api.post("/ai/onboarding/brand", { website: site, company_name: form.profile.company_name });
      setSugg(data.suggestions);
    } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  };
  const apply = (k, v) => setForm((f) => ({ ...f, profile: { ...f.profile, [k]: v } }));
  return (
    <div className="surface p-6 space-y-4 border-cyan-500/20" data-testid="profile-ai-panel">
      <p className="font-display font-semibold">AI profile assistant</p>
      {role !== "creator" && <Input value={site} onChange={(e) => setSite(e.target.value)} placeholder="yourbrand.com" data-testid="profile-ai-website-input" />}
      <AIButton loading={busy} onClick={run} data-testid="profile-ai-run-btn">{role === "creator" ? "Suggest improvements" : "Suggest from my website"}</AIButton>
      {sugg && (
        <div className="space-y-3 text-sm">
          {["headline", "bio", "industry"].filter((k) => sugg[k]).map((k) => (
            <div key={k} className="rounded-xl bg-white/[0.03] p-3">
              <p className="text-xs uppercase text-slate-500">{k}</p><p className="mt-1">{sugg[k]}</p>
              <Button size="sm" variant="ghost" className="mt-1 h-7 text-cyan-300" onClick={() => apply(k, sugg[k])} data-testid={`apply-ai-${k}`}>Apply</Button>
            </div>
          ))}
          {sugg.categories?.length > 0 && <div className="rounded-xl bg-white/[0.03] p-3"><p className="text-xs uppercase text-slate-500">Categories</p><p className="mt-1">{sugg.categories.join(", ")}</p>
            <Button size="sm" variant="ghost" className="mt-1 h-7 text-cyan-300" onClick={() => apply("categories", sugg.categories.slice(0, 5))} data-testid="apply-ai-categories">Apply</Button></div>}
          {(sugg.tips || sugg.missing_items || sugg.campaign_ideas || []).length > 0 && <ul className="space-y-1 text-slate-400">{[...(sugg.missing_items || []), ...(sugg.tips || []), ...(sugg.campaign_ideas || [])].map((t) => <li key={t}>• {t}</li>)}</ul>}
          <AINote />
        </div>
      )}
    </div>
  );
}

export default function ProfileEdit() {
  const { user, setUser, config } = useAuth();
  const [form, setForm] = useState(null);
  const [comp, setComp] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    api.get("/me/profile").then(({ data }) => {
      const u = data.user;
      setForm({ name: u.name, picture: u.picture || "", location: u.location, languages: u.languages || [], timezone: u.timezone || "", profile: { ...(u.profile || {}) }, privacy: u.privacy || {} });
      setComp(data.completeness);
    });
  }, []);
  if (!form) return <Loader />;
  const role = user.role;
  const p = form.profile;
  const setP = (k, v) => setForm({ ...form, profile: { ...p, [k]: v } });
  const save = async () => {
    setBusy(true);
    try {
      const { social_accounts, portfolio, total_followers, ...profile } = p;
      const { data } = await api.put("/me/profile", { ...form, profile });
      setUser(data.user);
      setComp(data.completeness);
      toast.success("Profile saved");
    } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  };
  return (
    <div data-testid="profile-edit-page">
      <PageHeader title={role === "agency" ? "Agency profile" : "Profile"} subtitle="This is what brands and creators see on your public profile."
        actions={<Button className="rounded-full btn-glow" onClick={save} disabled={busy} data-testid="profile-save-btn"><Save className="h-4 w-4" />Save changes</Button>} />
      <div className="grid lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <div className="surface p-6 grid sm:grid-cols-2 gap-4">
            <Field label="Display name"><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} data-testid="profile-name-input" /></Field>
            <Field label="Profile photo / logo URL"><Input value={form.picture} onChange={(e) => setForm({ ...form, picture: e.target.value })} placeholder="https://…" data-testid="profile-picture-input" /></Field>
            {role !== "creator" && <Field label={role === "agency" ? "Agency name" : "Company name"}><Input value={p.company_name || ""} onChange={(e) => setP("company_name", e.target.value)} data-testid="profile-company-input" /></Field>}
            <Field label="Website"><Input value={p.website || ""} onChange={(e) => setP("website", e.target.value)} data-testid="profile-website-input" /></Field>
            <Field label="Headline" className="sm:col-span-2"><Input value={p.headline || ""} onChange={(e) => setP("headline", e.target.value)} data-testid="profile-headline-input" /></Field>
            <Field label="About" className="sm:col-span-2"><Textarea rows={5} value={p.bio || ""} onChange={(e) => setP("bio", e.target.value)} data-testid="profile-bio-input" /></Field>
            {role === "brand" && <>
              <Field label="Industry"><Input value={p.industry || ""} onChange={(e) => setP("industry", e.target.value)} data-testid="profile-industry-input" /></Field>
              <Field label="Company size"><Input value={p.company_size || ""} onChange={(e) => setP("company_size", e.target.value)} placeholder="e.g. 11-50" data-testid="profile-size-input" /></Field>
            </>}
          </div>
          {role !== "agency" && <div className="surface p-6 space-y-4"><Field label="Categories"><ChipSelect options={config?.categories || []} value={p.categories || []} onChange={(v) => setP("categories", v)} max={6} testid="profile-categories" /></Field>
            {role === "creator" && <RangeInput label="Rate" value={p.rate_card} onChange={(v) => setP("rate_card", v)} testid="profile-rate" />}
            {role === "brand" && <RangeInput label="Budget" value={p.budget_range} onChange={(v) => setP("budget_range", v)} testid="profile-budget" />}
          </div>}
          <div className="surface p-6 space-y-4">
            <p className="font-display font-semibold">Location & languages</p>
            <Field label="Base city"><CityPicker value={form.location} onChange={(v) => setForm({ ...form, location: v })} allowDetect testid="profile-city-picker" /></Field>
            <div className="grid sm:grid-cols-2 gap-4">
              <Field label="Languages (comma separated)"><Input value={form.languages.join(", ")} onChange={(e) => setForm({ ...form, languages: e.target.value.split(",").map((x) => x.trim()).filter(Boolean) })} data-testid="profile-languages-input" /></Field>
              <Field label="Time zone"><Input value={form.timezone} onChange={(e) => setForm({ ...form, timezone: e.target.value })} data-testid="profile-timezone-input" /></Field>
            </div>
            {role === "creator" && <>
              <div className="flex flex-wrap gap-6">
                <label className="flex items-center gap-2 text-sm"><Switch checked={!!p.remote_available} onCheckedChange={(v) => setP("remote_available", v)} data-testid="profile-remote-switch" />Remote collaborations</label>
                <label className="flex items-center gap-2 text-sm"><Switch checked={!!p.travel_available} onCheckedChange={(v) => setP("travel_available", v)} data-testid="profile-travel-switch" />Available to travel</label>
              </div>
              <Field label="Service cities"><MultiCityPicker value={p.service_cities || []} onChange={(v) => setP("service_cities", v)} testid="profile-service-cities" /></Field>
              <Field label="Preferred working locations"><ListInput value={p.preferred_locations || []} onChange={(v) => setP("preferred_locations", v)} placeholder="e.g. Goa beaches, Studio in Bandra" testid="profile-preferred-locations" /></Field>
            </>}
            {role === "brand" && <Field label="Branch cities"><MultiCityPicker value={p.branches || []} onChange={(v) => setP("branches", v)} testid="profile-branches" /></Field>}
          </div>
          {role === "creator" && (
            <div className="surface p-6 space-y-4">
              <p className="font-display font-semibold">Audience location <Tone tone="slate">self-reported</Tone></p>
              <p className="text-xs text-slate-500">Where your followers are — separate from where you are based.</p>
              <AudienceInput value={p.audience_locations || []} onChange={(v) => setP("audience_locations", v)} />
              <Field label="Audience notes"><Textarea rows={2} value={p.audience_note || ""} onChange={(e) => setP("audience_note", e.target.value)} data-testid="profile-audience-note" /></Field>
            </div>
          )}
        </div>
        <div className="space-y-6">
          {comp && <div className="surface p-6 space-y-3" data-testid="profile-completeness"><div className="flex justify-between"><p className="font-display font-semibold">Profile strength</p><span className="font-mono">{comp.percent}%</span></div><Progress value={comp.percent} />
            {comp.missing.length > 0 && <p className="text-xs text-slate-400">Missing: {comp.missing.join(", ")}</p>}</div>}
          {role !== "agency" && <AIPanel role={role} form={form} setForm={setForm} />}
        </div>
      </div>
    </div>
  );
}
