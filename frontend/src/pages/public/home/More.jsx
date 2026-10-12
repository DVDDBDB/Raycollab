import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { usePrefs } from "@/context/PrefsContext";
import { ProfileCard } from "@/components/cards";
import { api } from "@/lib/api";
import { Section, Head, Em } from "./Sections";
import { BRAND_READY, CREATOR_READY, NICHES, TIERS, COLLAB_TYPES, TRUST, FAQ } from "./data";

function Checklist({ id, title, label, items, msgs, tone }) {
  const [on, setOn] = useState(() => { try { return JSON.parse(localStorage.getItem(`rc-ready-${id}`)) || []; } catch (e) { return []; } });
  useEffect(() => { try { localStorage.setItem(`rc-ready-${id}`, JSON.stringify(on)); } catch (e) { /* ignore */ } }, [on, id]);
  const n = on.filter(Boolean).length; const t = items.length;
  return (
    <div className="surface p-6 sm:p-8 flex flex-col gap-5" id={id} data-testid={`readiness-${id}`}>
      <span className="mono-label"><b className={`font-medium ${tone}`}>{label}</b> · {id === "brands" ? "requirements" : "specialisation"}</span>
      <h3 className="font-display text-2xl font-bold">{title}</h3>
      <div className="flex flex-col gap-2"><div className="flex justify-between text-sm text-muted-foreground"><span data-testid={`readiness-${id}-count`}>{n} of {t} ready</span><span>{n === t ? msgs[2] : n >= t / 2 ? msgs[1] : msgs[0]}</span></div><div className="bar"><i style={{ width: `${(n / t) * 100}%` }} /></div></div>
      <div className="border-t border-line">
        {items.map(([b, d], i) => (
          <label key={b} className="grid grid-cols-[24px_1fr] gap-3.5 py-3.5 border-b border-line cursor-pointer">
            <input type="checkbox" checked={!!on[i]} onChange={(e) => { const c = [...on]; c[i] = e.target.checked; setOn(c); }} className="w-[18px] h-[18px] mt-1" style={{ accentColor: id === "brands" ? "var(--brand)" : "var(--creator)" }} data-testid={`readiness-${id}-${i}`} />
            <span><b className="block font-semibold">{b}</b><span className="text-muted-foreground text-[0.93rem]">{d}</span></span>
          </label>
        ))}
      </div>
    </div>
  );
}

export function Readiness() {
  return (
    <Section id="ready" alt>
      <Head eyebrow="Before you connect" title={<>What brands and creators should <Em>bring to the table.</Em></>} lede="Deals fail when the brand is vague or the creator is generic. Tick what you already have and see how ready you are." />
      <div className="grid lg:grid-cols-2 gap-7">
        <Checklist id="brands" label="Brands" title="What a brand needs to have ready" items={BRAND_READY} msgs={["Tick what you have", "Nearly there", "Ready to post a requirement"]} tone="text-brand" />
        <Checklist id="creators" label="Creators" title="What a creator should be strong in" items={CREATOR_READY} msgs={["Tick what you have", "Nearly there", "Ready for brand deals"]} tone="text-creator" />
      </div>
    </Section>
  );
}

