import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Building2, Layers, UserRound, ArrowRight, ArrowLeft, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { api, errMsg, CURRENCIES } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { AIButton, AINote, ChipSelect, Field, Logo } from "@/components/common";
import { CityPicker, MultiCityPicker } from "@/components/CityPicker";

const ROLES = [["brand", "Brand", Building2], ["creator", "Creator", UserRound], ["agency", "Agency", Layers]];
const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;

function BrandAI({ form, setForm }) {
  const [site, setSite] = useState(form.profile.website || "");
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    try {
      const { data } = await api.post("/ai/onboarding/brand", { website: site, company_name: form.profile.company_name, consent_public_fetch: true });
      const s = data.suggestions;
      setForm((f) => ({ ...f, profile: { ...f.profile, website: data.source, company_name: s.company_name || f.profile.company_name, headline: s.headline, bio: s.bio, industry: s.industry, categories: (s.categories || []).slice(0, 5) } }));
      toast.success(data.fetched ? "Filled from your public website — please review" : "Couldn't read the site; suggestions are based on the name only");
    } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  };
  return (
    <div className="surface p-4 space-y-3 border-cyan-500/20">
      <Field label="Company website" hint="With your approval, AI reads your public homepage to suggest profile details.">
        <div className="flex gap-2"><Input value={site} onChange={(e) => setSite(e.target.value)} placeholder="yourbrand.com" data-testid="onboarding-website-input" />
          <AIButton loading={busy} onClick={run} disabled={!site} data-testid="onboarding-ai-autofill-btn">Autofill</AIButton></div>
      </Field>
      <AINote />
    </div>
  );
}

