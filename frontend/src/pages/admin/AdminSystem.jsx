import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Bot, LifeBuoy, MapPin, Megaphone, Newspaper, Pencil, Plus, ScrollText, Search, Send, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api, errMsg, fmtDate, timeAgo, CURRENCIES } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { EmptyState, Field, Loader, PageHeader, StatusBadge, Tone } from "@/components/common";

const save = async (fn, ok, after) => { try { await fn(); toast.success(ok); after?.(); } catch (e) { toast.error(errMsg(e)); } };

function Confirm({ trigger, title, text, onConfirm, testid }) {
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>{trigger}</AlertDialogTrigger>
      <AlertDialogContent><AlertDialogHeader><AlertDialogTitle>{title}</AlertDialogTitle><AlertDialogDescription>{text}</AlertDialogDescription></AlertDialogHeader>
        <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={onConfirm} data-testid={testid}>Confirm</AlertDialogAction></AlertDialogFooter></AlertDialogContent>
    </AlertDialog>
  );
}

/* ---------------- AI settings ---------------- */
const FEATURE_KEYS = ["enabled", "provider", "model", "system_prompt", "daily_limit_per_user", "input_cost_per_m", "output_cost_per_m"];

function FeatureEditor({ f, onSaved }) {
  const [v, setV] = useState(Object.fromEntries(FEATURE_KEYS.map((k) => [k, f[k]])));
  const num = (k) => (e) => setV({ ...v, [k]: e.target.value });
  const submit = () => save(() => api.put(`/admin/ai/features/${f.key}`, { ...v, daily_limit_per_user: Number(v.daily_limit_per_user), input_cost_per_m: Number(v.input_cost_per_m), output_cost_per_m: Number(v.output_cost_per_m) }), "AI feature saved", onSaved);
  return (
    <div className="space-y-3 pt-2" data-testid={`ai-feature-editor-${f.key}`}>
      <div className="flex items-center gap-3"><Switch checked={v.enabled} onCheckedChange={(x) => setV({ ...v, enabled: x })} data-testid={`ai-feature-enabled-${f.key}`} /><span className="text-sm">{v.enabled ? "Enabled" : "Disabled"}</span></div>
      <div className="grid sm:grid-cols-2 gap-3">
        <Field label="Provider"><Select value={v.provider} onValueChange={(x) => setV({ ...v, provider: x })}><SelectTrigger data-testid={`ai-feature-provider-${f.key}`}><SelectValue /></SelectTrigger>
          <SelectContent>{["openai", "anthropic", "gemini"].map((p) => <SelectItem key={p} value={p}>{p}</SelectItem>)}</SelectContent></Select></Field>
        <Field label="Model"><Input value={v.model} onChange={num("model")} data-testid={`ai-feature-model-${f.key}`} /></Field>
        <Field label="Daily limit per user"><Input type="number" value={v.daily_limit_per_user} onChange={num("daily_limit_per_user")} data-testid={`ai-feature-limit-${f.key}`} /></Field>
        <div className="grid grid-cols-2 gap-2"><Field label="$ / 1M in"><Input type="number" step="0.01" value={v.input_cost_per_m} onChange={num("input_cost_per_m")} /></Field>
          <Field label="$ / 1M out"><Input type="number" step="0.01" value={v.output_cost_per_m} onChange={num("output_cost_per_m")} /></Field></div>
      </div>
      <Field label="System prompt"><Textarea rows={4} value={v.system_prompt} onChange={num("system_prompt")} data-testid={`ai-feature-prompt-${f.key}`} /></Field>
      <Button size="sm" className="rounded-full" onClick={submit} data-testid={`ai-feature-save-${f.key}`}>Save changes</Button>
    </div>
  );
}