export function Niches() {
  const [i, setI] = useState(0);
  const n = NICHES[i];
  return (
    <Section id="niches">
      <Head eyebrow="Specialisations" title={<>Ten influencer niches brands <Em>search for.</Em></>} lede="Choose a niche to see who hires in it, which formats work and what a typical brief asks for." />
      <div className="grid lg:grid-cols-[.9fr_1.1fr] gap-7 lg:gap-11 items-start">
        <div className="flex flex-wrap gap-2.5">{NICHES.map(([t], j) => <button key={t} type="button" aria-pressed={i === j} onClick={() => setI(j)} data-testid={`niche-${j}`} className={`pill-tab font-display text-base sm:text-lg !tracking-tight ${i === j ? "on" : ""}`}>{t}</button>)}</div>
        <div className="surface p-6 sm:p-8 flex flex-col gap-5" aria-live="polite" data-testid="niche-detail"><span className="mono-label">Niche {i + 1} of {NICHES.length}</span><h3 className="font-display text-2xl font-bold">{n[0]}</h3>
          <dl className="border-t border-line">{[["Who hires", n[1]], ["Formats that work", n[2]], ["Typical brief", n[3]], ["What to get right", n[4]]].map(([k, v]) => <div key={k} className="grid sm:grid-cols-[130px_1fr] gap-1 sm:gap-4 py-3.5 border-b border-line"><dt className="mono-label pt-1">{k}</dt><dd>{v}</dd></div>)}</dl></div>
      </div>
      <h3 className="font-display text-2xl font-bold mt-16">Nano, micro, macro and mega influencers compared</h3>
      <div className="overflow-x-auto mt-5"><table className="w-full min-w-[580px] border-collapse">
        <thead><tr>{["Creator tier", "Followers", "Strength", "Best for"].map((h) => <th key={h} className="text-left mono-label pb-3 pr-4 border-b border-foreground">{h}</th>)}</tr></thead>
        <tbody>{TIERS.map(([a, b, c, d]) => <tr key={a}><td className="py-4 pr-4 border-b border-line font-display font-bold text-xl">{a}</td><td className="py-4 pr-4 border-b border-line font-mono text-sm whitespace-nowrap">{b}</td><td className="py-4 pr-4 border-b border-line text-muted-foreground">{c}</td><td className="py-4 pr-4 border-b border-line text-muted-foreground">{d}</td></tr>)}</tbody>
      </table></div>
    </Section>
  );
}

const Grid3 = ({ items, mono }) => (
  <div className="grid sm:grid-cols-2 lg:grid-cols-3 rule-top">{items.map((it) => (
    <div key={it[mono ? 1 : 0]} className="py-7 lg:pr-7 border-b border-line flex flex-col gap-2.5">{mono && <span className="mono-label">{it[0]}</span>}<h4 className="font-display text-xl font-bold">{it[mono ? 1 : 0]}</h4><p className="text-muted-foreground">{it[mono ? 2 : 1]}</p></div>
  ))}</div>
);

export const Ways = () => <Section alt><Head eyebrow="Ways to collaborate" title={<>Six types of brand collaboration, <Em>one workflow.</Em></>} /><Grid3 items={COLLAB_TYPES} mono /></Section>;
export const Trust = () => <Section><Head eyebrow="Trust and safety" title={<>Built so both sides <Em>can say yes.</Em></>} /><Grid3 items={TRUST} /></Section>;

export function Live() {
  const [items, setItems] = useState([]);
  const [featured, setFeatured] = useState([]);
  useEffect(() => {
    api.get("/featured/creators", { params: { limit: 4 } }).then((r) => setFeatured(r.data)).catch(() => null);
    api.get("/discover/creators", { params: { scope: "smart", limit: 4 } }).then((r) => setItems(r.data.items)).catch(() => null);
  }, []);
  const list = featured.length ? featured : items;
  if (!list.length) return null;
  return (
    <Section className="!pt-0">
      <div className="flex items-end justify-between mb-8 gap-4"><div><p className="eyebrow">{featured.length ? "Featured creators" : "On RayCollab now"}</p><h2 className="font-display text-3xl font-bold mt-2">{featured.length ? "Sponsored placements" : "Creators to discover"}</h2></div>
        <Button variant="ghost" asChild><Link to="/discover/creators" data-testid="home-see-all-creators">See all →</Link></Button></div>
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">{list.map((c) => <ProfileCard key={c.id} item={c} publicMode />)}</div>
    </Section>
  );
}

