import { useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { api, errMsg } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { Wrap, Em } from "./home/Sections";
import { Sel, Txt } from "./home/AIStudio";

const TOPICS = ["Start a campaign", "Join as a creator", "Agency partnership", "App support", "Press", "Something else"];

export default function Contact() {
  const { user } = useAuth();
  const [f, setF] = useState({ name: user?.name || "", email: user?.email || "", phone: "", role: user?.role && user.role !== "admin" ? user.role : "brand", topic: TOPICS[0], message: "" });
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null);
  const submit = async (e) => {
    e.preventDefault();
    if (f.message.trim().length < 10) return toast.error("Add a short message so we know how to help.");
    setBusy(true);
    try { const { data } = await api.post("/contact", { ...f, phone: f.phone || null }); setDone(data.message); } catch (err) { toast.error(errMsg(err)); } finally { setBusy(false); }
  };
  return (
    <section className="py-16 md:py-[72px]" data-testid="contact-page"><Wrap>
      <div className="flex flex-col gap-4 mb-12"><p className="eyebrow">Contact us</p><h1 className="font-display text-4xl sm:text-5xl lg:text-6xl leading-[1.04] font-bold">Contact RayCollab. <Em>Tell us what you need.</Em></h1>
        <p className="lede">Brand enquiries, creator support, agency partnerships and press. We reply within one working day.</p></div>
      <div className="grid lg:grid-cols-[1.1fr_.9fr] gap-10 lg:gap-14 items-start">
        {done ? (
          <div className="surface border-ray p-8 flex flex-col gap-4 items-start" data-testid="contact-done"><p className="eyebrow">Received</p><h3 className="font-display text-2xl font-bold">Thank you, {f.name}.</h3><p className="text-muted-foreground">{done}</p>
            <Button variant="outline" className="rounded-full bg-transparent border-line" onClick={() => { setDone(null); setF({ ...f, message: "" }); }} data-testid="contact-again">Send another message</Button></div>
        ) : (
          <form onSubmit={submit} className="surface p-6 sm:p-8 flex flex-col gap-5" data-testid="contact-form">
            <div><p className="mono-label mb-2.5">I am a</p><div className="flex flex-wrap gap-2" role="group">{["brand", "creator", "agency", "other"].map((r) => <button key={r} type="button" aria-pressed={f.role === r} onClick={() => setF({ ...f, role: r })} data-testid={`contact-role-${r}`} className={`pill-tab !py-2 !px-3.5 text-sm capitalize ${f.role === r ? "on" : ""}`}>{r}</button>)}</div></div>
            <div className="grid sm:grid-cols-2 gap-4">
              <Txt label="Full name" value={f.name} onChange={(v) => setF({ ...f, name: v })} testid="contact-name" />
              <label className="flex flex-col gap-1.5 text-[0.82rem] font-semibold">Email<input type="email" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} data-testid="contact-email" className="font-medium text-base px-3.5 py-3 rounded-xl border border-line bg-bg2 text-foreground w-full" /></label>
              <Txt label="Phone (optional)" value={f.phone} onChange={(v) => setF({ ...f, phone: v })} testid="contact-phone" />
              <Sel label="Topic" value={f.topic} onChange={(v) => setF({ ...f, topic: v })} options={TOPICS} testid="contact-topic" />
            </div>
            <label className="flex flex-col gap-1.5 text-[0.82rem] font-semibold">Message<textarea required value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })} data-testid="contact-message" placeholder="Your product or page, your city, and what you want to achieve." className="font-medium text-base px-3.5 py-3 rounded-xl border border-line bg-bg2 text-foreground w-full min-h-[140px]" /></label>
            <div><Button type="submit" disabled={busy || !f.name || !f.email} className="rounded-full btn-glow px-7" data-testid="contact-submit">{busy && <Loader2 className="h-4 w-4 animate-spin" />}Send message</Button></div>
          </form>
        )}
        <div className="rule-top">
          {[["Email", "hello@raycollab.com"], ["Phone / WhatsApp", "+91 · shared on request"], ["Office", "Raycollab Media · Ahmedabad, Gujarat, India"], ["Hours", "Mon–Sat, 10:00–19:00 IST"]].map(([k, v]) => (
            <div key={k} className="py-5 border-b border-line flex flex-col gap-1"><span className="mono-label">{k}</span><b className="font-display text-xl font-bold">{v}</b></div>
          ))}
          <p className="text-sm text-muted-foreground pt-5">Already have an account? Use the in-app support assistant under Help for faster answers.</p>
        </div>
      </div>
    </Wrap></section>
  );
}
