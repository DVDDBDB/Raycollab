import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { usePrefs } from "@/context/PrefsContext";
import { api } from "@/lib/api";
import { PROBLEMS, STEPS } from "./data";

export const Wrap = ({ children, className = "" }) => <div className={`max-w-[1160px] mx-auto px-5 sm:px-6 ${className}`}>{children}</div>;
export const Section = ({ id, alt, children, className = "" }) => (
  <section id={id} className={`py-20 md:py-[104px] ${alt ? "bg-bg2 border-y border-line" : ""} ${className}`}><Wrap>{children}</Wrap></section>
);
export const Head = ({ eyebrow, title, lede }) => (
  <div className="flex flex-col gap-4 mb-12">
    <p className="eyebrow">{eyebrow}</p>
    <h2 className="font-display text-3xl sm:text-4xl lg:text-[3.2rem] leading-[1.05] font-bold">{title}</h2>
    {lede && <p className="lede">{lede}</p>}
  </div>
);
export const Em = ({ children }) => <em className="em">{children}</em>;

export function SideSwitch({ className = "" }) {
  const { side, setSide } = usePrefs();
  return (
    <div className={`inline-flex p-1 rounded-full border border-line bg-bg2 ${className}`} role="group" aria-label="Choose your side">
      {[["brand", "I'm a brand"], ["creator", "I'm a creator"]].map(([k, l]) => (
        <button key={k} type="button" aria-pressed={side === k} onClick={() => setSide(k)} data-testid={`side-${k}`}
          className={`px-4 py-2 rounded-full text-sm font-semibold transition-colors ${side === k ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground"}`}>{l}</button>
      ))}
    </div>
  );
}

export function Hero({ onInstall }) {
  const { side } = usePrefs();
  const [sample, setSample] = useState(null);
  useEffect(() => { api.get("/discover/creators", { params: { scope: "smart", limit: 1, category: "Food" } }).then((r) => setSample(r.data.items[0])).catch(() => null); }, []);
  const brand = side === "brand";
  return (
    <div className="pt-12 pb-10 md:pt-[72px] relative" style={{ background: "radial-gradient(60% 55% at 85% 0%, rgb(var(--side-rgb) / 0.16), transparent 70%)" }} id="top">
      <Wrap className="grid lg:grid-cols-[1.15fr_.85fr] gap-10 lg:gap-14 items-center">
        <div className="flex flex-col gap-7 min-w-0">
          <SideSwitch className="self-start reveal" />
          <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl xl:text-[5rem] leading-[1.04] font-bold reveal reveal-1" data-testid="hero-title">
            {brand ? <>Find the creator your customers <Em>already trust.</Em></> : <>Get found by brands that <Em>fit your niche.</Em></>}
          </h1>
          <p className="lede reveal reveal-2">{brand ? "RayCollab is an AI-powered influencer marketing platform that matches brands with creators whose audience is their audience. Brief, chat, approve content and pay inside one app." : "RayCollab reads your niche, your audience and your past work, then puts you in front of brands looking for exactly that. Pitch, chat and get paid in one app."}</p>
          <div className="flex flex-wrap gap-3 reveal reveal-3">
            <Button size="lg" className="rounded-full btn-glow px-7" asChild><Link to={`/signup?role=${side}`} data-testid="hero-primary-cta">Start free as a {side}</Link></Button>
            <Button size="lg" variant="outline" className="rounded-full px-7 bg-transparent border-line hover:border-foreground" asChild><a href="#ai" data-testid="hero-ai-cta">Try the AI Studio</a></Button>
            <Button size="lg" variant="ghost" className="rounded-full" onClick={onInstall} data-testid="hero-app-cta">Get the app <ArrowRight className="h-4 w-4" /></Button>
          </div>
        </div>
        <div className="surface p-6 flex flex-col gap-4 reveal reveal-2" aria-label="Sample match" data-testid="hero-match-card">
          <div className="flex justify-between mono-label"><span>Smart Match</span><span>{sample ? "Live from RayCollab" : "Sample"}</span></div>
          <div className="flex gap-3.5 items-center p-3.5 rounded-2xl border border-line bg-bg2">
            <div className="h-11 w-11 rounded-xl bg-brand grid place-items-center font-bold text-ink">C</div>
            <div><b className="block">Café in Ahmedabad</b><span className="text-sm text-muted-foreground">Wants weekend footfall · ₹10k–50k per creator</span></div>
          </div>
          <div className="beam-line px-2"><span className="score-pill text-xl">{sample?.match?.score ? Math.max(sample.match.score, 72) : 92}%<small className="font-mono text-[0.68rem] tracking-widest ml-1.5">FIT</small></span></div>
          <div className="flex gap-3.5 items-center p-3.5 rounded-2xl border border-line bg-bg2">
            <div className="h-11 w-11 rounded-full bg-creator grid place-items-center font-bold text-ink">{(sample?.name || "S")[0]}</div>
            <div><b className="block">{sample?.name || "Street-food reviewer"}</b><span className="text-sm text-muted-foreground">{sample ? `${sample.location?.city} · ${(sample.profile?.categories || []).slice(0, 2).join(", ")}` : "42K followers · 6.1% engagement · Gujarati, Hindi"}</span></div>
          </div>
          <ul className="grid gap-1.5 text-sm text-muted-foreground">
            {(sample?.match?.reasons?.slice(0, 3) || ["Most of the creator's audience lives in Ahmedabad", "Food is their only niche, with Reels as the strongest format", "Their usual rate sits inside the brand's budget"]).map((r) => (
              <li key={r} className="flex gap-2.5"><span className="mt-[0.62em] h-1.5 w-1.5 rounded-full bg-ray shrink-0" />{r}</li>
            ))}
          </ul>
        </div>
      </Wrap>
      <div className="marquee mt-12" aria-hidden="true"><div>{[...Array(2)].flatMap((_, k) => ["Food & dining", "Fashion & beauty", "Health & wellness", "Fitness", "Tech & apps", "Home & real estate", "Travel & local", "Finance & business", "Parenting & education", "Regional language"].map((n) => <span key={k + n}>{n}</span>))}</div></div>
    </div>
  );
}