export default function Onboarding() {
  const { user, setUser, config } = useAuth();
  const navigate = useNavigate();
  const [step, setStep] = useState(user.role ? 1 : 0);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    role: user.role, name: user.name, location: user.location, languages: user.languages?.length ? user.languages : ["English"],
    timezone: user.timezone || tz, profile: { categories: [], rate_card: { currency: "USD" }, budget_range: { currency: "USD" }, remote_available: true, travel_available: false, service_cities: [], ...(user.profile || {}) },
  });
  const role = form.role;
  const setP = (k, v) => setForm((f) => ({ ...f, profile: { ...f.profile, [k]: v } }));

  const finish = async () => {
    setBusy(true);
    try {
      const { data } = await api.post("/onboarding", form);
      setUser(data);
      toast.success("Welcome to RayCollab!");
      navigate("/app", { replace: true });
    } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  };

  const steps = [
    <div key="r" className="space-y-4">
      <p className="text-slate-400">How will you use RayCollab?</p>
      <div className="grid sm:grid-cols-3 gap-3">
        {ROLES.map(([k, l, Icon]) => (
          <button key={k} type="button" onClick={() => setForm({ ...form, role: k })} data-testid={`onboarding-role-${k}`}
            className={`rounded-2xl border p-5 text-left transition-colors ${role === k ? "border-blue-500 bg-blue-600/15" : "border-white/10 hover:border-white/25"}`}>
            <Icon className="h-5 w-5 text-blue-400" /><p className="font-display font-semibold mt-3">{l}</p>
          </button>
        ))}
      </div>
    </div>,
    <div key="l" className="space-y-5">
      <Field label="Your city" hint="Used for same-city and nearby matching. You can hide your city on your public profile later.">
        <CityPicker value={form.location} onChange={(v) => setForm({ ...form, location: v })} allowDetect testid="onboarding-city-picker" />
      </Field>
      <div className="grid sm:grid-cols-2 gap-4">
        <Field label="Languages (comma separated)"><Input value={form.languages.join(", ")} onChange={(e) => setForm({ ...form, languages: e.target.value.split(",").map((x) => x.trim()).filter(Boolean) })} data-testid="onboarding-languages-input" /></Field>
        <Field label="Time zone"><Input value={form.timezone} onChange={(e) => setForm({ ...form, timezone: e.target.value })} data-testid="onboarding-timezone-input" /></Field>
      </div>
      {role === "creator" && (
        <div className="surface p-5 space-y-4">
          <div className="flex items-center justify-between"><span className="text-sm">Available for remote collaborations</span><Switch checked={!!form.profile.remote_available} onCheckedChange={(v) => setP("remote_available", v)} data-testid="onboarding-remote-switch" /></div>
          <div className="flex items-center justify-between"><span className="text-sm">Available to travel</span><Switch checked={!!form.profile.travel_available} onCheckedChange={(v) => setP("travel_available", v)} data-testid="onboarding-travel-switch" /></div>
          <Field label="Other cities you work in"><MultiCityPicker value={form.profile.service_cities} onChange={(v) => setP("service_cities", v)} testid="onboarding-service-cities" /></Field>
        </div>
      )}
      {role === "brand" && <Field label="Branch cities (optional)"><MultiCityPicker value={form.profile.branches || []} onChange={(v) => setP("branches", v)} testid="onboarding-branches" /></Field>}
    </div>,
    <div key="p" className="space-y-5">
      {role !== "creator" && <Field label={role === "agency" ? "Agency name" : "Company name"}><Input value={form.profile.company_name || ""} onChange={(e) => setP("company_name", e.target.value)} data-testid="onboarding-company-input" /></Field>}
      {role === "brand" && <BrandAI form={form} setForm={setForm} />}
      <Field label="Headline"><Input value={form.profile.headline || ""} onChange={(e) => setP("headline", e.target.value)} placeholder={role === "creator" ? "Food & travel creator from Mumbai" : "What you do in one line"} data-testid="onboarding-headline-input" /></Field>
      <Field label="About"><Textarea rows={3} value={form.profile.bio || ""} onChange={(e) => setP("bio", e.target.value)} data-testid="onboarding-bio-input" /></Field>
      {role === "brand" && <Field label="Industry"><Input value={form.profile.industry || ""} onChange={(e) => setP("industry", e.target.value)} data-testid="onboarding-industry-input" /></Field>}
      {role !== "agency" && <Field label="Categories"><ChipSelect options={config?.categories || []} value={form.profile.categories} onChange={(v) => setP("categories", v)} max={5} testid="onboarding-categories" /></Field>}
      {role !== "agency" && (
        <div className="grid grid-cols-3 gap-3">
          {(() => { const k = role === "creator" ? "rate_card" : "budget_range"; const r = form.profile[k] || {}; return (<>
            <Field label={role === "creator" ? "Rate from" : "Budget from"}><Input type="number" min="0" value={r.min ?? ""} onChange={(e) => setP(k, { ...r, min: e.target.value })} data-testid="onboarding-range-min" /></Field>
            <Field label="to"><Input type="number" min="0" value={r.max ?? ""} onChange={(e) => setP(k, { ...r, max: e.target.value })} data-testid="onboarding-range-max" /></Field>
            <Field label="Currency"><Select value={r.currency || "USD"} onValueChange={(v) => setP(k, { ...r, currency: v })}><SelectTrigger data-testid="onboarding-currency"><SelectValue /></SelectTrigger><SelectContent>{CURRENCIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent></Select></Field>
          </>); })()}
        </div>
      )}
    </div>,
  ];
  const titles = ["Choose your role", "Where are you based?", "Your profile basics"];
  const canNext = step === 0 ? !!role : step === 1 ? !!form.location : true;

  return (
    <div className="min-h-screen bg-[#070D1E] grid-bg">
      <div className="max-w-2xl mx-auto px-4 sm:px-6 py-10">
        <Logo />
        <div className="mt-12 flex gap-2">{titles.map((t, i) => <span key={t} className={`h-1 flex-1 rounded-full ${i <= step ? "bg-blue-500" : "bg-white/10"}`} />)}</div>
        <p className="eyebrow mt-8">Step {step + 1} of 3</p>
        <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight mt-2" data-testid="onboarding-title">{titles[step]}</h1>
        <div className="surface p-6 sm:p-8 mt-8 reveal" key={step}>{steps[step]}</div>
        <div className="flex justify-between mt-6">
          <Button variant="ghost" disabled={step === 0 || (step === 1 && !!user.role)} onClick={() => setStep(step - 1)} data-testid="onboarding-back-btn"><ArrowLeft className="h-4 w-4" />Back</Button>
          {step < 2 ? (
            <Button className="rounded-full btn-glow" disabled={!canNext} onClick={() => setStep(step + 1)} data-testid="onboarding-next-btn">Continue<ArrowRight className="h-4 w-4" /></Button>
          ) : (
            <Button className="rounded-full btn-glow" disabled={busy} onClick={finish} data-testid="onboarding-finish-btn">{busy && <Loader2 className="h-4 w-4 animate-spin" />}Finish setup</Button>
          )}
        </div>
      </div>
    </div>
  );
}
