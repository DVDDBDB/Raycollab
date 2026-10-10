import { useState } from "react";
import { AtSign, ExternalLink, Images, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { api, compact, errMsg } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { EmptyState, Field, PageHeader, Tone } from "@/components/common";

const PLATFORMS = ["instagram", "youtube", "tiktok", "x", "linkedin", "facebook", "twitch", "snapchat", "pinterest", "threads", "podcast", "blog", "other"];

function useProfileList(key) {
  const { user, setUser } = useAuth();
  const items = user.profile?.[key] || [];
  const update = (list) => setUser({ ...user, profile: { ...user.profile, [key]: list } });
  return [items, update];
}

export function SocialAccounts() {
  const [items, update] = useProfileList("social_accounts");
  const [form, setForm] = useState({ platform: "instagram", handle: "", url: "", followers: "", avg_engagement_rate: "" });
  const add = async () => {
    try {
      const body = { ...form, followers: form.followers ? Number(form.followers) : null, avg_engagement_rate: form.avg_engagement_rate ? Number(form.avg_engagement_rate) : null, url: form.url || null };
      const { data } = await api.post("/me/social-accounts", body);
      update(data);
      setForm({ ...form, handle: "", url: "", followers: "", avg_engagement_rate: "" });
      toast.success("Social account added");
    } catch (e) { toast.error(errMsg(e)); }
  };
  const remove = async (id) => { const { data } = await api.delete(`/me/social-accounts/${id}`); update(data); };
  return (
    <div data-testid="social-accounts-page">
      <PageHeader title="Social accounts" subtitle="Add your channels. Metrics stay labeled as self-reported until an administrator verifies them (official platform API connections arrive in a later phase)." />
      <div className="surface p-6 grid md:grid-cols-6 gap-3 items-end mb-6">
        <Field label="Platform" className="md:col-span-1"><Select value={form.platform} onValueChange={(v) => setForm({ ...form, platform: v })}><SelectTrigger data-testid="social-platform-select"><SelectValue /></SelectTrigger><SelectContent>{PLATFORMS.map((p) => <SelectItem key={p} value={p} className="capitalize">{p}</SelectItem>)}</SelectContent></Select></Field>
        <Field label="Handle" className="md:col-span-1"><Input value={form.handle} onChange={(e) => setForm({ ...form, handle: e.target.value })} data-testid="social-handle-input" /></Field>
        <Field label="Profile URL" className="md:col-span-2"><Input value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} data-testid="social-url-input" /></Field>
        <Field label="Followers"><Input type="number" min="0" value={form.followers} onChange={(e) => setForm({ ...form, followers: e.target.value })} data-testid="social-followers-input" /></Field>
        <Field label="Engagement %"><Input type="number" min="0" step="0.1" value={form.avg_engagement_rate} onChange={(e) => setForm({ ...form, avg_engagement_rate: e.target.value })} data-testid="social-engagement-input" /></Field>
        <Button className="md:col-span-6 justify-self-start rounded-full btn-glow" onClick={add} disabled={!form.handle} data-testid="social-add-btn"><Plus className="h-4 w-4" />Add account</Button>
      </div>
      {items.length === 0 ? <EmptyState icon={AtSign} title="No social accounts yet" /> : (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
          {items.map((a) => (
            <div key={a.id} className="surface p-5 flex items-start justify-between" data-testid={`social-account-${a.id}`}>
              <div>
                <p className="capitalize font-medium">{a.platform}</p>
                <p className="text-sm text-slate-400">@{a.handle}</p>
                <p className="mt-3 font-mono">{compact(a.followers)} <span className="text-xs text-slate-500">followers</span>{a.avg_engagement_rate != null && <> · {a.avg_engagement_rate}% eng.</>}</p>
                <div className="mt-2">{a.source === "admin_verified" ? <Tone tone="cyan">Verified by RayCollab</Tone> : <Tone tone="slate">Self-reported</Tone>}</div>
              </div>
              <Button size="icon" variant="ghost" onClick={() => remove(a.id)} data-testid={`social-remove-${a.id}`}><Trash2 className="h-4 w-4" /></Button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function Portfolio() {
  const [items, update] = useProfileList("portfolio");
  const [form, setForm] = useState({ title: "", url: "", image_url: "", brand_name: "", description: "" });
  const add = async () => {
    try {
      const { data } = await api.post("/me/portfolio", { ...form, url: form.url || null, image_url: form.image_url || null, brand_name: form.brand_name || null });
      update(data);
      setForm({ title: "", url: "", image_url: "", brand_name: "", description: "" });
      toast.success("Portfolio item added");
    } catch (e) { toast.error(errMsg(e)); }
  };
  const remove = async (id) => { const { data } = await api.delete(`/me/portfolio/${id}`); update(data); };
  return (
    <div data-testid="portfolio-page">
      <PageHeader title="Portfolio" subtitle="Showcase your best work with links to the original posts." />
      <div className="surface p-6 grid md:grid-cols-2 gap-4 mb-6">
        <Field label="Title"><Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} data-testid="portfolio-title-input" /></Field>
        <Field label="Brand (optional)"><Input value={form.brand_name} onChange={(e) => setForm({ ...form, brand_name: e.target.value })} data-testid="portfolio-brand-input" /></Field>
        <Field label="Link to content"><Input value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} placeholder="https://…" data-testid="portfolio-url-input" /></Field>
        <Field label="Cover image URL"><Input value={form.image_url} onChange={(e) => setForm({ ...form, image_url: e.target.value })} placeholder="https://…" data-testid="portfolio-image-input" /></Field>
        <Field label="Description" className="md:col-span-2"><Textarea rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} data-testid="portfolio-description-input" /></Field>
        <Button className="justify-self-start rounded-full btn-glow" onClick={add} disabled={!form.title} data-testid="portfolio-add-btn"><Plus className="h-4 w-4" />Add item</Button>
      </div>
      {items.length === 0 ? <EmptyState icon={Images} title="Your portfolio is empty" /> : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {items.map((it) => (
            <div key={it.id} className="surface overflow-hidden" data-testid={`portfolio-card-${it.id}`}>
              {it.image_url ? <img src={it.image_url} alt={it.title} className="h-40 w-full object-cover" /> : <div className="h-40 bg-gradient-to-br from-blue-900/40 to-cyan-900/20" />}
              <div className="p-5">
                <div className="flex justify-between gap-2"><p className="font-medium">{it.title}</p><Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => remove(it.id)} data-testid={`portfolio-remove-${it.id}`}><Trash2 className="h-4 w-4" /></Button></div>
                {it.brand_name && <p className="text-xs text-slate-500">{it.brand_name}</p>}
                <p className="text-sm text-slate-400 mt-2">{it.description}</p>
                {it.url && <a href={it.url} target="_blank" rel="noreferrer" className="text-xs text-blue-400 inline-flex items-center gap-1 mt-2">Open <ExternalLink className="h-3 w-3" /></a>}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