export function BigTag() {
  return (
    <Section className="!pb-0">
      <div className="bigtag text-4xl sm:text-6xl lg:text-[5.4rem] mb-11" role="img" aria-label="Connect. Create. Amplify." data-testid="bigtag"><span>Connect.</span><span>Create.</span><span>Amplify.</span></div>
      <div className="grid md:grid-cols-3 gap-8">
        {[["Connect", "AI matches brands and creators who share the same audience."], ["Create", "Brief, shoot and approve the content together in one thread."], ["Amplify", "Measure what worked, boost it, and run the next one faster."]].map(([t, d]) => (
          <div key={t} className="border-t border-line pt-5 flex flex-col gap-2.5"><span className="mono-label">{t}</span><p className="text-muted-foreground max-w-[30ch]">{d}</p></div>
        ))}
      </div>
    </Section>
  );
}

export function About() {
  const facts = [["Brand", "RayCollab"], ["Company", "Raycollab Media"], ["Category", "AI influencer marketing platform and creator marketplace"], ["Built for", "Brands, influencers and content creators, and the agencies that manage them"], ["AI tools", "Smart Match, Brief Writer, Fair Rate Guide, Audience Check, Content Ideas, Campaign Forecast + 14 more inside the app"], ["Payments", "Protected via Razorpay, released on delivery"], ["Available on", "Web, iOS and Android (installable app)"], ["Tagline", "Connect. Create. Amplify."]];
  return (
    <Section id="about">
      <div className="grid lg:grid-cols-[.9fr_1.1fr] gap-11 items-start">
        <div className="flex flex-col gap-4"><p className="eyebrow">About</p><h2 className="font-display text-3xl sm:text-4xl lg:text-[3.2rem] leading-[1.05] font-bold">What is <Em>RayCollab?</Em></h2>
          <p className="lede">RayCollab is an AI-powered influencer marketing platform by Raycollab Media. It matches brands with creators by niche, audience, language and budget, then handles the brief, chat, content approval and payment in one app.</p></div>
        <div className="surface p-6 sm:p-8 flex flex-col gap-5"><span className="mono-label">Key facts</span>
          <dl className="border-t border-line">{facts.map(([k, v]) => <div key={k} className="grid sm:grid-cols-[130px_1fr] gap-1 sm:gap-4 py-3.5 border-b border-line"><dt className="mono-label pt-1">{k}</dt><dd>{v}</dd></div>)}</dl></div>
      </div>
    </Section>
  );
}

export function Problem() {
  return (
    <Section className="!pt-0">
      <Head eyebrow="The problem" title={<>Collaborations break in the <Em>same five places.</Em></>} lede="Most brand and creator deals still run on hashtags, DMs and guesswork. RayCollab replaces each weak point with one clear step." />
      <div className="hidden md:grid grid-cols-[1fr_40px_1fr] gap-4 pb-3 mono-label"><span>Today</span><span /><span>With RayCollab</span></div>
      <div className="rule-top">
        {PROBLEMS.map(([old, nu]) => (
          <div key={nu} className="grid md:grid-cols-[1fr_40px_1fr] gap-1.5 md:gap-4 items-center py-5 border-b border-line">
            <div className="text-muted-foreground line-through decoration-line">{old}</div><div className="hidden md:block h-px ray-gradient" />
            <div className="font-display font-bold text-lg sm:text-xl leading-tight">{nu}</div>
          </div>
        ))}
      </div>
    </Section>
  );
}

