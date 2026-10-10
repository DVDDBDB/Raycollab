import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Save, Send, Wand2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { api, errMsg, CURRENCIES } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { AIButton, AINote, ChipSelect, Field, ListInput, Loader, PageHeader } from "@/components/common";
import { MultiCityPicker } from "@/components/CityPicker";

const EMPTY = { title: "", description: "", categories: [], platforms: [], deliverables: [], budget_min: "", budget_max: "", currency: "USD", target_cities: [], target_countries: [], target_industries: [], remote_ok: true, deadline: "", brief: { objectives: "", target_audience: "", key_messages: [], dos: [], donts: [], hashtags: [], disclosure: "" }, on_behalf_of: null };

function AIBrief({ onApply }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    try {
      const { data } = await api.post("/ai/campaign-brief", { instruction: text });
      onApply(data.brief);
      toast.success("Brief drafted — review and edit every field");
    } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  };
  return (
    <div className="surface p-6 space-y-3 border-cyan-500/25 grain" data-testid="ai-brief-generator">
      <p className="font-display font-semibold flex items-center gap-2"><Wand2 className="h-4 w-4 text-cyan-400" />AI Campaign Creator</p>
      <Textarea rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder="e.g. Launch our new cold brew in Mumbai and Pune with 5 food creators making in-café Reels before Diwali, playful tone" data-testid="ai-brief-instruction-input" />
      <div className="flex items-center justify-between gap-3 flex-wrap"><AINote>AI drafts an editable brief. It never sets your budget.</AINote>
        <AIButton loading={busy} disabled={text.length < 10} onClick={run} data-testid="ai-brief-generator-submit-btn">Generate brief</AIButton></div>
    </div>
  );
}

