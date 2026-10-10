import { useEffect, useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { ArrowRight, BadgeCheck, Bot, Building2, CheckCircle2, FileSearch, Globe2, Handshake, Languages, LineChart, MapPin, MessageSquareWarning, PenLine, Radar, ScanSearch, ShieldCheck, Sparkles, Tags, Wand2, BellRing, LifeBuoy, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { ProfileCard } from "@/components/cards";

const AI = [
  [Wand2, "Smart Onboarding", "Profile suggestions from approved public website info."],
  [Radar, "Creator & Brand Matching", "Explainable scores: city, category, budget, track record."],
  [PenLine, "Campaign Creator", "Natural language → editable campaign brief."],
  [Sparkles, "Proposal Writer", "Professional pitches in seconds."],
  [Tags, "Pricing Assistant", "Fee ranges from real evidence only."],
  [Languages, "Chat Assistant", "Draft, summarize and translate messages."],
  [FileSearch, "Content Checker", "Compare submissions with the brief."],
  [LineChart, "Analytics", "Plain-language performance reports."],
  [ScanSearch, "Risk Detection", "Flags anomalies for human review."],
  [MapPin, "Local Recommendations", "Nearby first, never hiding global fits."],
  [LifeBuoy, "Support Agent", "Answers FAQs, escalates to humans."],
  [MessageSquareWarning, "Contact-Sharing Detection", "Protects both sides before agreement."],
  [BellRing, "Notification Assistant", "Useful, non-spammy reminders."],
  [Bot, "AI Copilot", "Your marketplace assistant, on every page."],
];

const SCOPES = ["Same city", "Nearby · 50 km", "Same state", "Same country", "Worldwide", "Remote"];

function Hero({ stats }) {
  const navigate = useNavigate();
  return (
    <section className="relative overflow-hidden grid-bg">
      <div className="absolute -top-40 -left-40 h-[520px] w-[520px] rounded-full bg-blue-600/20 blur-[120px]" />
      <div className="absolute top-20 right-0 h-[380px] w-[380px] rounded-full bg-cyan-500/10 blur-[120px]" />
      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-16 sm:pt-24 pb-20 grid lg:grid-cols-12 gap-12 items-center">
        <div className="lg:col-span-7 space-y-8">
          <p className="eyebrow reveal">AI-first creator marketplace · Local & global</p>
          <h1 className="font-display text-5xl sm:text-6xl lg:text-7xl font-extrabold tracking-tight leading-[1.02] reveal reveal-1" data-testid="hero-title">
            Connect.<br />Create.<br /><span className="text-electric">Amplify.</span>
          </h1>
          <p className="text-base sm:text-lg text-slate-300 max-w-xl reveal reveal-2">
            RayCollab matches brands and creators by city, category and fit — then runs the whole collaboration: invitations, negotiation, agreement, content approval and genuine reviews.
          </p>
          <div className="flex flex-wrap gap-3 reveal reveal-3">
            <Button size="lg" className="rounded-full btn-glow px-7" onClick={() => navigate("/signup?role=brand")} data-testid="hero-brand-cta"><Building2 className="h-4 w-4" />I'm a brand</Button>
            <Button size="lg" variant="outline" className="rounded-full px-7 bg-white text-[#070D1E] hover:bg-slate-100 border-white" onClick={() => navigate("/signup?role=creator")} data-testid="hero-creator-cta"><UserRound className="h-4 w-4" />I'm a creator</Button>
            <Button size="lg" variant="ghost" className="rounded-full" onClick={() => navigate("/discover/creators")} data-testid="hero-explore-cta">Explore creators <ArrowRight className="h-4 w-4" /></Button>
          </div>
          {stats && (
            <div className="flex flex-wrap gap-8 pt-4 reveal reveal-4" data-testid="hero-stats">
              {[["Creators", stats.creators], ["Brands", stats.brands], ["Live campaigns", stats.active_campaigns], ["Cities", stats.cities]].map(([l, v]) => (
                <div key={l}><p className="font-display text-3xl font-semibold">{v}</p><p className="text-xs uppercase tracking-wider text-slate-500">{l}</p></div>
              ))}
            </div>
          )}
        </div>
        <div className="lg:col-span-5 relative h-[440px] sm:h-[520px] reveal reveal-2">
          <img src="/images/demo/creator1.jpg" alt="Creator" className="absolute right-0 top-0 h-[78%] w-[62%] object-cover rounded-[28px] ring-1 ring-white/10" />
          <img src="/images/demo/creator6.jpg" alt="Creator" className="absolute left-0 bottom-0 h-[56%] w-[48%] object-cover rounded-[28px] ring-1 ring-white/10" />
          <div className="absolute left-4 top-12 surface px-4 py-3 float-slow">
            <p className="text-xs text-slate-400">Location match</p>
            <p className="font-medium flex items-center gap-2"><MapPin className="h-4 w-4 text-cyan-400" />Same city first</p>
          </div>
          <div className="absolute right-6 bottom-10 surface px-4 py-3 float-slow" style={{ animationDelay: "1.2s" }}>
            <p className="text-xs text-slate-400">Trust</p>
            <p className="font-medium flex items-center gap-2"><BadgeCheck className="h-4 w-4 text-sky-400" />Verified Creator</p>
          </div>
          <div className="absolute left-[38%] top-[52%] surface px-4 py-3 float-slow" style={{ animationDelay: "2.2s" }}>
            <p className="font-medium flex items-center gap-2 text-sm"><Handshake className="h-4 w-4 text-emerald-400" />Agreement formed</p>
          </div>
        </div>
      </div>
    </section>
  );
}

function TwoWay() {
  const flows = [
    ["Brand-initiated", ["Create a campaign (or let AI draft the brief)", "AI recommends matching creators nearby and worldwide", "Invite, negotiate offers and counteroffers", "Agree terms under a non-circumvention agreement", "Approve content per milestone, then review"]],
    ["Creator-initiated", ["Publish a collaboration proposal", "AI suggests brands in your city and category", "Invite brands — interested brands respond", "Negotiate, agree and deliver", "Build a genuine, verified reputation"]],
  ];
  return (
    <section className="bg-white text-[#070D1E]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-24 grid lg:grid-cols-12 gap-12">
        <div className="lg:col-span-4">
          <p className="eyebrow !text-blue-600">Two-way marketplace</p>
          <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight mt-3">Either side can start the deal.</h2>
          <p className="mt-4 text-slate-600">Brands and creators both create campaigns, invite each other and negotiate on equal footing.</p>
          <Button className="mt-8 rounded-full" asChild data-testid="twoway-how-link"><Link to="/how-it-works">See how it works <ArrowRight className="h-4 w-4" /></Link></Button>
        </div>
        <div className="lg:col-span-8 grid md:grid-cols-2 gap-6">
          {flows.map(([title, steps]) => (
            <div key={title} className="rounded-3xl border border-slate-200 p-8 hover:border-blue-500 transition-colors">
              <p className="font-display text-xl font-semibold">{title}</p>
              <ol className="mt-6 space-y-4">
                {steps.map((s, i) => (
                  <li key={s} className="flex gap-4 text-sm text-slate-700"><span className="font-mono text-blue-600 w-6">{String(i + 1).padStart(2, "0")}</span>{s}</li>
                ))}
              </ol>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function Location() {
  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-24 grid lg:grid-cols-2 gap-14 items-center">
      <div className="relative">
        <img src="/images/hero-studio.jpg" alt="Creator studio" className="rounded-[28px] h-[420px] w-full object-cover ring-1 ring-white/10" />
        <div className="absolute -bottom-6 left-6 right-6 surface p-5">
          <p className="text-xs text-slate-400 mb-3">Search radius</p>
          <div className="flex flex-wrap gap-2">{SCOPES.map((s, i) => <span key={s} className={`rounded-full px-3 py-1 text-xs border ${i === 0 ? "bg-blue-600 border-blue-500" : "border-white/10 text-slate-300"}`}>{s}</span>)}</div>
        </div>
      </div>
      <div className="space-y-6">
        <p className="eyebrow">Location intelligence</p>
        <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight">Local first. Global when it fits.</h2>
        <p className="text-slate-400">Creators list their base city, service cities, travel and remote availability. Brands add branches and multiple target cities. RayCollab prioritises nearby compatible matches — and still shows the best remote and international fits.</p>
        <ul className="space-y-3">
          {["Standardized international city search", "Creator location kept separate from audience location", "Optional, permission-based location detection"].map((t) => (
            <li key={t} className="flex gap-3 text-sm text-slate-300"><CheckCircle2 className="h-4 w-4 text-cyan-400 mt-0.5" />{t}</li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function AIGrid() {
  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-24">
      <div className="max-w-2xl mb-12">
        <p className="eyebrow">AI automation engine</p>
        <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight mt-3">14 AI capabilities. Humans keep the final say.</h2>
        <p className="text-slate-400 mt-4">AI drafts, matches and flags. Contracts, payments and verification decisions stay with authorized people — and AI never invents metrics or reviews.</p>
      </div>
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {AI.map(([Icon, title, text], i) => (
          <div key={title} className={`surface surface-hover p-6 ${i === 0 || i === 1 ? "lg:col-span-2" : ""}`} data-testid={`ai-feature-${i}`}>
            <Icon className="h-5 w-5 text-cyan-400" />
            <p className="font-display font-semibold mt-4">{title}</p>
            <p className="text-sm text-slate-400 mt-1">{text}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

function Nearby() {
  const [items, setItems] = useState([]);
  useEffect(() => { api.get("/discover/creators", { params: { scope: "smart", limit: 4 } }).then((r) => setItems(r.data.items)).catch(() => null); }, []);
  if (!items.length) return null;
  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
      <div className="flex items-end justify-between mb-8 gap-4">
        <div>
          <p className="eyebrow">On RayCollab now</p>
          <h2 className="font-display text-3xl font-bold tracking-tight mt-2">Creators to discover</h2>
        </div>
        <Button variant="ghost" asChild><Link to="/discover/creators" data-testid="home-see-all-creators">See all <ArrowRight className="h-4 w-4" /></Link></Button>
      </div>
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">{items.map((c) => <ProfileCard key={c.id} item={c} publicMode />)}</div>
    </section>
  );
}

function Trust() {
  const items = [
    [BadgeCheck, "Verified badges", "Separate Verified Brand and Verified Creator checks, reviewed by admins."],
    [ShieldCheck, "Genuine reviews", "Mutual reviews only after a real completed collaboration."],
    [MessageSquareWarning, "Anti-circumvention", "Contact sharing is hidden before agreement, with appeals."],
    [Globe2, "Secure payments next", "Provider-managed payments and payouts arrive in the next phase."],
  ];
  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
      <div className="surface p-8 sm:p-12 grain grid md:grid-cols-4 gap-8">
        {items.map(([Icon, t, d]) => (
          <div key={t}><Icon className="h-6 w-6 text-blue-400" /><p className="font-display font-semibold mt-4">{t}</p><p className="text-sm text-slate-400 mt-1">{d}</p></div>
        ))}
      </div>
      <div className="mt-16 text-center space-y-6">
        <h2 className="font-display text-3xl sm:text-5xl font-bold tracking-tight">Ready to <span className="text-electric">amplify</span>?</h2>
        <Button size="lg" className="rounded-full btn-glow px-8" asChild><Link to="/signup" data-testid="final-cta">Create your free account</Link></Button>
      </div>
    </section>
  );
}

export default function Home() {
  const [stats, setStats] = useState(null);
  useEffect(() => { api.get("/public/stats").then((r) => setStats(r.data)).catch(() => null); }, []);
  return (
    <div data-testid="home-page">
      <Hero stats={stats} />
      <TwoWay />
      <Location />
      <Nearby />
      <AIGrid />
      <Trust />
    </div>
  );
}