export function AdminAI() {
  const [features, setFeatures] = useState(null);
  const [usage, setUsage] = useState([]);
  const load = useCallback(() => { api.get("/admin/ai/features").then((r) => setFeatures(r.data)); api.get("/admin/ai/usage").then((r) => setUsage(r.data)); }, []);
  useEffect(() => { load(); }, [load]);
  if (!features) return <Loader />;
  return (
    <div data-testid="admin-ai-page">
      <PageHeader title="AI settings" subtitle="Choose provider and model per feature, edit prompts, set daily limits. Changes are versioned." />
      <div className="grid lg:grid-cols-3 gap-6 items-start">
        <Accordion type="single" collapsible className="lg:col-span-2 surface px-5">
          {features.map((f) => (
            <AccordionItem key={f.key} value={f.key} className="border-white/5">
              <AccordionTrigger data-testid={`ai-feature-${f.key}`}><span className="flex flex-wrap items-center gap-2 text-left"><Bot className="h-4 w-4 text-cyan-300" />{f.name}<Tone tone={f.enabled ? "emerald" : "slate"}>{f.enabled ? "on" : "off"}</Tone><span className="text-xs font-mono text-slate-500">{f.provider}/{f.model}</span></span></AccordionTrigger>
              <AccordionContent><FeatureEditor f={f} onSaved={load} /></AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
        <div className="surface p-6" data-testid="admin-ai-usage">
          <p className="font-display font-semibold mb-3">Usage — last 30 days</p>
          {usage.length === 0 ? <p className="text-sm text-slate-500">No AI calls yet.</p> : usage.map((u) => (
            <div key={`${u.feature}-${u.model}`} className="py-2 border-b border-white/5 last:border-0 text-sm">
              <div className="flex justify-between"><span>{u.feature}</span><span className="font-mono">${u.cost.toFixed(3)}</span></div>
              <p className="text-xs text-slate-500 font-mono">{u.calls} calls · {u.errors} errors · {u.model}</p>
            </div>
          ))}
          <p className="text-[10px] text-slate-500 mt-3">Costs are estimates from token counts.</p>
        </div>
      </div>
    </div>
  );
}

/* ---------------- Locations ---------------- */
export function AdminLocations() {
  const { config } = useAuth();
  const [d, setD] = useState(null);
  useEffect(() => { api.get("/admin/locations").then((r) => setD(r.data)); }, []);
  if (!d) return <Loader />;
  const sandbox = config?.places_mode !== "google";
  return (
    <div data-testid="admin-locations-page">
      <PageHeader title="Locations" subtitle="Where your users and campaigns are." />
      <div className={`surface p-5 mb-6 flex items-start gap-3 ${sandbox ? "ring-1 ring-amber-500/30" : "ring-1 ring-emerald-500/30"}`} data-testid="admin-places-mode">
        <MapPin className={`h-5 w-5 shrink-0 ${sandbox ? "text-amber-300" : "text-emerald-300"}`} />
        <p className="text-sm text-slate-300">{sandbox ? "City search is using the built-in list of major world cities. Add GOOGLE_PLACES_API_KEY to the backend settings to switch to full Google Places search." : "City search is powered by Google Places."}</p>
      </div>
      <div className="grid lg:grid-cols-3 gap-6 items-start">
        <div className="surface overflow-x-auto lg:col-span-2">
          <Table data-testid="admin-locations-countries">
            <TableHeader><TableRow><TableHead>Country</TableHead><TableHead>Creators</TableHead><TableHead>Brands</TableHead><TableHead>Agencies</TableHead><TableHead>Total</TableHead></TableRow></TableHeader>
            <TableBody>{d.countries.map((c) => (
              <TableRow key={c.country_code}><TableCell>{c.country} <span className="text-xs text-slate-500 font-mono">{c.country_code}</span></TableCell>
                <TableCell className="font-mono">{c.creator || 0}</TableCell><TableCell className="font-mono">{c.brand || 0}</TableCell><TableCell className="font-mono">{c.agency || 0}</TableCell><TableCell className="font-mono">{c.total}</TableCell></TableRow>
            ))}</TableBody>
          </Table>
        </div>
        <div className="space-y-6">
          <div className="surface p-6" data-testid="admin-locations-cities"><p className="font-display font-semibold mb-3">Top user cities</p>
            {d.cities.map((c) => <div key={`${c.city}-${c.country}`} className="flex justify-between text-sm py-1"><span>{c.city}, <span className="text-slate-500">{c.country}</span></span><span className="font-mono">{c.users}</span></div>)}</div>
          <div className="surface p-6" data-testid="admin-locations-campaign-cities"><p className="font-display font-semibold mb-3">Campaign target cities</p>
            {d.campaign_target_cities.length === 0 ? <p className="text-sm text-slate-500">None yet.</p> : d.campaign_target_cities.map((c) => <div key={c.city} className="flex justify-between text-sm py-1"><span>{c.city}</span><span className="font-mono">{c.campaigns}</span></div>)}</div>
        </div>
      </div>
    </div>
  );
}

/* ---------------- Notifications ---------------- */
function TemplateRow({ t, onSaved }) {
  const [v, setV] = useState({ title: t.title, body: t.body || "", enabled: t.enabled });
  return (
    <div className="grid md:grid-cols-[180px_1fr_1fr_auto_auto] gap-2 items-center py-3 border-b border-white/5 last:border-0" data-testid={`template-${t.key}`}>
      <span className="text-xs font-mono text-slate-400 break-all">{t.key}</span>
      <Input value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} data-testid={`template-title-${t.key}`} />
      <Input value={v.body} onChange={(e) => setV({ ...v, body: e.target.value })} placeholder="Body" data-testid={`template-body-${t.key}`} />
      <Switch checked={v.enabled} onCheckedChange={(x) => setV({ ...v, enabled: x })} data-testid={`template-enabled-${t.key}`} />
      <Button size="sm" variant="secondary" onClick={() => save(() => api.put(`/admin/notification-templates/${t.key}`, v), "Template saved", onSaved)} data-testid={`template-save-${t.key}`}>Save</Button>
    </div>
  );
}

function Broadcast() {
  const [f, setF] = useState({ role: "all", title: "", body: "" });
  const send = () => save(async () => { const { data } = await api.post("/admin/notifications/broadcast", f); toast.message(`Sent to ${data.sent} users`); setF({ ...f, title: "", body: "" }); }, "Broadcast sent");
  return (
    <div className="surface p-6 space-y-3" data-testid="admin-broadcast">
      <p className="font-display font-semibold flex items-center gap-2"><Megaphone className="h-4 w-4 text-blue-400" />Broadcast announcement</p>
      <Field label="Audience"><Select value={f.role} onValueChange={(v) => setF({ ...f, role: v })}><SelectTrigger data-testid="broadcast-role"><SelectValue /></SelectTrigger>
        <SelectContent><SelectItem value="all">All users</SelectItem><SelectItem value="creator">Creators</SelectItem><SelectItem value="brand">Brands</SelectItem><SelectItem value="agency">Agencies</SelectItem></SelectContent></Select></Field>
      <Field label="Title"><Input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} data-testid="broadcast-title" /></Field>
      <Field label="Message"><Textarea rows={3} value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} data-testid="broadcast-body" /></Field>
      <Confirm title="Send this announcement?" text="Every active user in the selected audience receives an in-app notification." onConfirm={send} testid="broadcast-confirm"
        trigger={<Button className="rounded-full btn-glow" disabled={f.title.trim().length < 2} data-testid="broadcast-send"><Send className="h-4 w-4" />Send</Button>} />
    </div>
  );
}