export default function CampaignForm() {
  const { id } = useParams();
  const { user, config } = useAuth();
  const navigate = useNavigate();
  const [f, setF] = useState(id ? null : { ...EMPTY, currency: (user.role === "creator" ? user.profile?.rate_card?.currency : user.profile?.budget_range?.currency) || "USD" });
  const [clients, setClients] = useState([]);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (id) api.get(`/campaigns/${id}`).then(({ data }) => setF({ ...EMPTY, ...data, brief: { ...EMPTY.brief, ...(data.brief || {}) }, budget_min: data.budget_min ?? "", budget_max: data.budget_max ?? "", deadline: data.deadline || "" }));
    if (user.role === "agency") api.get("/agency/links").then((r) => setClients(r.data.filter((l) => l.status === "active" && l.permissions.includes("manage_campaigns"))));
  }, [id, user.role]);
  if (!f) return <Loader />;
  const set = (k, v) => setF({ ...f, [k]: v });
  const setB = (k, v) => setF({ ...f, brief: { ...f.brief, [k]: v } });
  const isCreator = user.role === "creator";

  const applyAI = (b) => setF((cur) => ({
    ...cur, title: b.title || cur.title, description: b.description || cur.description,
    categories: (b.categories || []).filter((c) => (config?.categories || []).includes(c)).slice(0, 5).concat(cur.categories).slice(0, 5),
    platforms: (b.platforms || []).filter((p) => (config?.platforms || []).includes(p)), deliverables: b.deliverables || cur.deliverables,
    target_industries: b.target_industries || cur.target_industries,
    brief: { objectives: b.objectives || "", target_audience: b.target_audience || "", key_messages: b.key_messages || [], dos: b.dos || [], donts: b.donts || [], hashtags: b.hashtags || [], disclosure: b.disclosure || "" },
  }));

  const save = async (publish) => {
    setBusy(true);
    try {
      const body = { ...f, budget_min: f.budget_min === "" ? null : Number(f.budget_min), budget_max: f.budget_max === "" ? null : Number(f.budget_max), deadline: f.deadline || null };
      const { data } = id ? await api.put(`/campaigns/${id}`, body) : await api.post("/campaigns", body);
      if (publish) {
        const { data: res } = await api.post(`/campaigns/${data.id}/publish`);
        toast[res.status === "active" ? "success" : "warning"](res.status === "active" ? "Campaign published" : `Sent for review: ${res.moderation?.reason}`);
      } else toast.success("Saved");
      navigate(`/app/campaigns/${data.id}`);
    } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  };

  return (
    <div data-testid="campaign-form-page">
      <PageHeader title={id ? "Edit campaign" : isCreator ? "Create collaboration proposal" : "Create campaign"}
        subtitle={isCreator ? "Describe the collaboration you want to offer brands. AI will suggest matching brands once published." : "Brief, deliverables, budget and target cities. AI recommends creators once published."}
        actions={<>
          <Button variant="secondary" className="rounded-full" disabled={busy || !f.title} onClick={() => save(false)} data-testid="campaign-save-draft-btn"><Save className="h-4 w-4" />Save draft</Button>
          {(!id || ["draft", "paused", "rejected"].includes(f.status)) && <Button className="rounded-full btn-glow" disabled={busy || !f.title} onClick={() => save(true)} data-testid="campaign-publish-btn"><Send className="h-4 w-4" />Save & publish</Button>}
        </>} />
      <div className="grid lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          {!id && <AIBrief onApply={applyAI} />}
          <div className="surface p-6 space-y-4">
            {user.role === "agency" && !id && (
              <Field label="Client" hint="Only clients who granted 'manage campaigns' permission are listed.">
                <Select value={f.on_behalf_of || ""} onValueChange={(v) => set("on_behalf_of", v)}><SelectTrigger data-testid="campaign-client-select"><SelectValue placeholder="Choose client" /></SelectTrigger>
                  <SelectContent>{clients.map((c) => <SelectItem key={c.member_id} value={c.member_id}>{c.member?.name} ({c.member_role})</SelectItem>)}</SelectContent></Select>
              </Field>
            )}
            <Field label="Title"><Input value={f.title} onChange={(e) => set("title", e.target.value)} data-testid="campaign-title-input" /></Field>
            <Field label="Description"><Textarea rows={4} value={f.description} onChange={(e) => set("description", e.target.value)} data-testid="campaign-description-input" /></Field>
            <Field label="Categories"><ChipSelect options={config?.categories || []} value={f.categories} onChange={(v) => set("categories", v)} max={5} testid="campaign-categories" /></Field>
            <Field label="Platforms"><ChipSelect options={config?.platforms || []} value={f.platforms} onChange={(v) => set("platforms", v)} testid="campaign-platforms" /></Field>
            <Field label="Deliverables"><ListInput value={f.deliverables} onChange={(v) => set("deliverables", v)} placeholder="e.g. 1 Instagram Reel (30–60s)" testid="campaign-deliverables" /></Field>
            {isCreator && <Field label="Target brand industries"><ListInput value={f.target_industries} onChange={(v) => set("target_industries", v)} placeholder="e.g. Food & Beverage" testid="campaign-industries" /></Field>}
          </div>
          <div className="surface p-6 space-y-4">
            <p className="font-display font-semibold">Brief</p>
            <Field label="Objectives"><Textarea rows={2} value={f.brief.objectives} onChange={(e) => setB("objectives", e.target.value)} data-testid="brief-objectives-input" /></Field>
            <Field label="Target audience"><Textarea rows={2} value={f.brief.target_audience} onChange={(e) => setB("target_audience", e.target.value)} data-testid="brief-audience-input" /></Field>
            <div className="grid md:grid-cols-2 gap-4">
              <Field label="Key messages"><ListInput value={f.brief.key_messages} onChange={(v) => setB("key_messages", v)} testid="brief-messages" /></Field>
              <Field label="Hashtags"><ListInput value={f.brief.hashtags} onChange={(v) => setB("hashtags", v)} placeholder="#brand" testid="brief-hashtags" /></Field>
              <Field label="Do's"><ListInput value={f.brief.dos} onChange={(v) => setB("dos", v)} testid="brief-dos" /></Field>
              <Field label="Don'ts"><ListInput value={f.brief.donts} onChange={(v) => setB("donts", v)} testid="brief-donts" /></Field>
            </div>
            <Field label="Sponsorship disclosure"><Input value={f.brief.disclosure} onChange={(e) => setB("disclosure", e.target.value)} placeholder="e.g. #ad / Paid partnership label" data-testid="brief-disclosure-input" /></Field>
          </div>
        </div>
        <div className="space-y-6">
          <div className="surface p-6 space-y-4">
            <p className="font-display font-semibold">Budget</p>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Min"><Input type="number" min="0" value={f.budget_min} onChange={(e) => set("budget_min", e.target.value)} data-testid="campaign-budget-min" /></Field>
              <Field label="Max"><Input type="number" min="0" value={f.budget_max} onChange={(e) => set("budget_max", e.target.value)} data-testid="campaign-budget-max" /></Field>
            </div>
            <Field label="Currency"><Select value={f.currency} onValueChange={(v) => set("currency", v)}><SelectTrigger data-testid="campaign-currency"><SelectValue /></SelectTrigger><SelectContent>{CURRENCIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent></Select></Field>
            <Field label="Deadline"><Input type="date" value={f.deadline?.slice(0, 10) || ""} onChange={(e) => set("deadline", e.target.value)} data-testid="campaign-deadline-input" /></Field>
          </div>
          <div className="surface p-6 space-y-4">
            <p className="font-display font-semibold">Target locations</p>
            <Field label={isCreator ? "Brand cities to target" : "Target cities"} hint="Multiple cities allowed. Leave empty to use your own city."><MultiCityPicker value={f.target_cities} onChange={(v) => set("target_cities", v)} testid="campaign-target-cities" /></Field>
            <label className="flex items-center justify-between text-sm"><span>Open to remote collaborations</span><Switch checked={f.remote_ok} onCheckedChange={(v) => set("remote_ok", v)} data-testid="campaign-remote-switch" /></label>
          </div>
        </div>
      </div>
    </div>
  );
}