export function AppBand({ onInstall }) {
  const { side } = usePrefs();
  return (
    <Section id="download" className="!pt-0">
      <div className="surface rounded-[36px] p-8 sm:p-14 grid lg:grid-cols-[1.2fr_.8fr] gap-10 items-center" style={{ background: "radial-gradient(70% 90% at 100% 0%, rgb(var(--creator-rgb) / .14), transparent 70%), radial-gradient(70% 90% at 0% 100%, rgb(var(--brand-rgb) / .14), transparent 70%), var(--surface)" }} data-testid="app-band">
        <div className="flex flex-col gap-5"><p className="eyebrow">The RayCollab app</p>
          <h2 className="font-display text-3xl sm:text-4xl lg:text-[3.2rem] leading-[1.05] font-bold">{side === "creator" ? <>Your next brand deal <Em>starts in the app.</Em></> : <>Your next creator is <Em>one tap away.</Em></>}</h2>
          <p className="lede">Brands and creators connect directly in the app. Matches, messages, approvals and payments stay in one thread.</p>
          <div className="flex flex-wrap gap-3">
            {[["Download on the", "App Store"], ["Get it on", "Google Play"]].map(([s, b]) => <button key={b} type="button" onClick={onInstall} data-testid={`store-${b.toLowerCase().replace(" ", "-")}`} className="flex flex-col items-start px-6 py-2.5 rounded-2xl border border-foreground bg-foreground text-background hover:bg-ray hover:border-ray hover:text-ink transition-colors text-left"><small className="text-[0.68rem] opacity-70">{s}</small><b className="text-lg">{b}</b></button>)}
          </div>
          <p className="text-sm text-ray-text">Install instantly on iOS and Android as an app — store listings use the same account.</p>
        </div>
        <ul className="border-t border-line">{[["AI match feed", "fit score + reasons"], ["Direct chat", "brand ↔ creator"], ["Briefs & agreements", "accepted in-app"], ["Content approval", "before go-live"], ["Protected payments", "released on delivery"], ["Campaign reports", "reach, saves, sales"]].map(([a, b]) => <li key={a} className="py-4 border-b border-line flex justify-between gap-4 font-semibold"><span>{a}</span><span className="mono-label text-right pt-1 normal-case tracking-normal">{b}</span></li>)}</ul>
      </div>
    </Section>
  );
}

export function Faq() {
  const [open, setOpen] = useState(0);
  return (
    <Section id="faq" alt>
      <Head eyebrow="Questions" title={<>Influencer marketing questions, <Em>answered.</Em></>} />
      <div className="rule-top max-w-[860px]">{FAQ.map(([q, a], i) => (
        <div key={q} className="border-b border-line">
          <button type="button" onClick={() => setOpen(open === i ? -1 : i)} aria-expanded={open === i} data-testid={`faq-${i}`} className="w-full text-left py-6 pr-11 relative font-display font-bold text-lg sm:text-xl leading-tight">{q}<span className="absolute right-1 top-5 text-2xl font-sans font-normal text-ray-text">{open === i ? "–" : "+"}</span></button>
          {open === i && <p className="text-muted-foreground pb-6 pr-11 max-w-[64ch]">{a}</p>}
        </div>
      ))}</div>
    </Section>
  );
}

export function Final() {
  return (
    <Section>
      <div className="flex flex-col gap-7 items-start"><p className="eyebrow">Get started</p><h2 className="font-display text-4xl sm:text-6xl lg:text-[5rem] leading-[1.02] font-bold">Start with <Em>one good match.</Em></h2>
        <p className="lede">Create a free account, or tell us what you are looking for and we will help you set up.</p>
        <div className="flex flex-wrap gap-3"><Button size="lg" className="rounded-full btn-glow px-7" asChild><Link to="/signup" data-testid="final-cta">Create your free account</Link></Button><Button size="lg" variant="outline" className="rounded-full px-7 bg-transparent border-line hover:border-foreground" asChild><Link to="/contact" data-testid="final-contact">Contact us</Link></Button></div></div>
    </Section>
  );
}