export function AdminNotifications() {
  const [items, setItems] = useState(null);
  const load = useCallback(() => api.get("/admin/notification-templates").then((r) => setItems(r.data)), []);
  useEffect(() => { load(); }, [load]);
  return (
    <div data-testid="admin-notifications-page">
      <PageHeader title="Notifications" subtitle="Edit in-app notification templates and send announcements. Placeholders like {campaign} are filled automatically." />
      <div className="grid lg:grid-cols-3 gap-6 items-start">
        <div className="surface p-5 lg:col-span-2">{!items ? <Loader /> : items.map((t) => <TemplateRow key={t.key} t={t} onSaved={load} />)}</div>
        <Broadcast />
      </div>
    </div>
  );
}

/* ---------------- Support ---------------- */
function Ticket({ t, reload }) {
  const [msg, setMsg] = useState("");
  const [status, setStatus] = useState(t.status);
  const reply = () => save(() => api.post(`/admin/support/tickets/${t.id}/reply`, { message: msg, status }), "Ticket updated", () => { setMsg(""); reload(); });
  return (
    <AccordionItem value={t.id} className="border-white/5">
      <AccordionTrigger data-testid={`admin-ticket-${t.id}`}><span className="flex flex-wrap items-center gap-2 text-left"><StatusBadge status={t.status} /><span>{t.subject}</span><span className="text-xs text-slate-500">{t.email} · {timeAgo(t.created_at)}</span></span></AccordionTrigger>
      <AccordionContent className="space-y-3">
        <p className="text-sm text-slate-300 whitespace-pre-line">{t.message}</p>
        {t.transcript?.length > 0 && <div className="rounded-lg bg-white/[0.03] p-3 space-y-1 text-xs"><p className="text-slate-500">AI support transcript</p>{t.transcript.map((m, i) => <p key={i}><b className="capitalize">{m.role}:</b> {m.content}</p>)}</div>}
        {t.replies?.map((r, i) => <p key={i} className="text-xs text-emerald-300">Reply by {r.admin_email} ({timeAgo(r.at)}): {r.message}</p>)}
        <Textarea rows={3} value={msg} onChange={(e) => setMsg(e.target.value)} placeholder="Reply (sent as in-app notification if the user has an account)" data-testid={`admin-ticket-reply-${t.id}`} />
        <div className="flex gap-2">
          <Select value={status} onValueChange={setStatus}><SelectTrigger className="w-40" data-testid={`admin-ticket-status-${t.id}`}><SelectValue /></SelectTrigger>
            <SelectContent>{["open", "escalated", "resolved", "closed"].map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent></Select>
          <Button size="sm" className="rounded-full" onClick={reply} data-testid={`admin-ticket-send-${t.id}`}>Save</Button>
        </div>
      </AccordionContent>
    </AccordionItem>
  );
}

export function AdminSupport() {
  const [status, setStatus] = useState("all");
  const [items, setItems] = useState(null);
  const load = useCallback(() => api.get("/admin/support/tickets", { params: status === "all" ? {} : { status } }).then((r) => setItems(r.data)), [status]);
  useEffect(() => { load(); }, [load]);
  return (
    <div data-testid="admin-support-page">
      <PageHeader title="Support" subtitle="Tickets from users and escalations from the AI support assistant."
        actions={<Select value={status} onValueChange={setStatus}><SelectTrigger className="w-40" data-testid="admin-support-filter"><SelectValue /></SelectTrigger>
          <SelectContent>{["all", "open", "escalated", "resolved", "closed"].map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent></Select>} />
      {!items ? <Loader /> : items.length === 0 ? <EmptyState icon={LifeBuoy} title="No tickets" /> : (
        <Accordion type="single" collapsible className="surface px-5">{items.map((t) => <Ticket key={t.id} t={t} reload={load} />)}</Accordion>
      )}
    </div>
  );
}

/* ---------------- Audit logs ---------------- */
export function AdminAudit() {
  const [f, setF] = useState({ action: "", actor: "" });
  const [skip, setSkip] = useState(0);
  const [d, setD] = useState(null);
  const load = useCallback(() => api.get("/admin/audit-logs", { params: { action: f.action || undefined, actor: f.actor || undefined, skip } }).then((r) => setD(r.data)), [f, skip]);
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [load]);
  return (
    <div data-testid="admin-audit-page">
      <PageHeader title="Audit logs" subtitle="Every sensitive action, who did it and when." />
      <div className="flex flex-col sm:flex-row gap-3 mb-4">
        <div className="relative flex-1 max-w-sm"><Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
          <Input className="pl-9" value={f.action} onChange={(e) => { setF({ ...f, action: e.target.value }); setSkip(0); }} placeholder="Action e.g. agreement" data-testid="audit-action-filter" /></div>
        <Input className="max-w-sm" value={f.actor} onChange={(e) => { setF({ ...f, actor: e.target.value }); setSkip(0); }} placeholder="Actor email" data-testid="audit-actor-filter" />
      </div>
      {!d ? <Loader /> : (
        <div className="surface overflow-x-auto">
          <Table data-testid="audit-table">
            <TableHeader><TableRow><TableHead>Time</TableHead><TableHead>Actor</TableHead><TableHead>Action</TableHead><TableHead>Target</TableHead><TableHead>Details</TableHead></TableRow></TableHeader>
            <TableBody>{d.items.map((a) => (
              <TableRow key={a.id}>
                <TableCell className="font-mono text-xs whitespace-nowrap">{new Date(a.created_at).toLocaleString()}</TableCell>
                <TableCell className="text-xs">{a.actor_email || "system"}<span className="block text-slate-500">{a.actor_role}</span></TableCell>
                <TableCell><Tone tone="blue">{a.action}</Tone></TableCell>
                <TableCell className="font-mono text-xs">{a.target_type}{a.target_id ? `:${a.target_id}` : ""}</TableCell>
                <TableCell className="font-mono text-[10px] text-slate-400 max-w-xs truncate">{Object.keys(a.details || {}).length ? JSON.stringify(a.details) : "—"}</TableCell>
              </TableRow>
            ))}</TableBody>
          </Table>
          <div className="flex items-center justify-between p-4 text-sm text-slate-400"><span data-testid="audit-total">{d.total} entries</span>
            <div className="flex gap-2"><Button size="sm" variant="ghost" disabled={skip === 0} onClick={() => setSkip(Math.max(0, skip - 100))} data-testid="audit-prev">Previous</Button>
              <Button size="sm" variant="ghost" disabled={skip + 100 >= d.total} onClick={() => setSkip(skip + 100)} data-testid="audit-next">Next</Button></div></div>
        </div>
      )}
    </div>
  );
}

/* ---------------- Platform settings ---------------- */
const ROLES = ["creator", "brand", "agency"];
const CHECKS = ["identity", "business", "social"];

function RulesEditor({ value, onChange }) {
  const set = (i, k, v) => onChange(value.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
  return (
    <div className="space-y-2" data-testid="settings-compliance-rules">
      {value.map((r, i) => (
        <div key={i} className="grid grid-cols-[70px_1fr_auto] gap-2">
          <Input value={r.country_code} maxLength={2} onChange={(e) => set(i, "country_code", e.target.value.toUpperCase())} placeholder="CC" />
          <Input value={r.disclosure_text} onChange={(e) => set(i, "disclosure_text", e.target.value)} placeholder="Disclosure rule" />
          <Button size="icon" variant="ghost" onClick={() => onChange(value.filter((_, j) => j !== i))} data-testid={`compliance-remove-${i}`}><X className="h-4 w-4" /></Button>
        </div>
      ))}
      <Button size="sm" variant="secondary" onClick={() => onChange([...value, { country_code: "", disclosure_text: "", notes: "" }])} data-testid="compliance-add"><Plus className="h-4 w-4" />Add country rule</Button>
    </div>
  );
}

function SettingsForm({ s, onSaved }) {
  const [v, setV] = useState({ ...s, disabled_countries: (s.disabled_countries || []).join(", ") });
  const set = (k) => (x) => setV({ ...v, [k]: x?.target ? x.target.value : x });
  const toggleCheck = (role, c, on) => {
    const cur = v.verification_required_checks?.[role] || [];
    setV({ ...v, verification_required_checks: { ...v.verification_required_checks, [role]: on ? [...cur, c] : cur.filter((x) => x !== c) } });
  };
  const submit = () => save(() => api.put("/admin/settings", {
    ...Object.fromEntries(["anti_circumvention_mode", "ai_contact_detection", "circumvention_warning_text", "nca_text", "campaign_moderation_required", "verification_required_checks", "support_faq", "compliance_rules", "default_currency"].map((k) => [k, v[k]])),
    default_commission_pct: Number(v.default_commission_pct),
    disabled_countries: v.disabled_countries.split(",").map((x) => x.trim()).filter(Boolean),
  }), "Settings saved — new version recorded", onSaved);
  return (
    <div className="surface p-6 space-y-5" data-testid="admin-settings-form">
      <div className="grid sm:grid-cols-2 gap-4">
        <Field label="Anti-circumvention mode" hint="mask: hide contact details · warn: show a warning · block: refuse the message">
          <Select value={v.anti_circumvention_mode} onValueChange={set("anti_circumvention_mode")}><SelectTrigger data-testid="settings-anti-mode"><SelectValue /></SelectTrigger>
            <SelectContent>{["mask", "warn", "block"].map((m) => <SelectItem key={m} value={m}>{m}</SelectItem>)}</SelectContent></Select></Field>
        <Field label="Default commission %" hint="Locked into each new agreement (payments arrive in Phase 2)"><Input type="number" step="0.5" value={v.default_commission_pct} onChange={set("default_commission_pct")} data-testid="settings-commission" /></Field>
        <Field label="Default currency"><Select value={v.default_currency} onValueChange={set("default_currency")}><SelectTrigger data-testid="settings-currency"><SelectValue /></SelectTrigger>
          <SelectContent>{CURRENCIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent></Select></Field>
        <Field label="Disabled countries" hint="ISO codes, comma separated (e.g. KP, IR)"><Input value={v.disabled_countries} onChange={set("disabled_countries")} data-testid="settings-disabled-countries" /></Field>
      </div>
      <div className="flex flex-col sm:flex-row gap-6">
        <label className="flex items-center gap-3 text-sm"><Switch checked={v.ai_contact_detection} onCheckedChange={set("ai_contact_detection")} data-testid="settings-ai-detection" />AI contact-sharing detection</label>
        <label className="flex items-center gap-3 text-sm"><Switch checked={v.campaign_moderation_required} onCheckedChange={set("campaign_moderation_required")} data-testid="settings-campaign-moderation" />Campaigns require admin approval</label>
      </div>
      <Field label="Required verification checks per role">
        <div className="grid sm:grid-cols-3 gap-3">{ROLES.map((r) => (
          <div key={r} className="rounded-xl border border-white/5 p-3 space-y-2"><p className="text-sm capitalize font-medium">{r}</p>
            {CHECKS.map((c) => <label key={c} className="flex items-center gap-2 text-sm capitalize"><Checkbox checked={(v.verification_required_checks?.[r] || []).includes(c)} onCheckedChange={(on) => toggleCheck(r, c, on)} data-testid={`settings-check-${r}-${c}`} />{c}</label>)}</div>
        ))}</div>
      </Field>
      <Field label="Chat warning text"><Textarea rows={2} value={v.circumvention_warning_text} onChange={set("circumvention_warning_text")} data-testid="settings-warning-text" /></Field>
      <Field label="Non-circumvention agreement" hint="Changing this text creates a new NCA version that parties must accept."><Textarea rows={5} value={v.nca_text} onChange={set("nca_text")} data-testid="settings-nca-text" /></Field>
      <Field label="Support FAQ (used by the AI support assistant)"><Textarea rows={5} value={v.support_faq} onChange={set("support_faq")} data-testid="settings-faq" /></Field>
      <Field label="Sponsorship disclosure rules by country"><RulesEditor value={v.compliance_rules || []} onChange={set("compliance_rules")} /></Field>
      <Button className="rounded-full btn-glow" onClick={submit} data-testid="settings-save-btn">Save settings</Button>
    </div>
  );
}

function DemoPurge() {
  const purge = () => save(async () => { const { data } = await api.post("/admin/demo/purge"); toast.message(`Removed ${data.users} demo users and ${data.campaigns} campaigns`); }, "Demo data removed");
  return (
    <div className="surface p-6 space-y-3 ring-1 ring-red-500/20" data-testid="admin-demo-purge">
      <p className="font-display font-semibold">Demo data</p>
      <p className="text-sm text-slate-400">Sample profiles and campaigns help you explore the marketplace. Remove them before launch — this cannot be undone.</p>
      <Confirm title="Remove all demo data?" text="Deletes every demo account, campaign, negotiation, collaboration, message and review linked to demo profiles." onConfirm={purge} testid="demo-purge-confirm"
        trigger={<Button variant="destructive" className="rounded-full" data-testid="demo-purge-btn"><Trash2 className="h-4 w-4" />Remove demo data</Button>} />
    </div>
  );
}

export function AdminSettings() {
  const [d, setD] = useState(null);
  const load = useCallback(() => api.get("/admin/settings").then((r) => setD(r.data)), []);
  useEffect(() => { load(); }, [load]);
  if (!d) return <Loader />;
  return (
    <div data-testid="admin-settings-page">
      <PageHeader title="Platform settings" subtitle={`Version ${d.settings.version} · every change is versioned and audited.`} />
      <div className="grid lg:grid-cols-3 gap-6 items-start">
        <div className="lg:col-span-2"><SettingsForm key={d.settings.version} s={d.settings} onSaved={load} /></div>
        <div className="space-y-6">
          <div className="surface p-6" data-testid="admin-settings-history"><p className="font-display font-semibold mb-3 flex items-center gap-2"><ScrollText className="h-4 w-4 text-blue-400" />History</p>
            {d.history.length === 0 ? <p className="text-sm text-slate-500">No changes yet.</p> : d.history.map((h) => (
              <div key={h.version} className="py-2 border-b border-white/5 last:border-0 text-xs"><p><span className="font-mono">v{h.version}</span> replaced {timeAgo(h.replaced_at)} by {h.changed_by}</p><p className="text-slate-500">{(h.changed_keys || []).join(", ")}</p></div>
            ))}</div>
          <DemoPurge />
        </div>
      </div>
    </div>
  );
}

/* ---------------- Blog ---------------- */
const EMPTY_POST = { title: "", excerpt: "", body: "", cover_url: "", published: true };

function PostDialog({ post, onClose, onSaved }) {
  const [v, setV] = useState(post.id ? { title: post.title, excerpt: post.excerpt || "", body: post.body || "", cover_url: post.cover_url || "", published: post.published } : EMPTY_POST);
  const set = (k) => (e) => setV({ ...v, [k]: e.target.value });
  const submit = () => save(() => (post.id ? api.put(`/admin/blog/${post.id}`, { ...v, cover_url: v.cover_url || null }) : api.post("/admin/blog", { ...v, cover_url: v.cover_url || null })), "Post saved", () => { onClose(); onSaved(); });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto" data-testid="blog-dialog">
        <DialogHeader><DialogTitle>{post.id ? "Edit post" : "New post"}</DialogTitle></DialogHeader>
        <Field label="Title"><Input value={v.title} onChange={set("title")} data-testid="blog-title" /></Field>
        <Field label="Excerpt"><Input value={v.excerpt} onChange={set("excerpt")} data-testid="blog-excerpt" /></Field>
        <Field label="Cover image URL (optional)"><Input value={v.cover_url} onChange={set("cover_url")} data-testid="blog-cover" /></Field>
        <Field label="Body" hint="Use # for headings and - for bullet points"><Textarea rows={10} value={v.body} onChange={set("body")} data-testid="blog-body" /></Field>
        <label className="flex items-center gap-3 text-sm"><Switch checked={v.published} onCheckedChange={(x) => setV({ ...v, published: x })} data-testid="blog-published" />Published</label>
        <DialogFooter><Button onClick={submit} disabled={v.title.length < 3 || v.body.length < 10} data-testid="blog-save">Save post</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function AdminBlog() {
  const [items, setItems] = useState(null);
  const [edit, setEdit] = useState(null);
  const load = useCallback(() => api.get("/admin/blog").then((r) => setItems(r.data)), []);
  useEffect(() => { load(); }, [load]);
  const remove = (id) => save(() => api.delete(`/admin/blog/${id}`), "Post deleted", load);
  return (
    <div data-testid="admin-blog-page">
      <PageHeader title="Blog" subtitle="Publish guides and updates on the public RayCollab blog."
        actions={<Button className="rounded-full btn-glow" onClick={() => setEdit(EMPTY_POST)} data-testid="blog-new-btn"><Plus className="h-4 w-4" />New post</Button>} />
      {!items ? <Loader /> : items.length === 0 ? <EmptyState icon={Newspaper} title="No posts yet" /> : (
        <div className="space-y-3">{items.map((p) => (
          <div key={p.id} className="surface p-5 flex flex-col sm:flex-row sm:items-center gap-3" data-testid={`blog-row-${p.id}`}>
            <div className="flex-1 min-w-0"><p className="font-display font-semibold truncate">{p.title}</p><p className="text-xs text-slate-500">{fmtDate(p.created_at)} · /blog/{p.slug}</p></div>
            <StatusBadge status={p.published ? "published" : "draft"} />
            <div className="flex gap-2">
              {p.published && <Button size="sm" variant="ghost" asChild><Link to={`/blog/${p.slug}`} target="_blank" data-testid={`blog-view-${p.id}`}>View</Link></Button>}
              <Button size="sm" variant="secondary" onClick={() => setEdit(p)} data-testid={`blog-edit-${p.id}`}><Pencil className="h-3.5 w-3.5" />Edit</Button>
              <Confirm title="Delete this post?" text="This cannot be undone." onConfirm={() => remove(p.id)} testid={`blog-delete-confirm-${p.id}`}
                trigger={<Button size="sm" variant="ghost" className="text-red-300" data-testid={`blog-delete-${p.id}`}><Trash2 className="h-3.5 w-3.5" /></Button>} />
            </div>
          </div>
        ))}</div>
      )}
      {edit && <PostDialog post={edit} onClose={() => setEdit(null)} onSaved={load} />}
    </div>
  );
}