const SCREENS = [
  <><h4 className="font-display text-xl font-bold">Your profile</h4><div className="surface-2 p-3 flex flex-col gap-1.5"><div className="flex justify-between items-center"><b>Street-food reviewer</b><span className="score-pill !py-0.5 !px-2.5 text-xs">Verified</span></div><small className="text-muted-foreground">Ahmedabad · Instagram, YouTube</small><div className="flex flex-wrap gap-1.5">{["Food", "Gujarati", "Hindi", "Reels"].map((c) => <span key={c} className="text-[0.7rem] px-2.5 py-1 rounded-full border border-line text-muted-foreground">{c}</span>)}</div></div><div className="surface-2 p-3 flex flex-col gap-1.5">{[["Followers", "42K"], ["Engagement", "6.1%"], ["Audience in Gujarat", "78%"]].map(([k, v]) => <div key={k} className="flex justify-between"><span>{k}</span><b>{v}</b></div>)}</div><div className="surface-2 p-3"><div className="flex justify-between text-xs text-muted-foreground mb-1.5"><span>Profile strength</span><span>90%</span></div><div className="bar"><i style={{ width: "90%" }} /></div></div></>,
  <><h4 className="font-display text-xl font-bold">Matches for you</h4>{[["Café in Ahmedabad", "Footfall · ₹10k–50k", 92], ["Snack brand", "Awareness · ₹25k", 81], ["Cloud kitchen", "Sales · ₹15k", 74]].map(([n, m, s]) => <div key={n} className="surface-2 p-3 flex justify-between items-center"><div><b className="block text-sm">{n}</b><small className="text-muted-foreground">{m}</small></div><span className="score-pill !py-0.5 !px-2.5 text-xs">{s}%</span></div>)}</>,
  <><h4 className="font-display text-xl font-bold">Brief</h4><div className="surface-2 p-3 text-sm flex flex-col gap-1.5"><div className="flex justify-between"><span>Fee</span><b>₹18,000</b></div><div className="flex justify-between"><span>Deliverables</span><b>1 Reel + 3 Stories</b></div><div className="flex justify-between"><span>Go-live</span><b>14 Jun</b></div><div className="flex justify-between"><span>Usage</span><b>90 days</b></div></div><div className="mt-auto grid grid-cols-2 gap-2"><div className="text-center py-2.5 rounded-full bg-foreground text-background font-semibold text-sm">Accept</div><div className="text-center py-2.5 rounded-full border border-line font-semibold text-sm">Counter</div></div></>,
  <><h4 className="font-display text-xl font-bold">Draft review</h4><div className="flex-1 min-h-[120px] rounded-2xl grid place-items-center" style={{ background: "linear-gradient(160deg, rgb(var(--brand-rgb) / .4), rgb(var(--creator-rgb) / .4))" }}><span className="border-l-[18px] border-l-foreground border-y-[11px] border-y-transparent" /></div><div className="surface-2 p-3 text-sm"><b>Caption</b><p className="text-muted-foreground text-xs mt-1">Weekend plans sorted. Show this reel at the counter for 15% off. #ad</p></div><div className="grid grid-cols-2 gap-2"><div className="text-center py-2.5 rounded-full bg-foreground text-background font-semibold text-sm">Approve</div><div className="text-center py-2.5 rounded-full border border-line font-semibold text-sm">Request change</div></div></>,
  <><h4 className="font-display text-xl font-bold">Report</h4>{[["Reach", "38,400"], ["Saves", "1,120"], ["Coupon uses", "214"]].map(([k, v]) => <div key={k} className="border-t border-foreground pt-2"><div className="font-display text-2xl font-bold">{v}</div><small className="text-muted-foreground">{k}</small></div>)}<div className="surface-2 p-3 text-sm flex justify-between"><span>Payout released</span><b className="text-emerald-500">₹16,200</b></div></>,
];

export function HowItWorks() {
  const { side } = usePrefs();
  const [step, setStep] = useState(0);
  const steps = STEPS[side] || STEPS.brand;
  return (
    <Section id="how" alt>
      <Head eyebrow="How it works" title={<>How RayCollab works, <Em>in five steps.</Em></>} lede="Select a step to see what happens in the app." />
      <div className="grid lg:grid-cols-[1fr_320px] gap-10 lg:gap-16 items-start">
        <div className="rule-top" role="tablist">
          {steps.map(([t, d], i) => (
            <button key={t} role="tab" aria-selected={step === i} onClick={() => setStep(i)} data-testid={`how-step-${i}`} className="w-full text-left grid sm:grid-cols-[64px_1fr] gap-2 py-5 border-b border-line cursor-pointer">
              <span className={`font-mono text-xs tracking-widest pt-2 ${step === i ? "text-ray-text" : "text-muted-foreground"}`}>STEP {i + 1}</span>
              <span><h3 className={`font-display text-xl sm:text-2xl font-bold ${step === i ? "" : "text-muted-foreground"}`}>{t}</h3>{step === i && <p className="text-muted-foreground mt-2.5 max-w-[52ch]">{d}</p>}</span>
            </button>
          ))}
        </div>
        <div className="phone lg:sticky lg:top-28" aria-live="polite" data-testid="how-phone"><div className="phone-in"><span className="mono-label text-center text-[0.62rem]">Sample screen</span><div className="flex flex-col gap-3 flex-1 min-h-0">{SCREENS[step]}</div></div></div>
      </div>
    </Section>
  );
}
