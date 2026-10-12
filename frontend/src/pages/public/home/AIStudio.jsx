import { useMemo, useState } from "react";
import { Loader2, Sparkles, Copy } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { api, errMsg } from "@/lib/api";
import { AINote } from "@/components/common";
import { Section, Head, Em } from "./Sections";
import { INDUSTRIES, GOALS, BUDGETS, LANGS, sampleMatch, sampleBrief, inr, fol, big, rate, tierOf, AUDIENCE_SAMPLES, IDEAS, IDEA_TIPS, FORECAST_TIERS } from "./data";

const TOOLS = [
  ["Smart Match", "Scores every brand and creator pair and shows the reasons, so nobody has to trust a black box.", ["Niche and content category", "Audience overlap by city and language", "Budget against the creator's usual rate", "Creator tier against the campaign goal"]],
  ["Brief Writer", "Turns a few choices into a complete brief that a creator can say yes or no to.", ["Objective and key message", "Deliverables and dates", "Do's, don'ts and disclosure"]],
  ["Fair Rate Guide", "Suggests a price range so both sides open with a reasonable number. Creators see what to charge. Brands see what to expect.", ["Follower tier", "Engagement rate", "Content format"]],
  ["Audience Check", "Flags fake followers, engagement pods and sudden spikes before anyone commits money.", ["Follower growth pattern", "Comment quality and repeat commenters", "Audience location against the creator's city"]],
  ["Content Ideas", "Suggests hooks that suit the brand's message and the creator's own style, so the first draft is closer to right.", ["Niche and format", "The campaign brief", "What has worked for the creator before"]],
  ["Campaign Forecast", "Estimates reach, engagement and cost before launch, then reports the actual numbers once content is live.", ["Number and tier of creators", "Typical reach and engagement per tier", "Suggested rates"]],
];

export const Sel = ({ label, value, onChange, options, testid }) => (
  <label className="flex flex-col gap-1.5 text-[0.82rem] font-semibold min-w-0">{label}
    <select value={value} onChange={(e) => onChange(e.target.value)} data-testid={testid} className="font-medium text-base px-3.5 py-3 rounded-xl border border-line bg-bg2 text-foreground w-full">
      {options.map((o) => (Array.isArray(o) ? <option key={o[0]} value={o[0]}>{o[1]}</option> : <option key={o} value={o}>{o}</option>))}
    </select>
  </label>
);
export const Txt = ({ label, value, onChange, testid, placeholder }) => (
  <label className="flex flex-col gap-1.5 text-[0.82rem] font-semibold min-w-0">{label}
    <input value={value} onChange={(e) => onChange(e.target.value)} data-testid={testid} placeholder={placeholder} className="font-medium text-base px-3.5 py-3 rounded-xl border border-line bg-bg2 text-foreground w-full" />
  </label>
);
export const Range = ({ label, value, onChange, min, max, step = 1, display, testid }) => (
  <label className="flex flex-col gap-1.5 text-[0.82rem] font-semibold">{label}: <span className="font-mono font-normal">{display}</span>
    <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(+e.target.value)} data-testid={testid} className="w-full" />
  </label>
);
export const Kpi = ({ value, label }) => <div className="border-t border-foreground pt-3 min-w-0"><div className="font-display text-xl sm:text-2xl font-bold leading-tight break-words">{value}</div><small className="text-muted-foreground text-xs block mt-1">{label}</small></div>;
export const Fine = ({ children }) => <p className="text-xs text-muted-foreground">{children}</p>;

export function LiveAI({ tool, inputs, render, label = "Run with live AI", testid }) {
  const [busy, setBusy] = useState(false);
  const [out, setOut] = useState(null);
  const run = async () => {
    setBusy(true); setOut(null);
    try { const { data } = await api.post(`/ai/studio/${tool}`, { inputs }); setOut(data); } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  };
  return (
    <div className="space-y-3 pt-3 border-t border-line">
      <Button type="button" size="sm" className="rounded-full btn-ray" onClick={run} disabled={busy} data-testid={testid || `studio-live-${tool}`}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}{label}</Button>
      {out && <div className="rounded-2xl border border-ray/40 bg-ray/5 p-4 text-sm space-y-2" data-testid={`studio-live-${tool}-result`}>{render(out)}<AINote>Live AI on your inputs. Sign up to run it on real profiles, campaigns and agreements.</AINote></div>}
    </div>
  );
}

function MatchDemo() {
  const [f, setF] = useState({ ind: "food", goal: "footfall", bud: "1", lang: "gu" });
  const rows = useMemo(() => sampleMatch(f.ind, f.goal, +f.bud, f.lang), [f]);
  return (
    <div className="flex flex-col gap-4">
      <div className="grid sm:grid-cols-2 gap-3">
        <Sel label="Industry" value={f.ind} onChange={(v) => setF({ ...f, ind: v })} options={INDUSTRIES} testid="studio-match-industry" />
        <Sel label="Campaign goal" value={f.goal} onChange={(v) => setF({ ...f, goal: v })} options={GOALS} testid="studio-match-goal" />
        <Sel label="Budget per creator" value={f.bud} onChange={(v) => setF({ ...f, bud: v })} options={BUDGETS.map((b, i) => [String(i), b])} testid="studio-match-budget" />
        <Sel label="Audience language" value={f.lang} onChange={(v) => setF({ ...f, lang: v })} options={LANGS} testid="studio-match-lang" />
      </div>
      <div className="grid gap-2.5" data-testid="studio-match-results">
        {rows.map((r, i) => (
          <div key={r.name} className={`grid grid-cols-[62px_1fr] gap-4 p-3.5 rounded-2xl border bg-bg2 ${i === 0 ? "border-ray" : "border-line"}`}>
            <div><div className="font-semibold text-2xl leading-none tabular-nums">{r.score}%</div><div className="bar mt-2"><i style={{ width: `${r.score}%` }} /></div></div>
            <div><b>{r.name}</b><div className="text-sm text-muted-foreground tabular-nums">{r.city} · {r.tier} · {r.followers} followers · {r.er.toFixed(1)}% engagement</div><div className="text-sm mt-1">{r.why.length ? r.why.join(" · ") : "Weak fit on niche, budget and language"}</div></div>
          </div>
        ))}
      </div>
      <Fine>Top 3 of 14 sample profiles. Demo data, not real creators.</Fine>
      <LiveAI tool="match" inputs={{ industry: f.ind, goal: f.goal, budget: BUDGETS[+f.bud], language: f.lang, candidates: rows }} render={(o) => <>{(o.results || []).map((r) => <p key={r.name}><b>{r.name}</b> — {r.score}% · {(r.reasons || []).join(" · ")}{r.caution ? <span className="text-muted-foreground"> · {r.caution}</span> : null}</p>)}<p className="text-ray-text">{o.insight}</p></>} />
    </div>
  );
}

function BriefDemo() {
  const [f, setF] = useState({ name: "Your brand", goal: "footfall", del: "1 Reel + 3 Stories", tone: "Friendly and local" });
  const text = sampleBrief(f.name.trim() || "Your brand", f.goal, f.del, f.tone);
  const copy = () => navigator.clipboard?.writeText(text).then(() => toast.success("Brief copied"));
  return (
    <div className="flex flex-col gap-4">
      <div className="grid sm:grid-cols-2 gap-3">
        <Txt label="Brand or product" value={f.name} onChange={(v) => setF({ ...f, name: v.slice(0, 40) })} testid="studio-brief-name" />
        <Sel label="Goal" value={f.goal} onChange={(v) => setF({ ...f, goal: v })} options={GOALS} testid="studio-brief-goal" />
        <Sel label="Deliverables" value={f.del} onChange={(v) => setF({ ...f, del: v })} options={["1 Reel + 3 Stories", "2 Reels", "1 YouTube video + 1 Short", "3 UGC videos for ads"]} testid="studio-brief-deliverables" />
        <Sel label="Tone" value={f.tone} onChange={(v) => setF({ ...f, tone: v })} options={["Friendly and local", "Premium and polished", "Funny and casual", "Expert and informative"]} testid="studio-brief-tone" />
      </div>
      <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed surface-2 p-4 max-h-[340px] overflow-auto" data-testid="studio-brief-output">{text}</pre>
      <div><Button type="button" size="sm" variant="outline" className="rounded-full bg-transparent border-line" onClick={copy} data-testid="studio-brief-copy"><Copy className="h-4 w-4" />Copy brief</Button></div>
      <LiveAI tool="brief" inputs={f} render={(o) => <><p className="font-display font-bold">{o.title}</p><p><b>Objective:</b> {o.objective}</p><p><b>Deliverables:</b> {(o.deliverables || []).join("; ")}</p><p><b>Key message:</b> {o.key_message}</p><p><b>Do:</b> {(o.dos || []).join(" · ")}</p><p><b>Don't:</b> {(o.donts || []).join(" · ")}</p><p><b>Measurement:</b> {o.measurement}</p><p><b>Usage rights:</b> {o.usage_rights}</p><p><b>Disclosure:</b> {o.disclosure}</p></>} />
    </div>
  );
}

function RateDemo() {
  const [f, setF] = useState({ F: 54, e: 6.1, m: "1" });
  const followers = 1000 * Math.pow(10, (f.F / 100) * 3);
  const r = rate(followers, f.e, +f.m);
  const tier = tierOf(followers);
  const typ = { Nano: 7, Micro: 4.5, Macro: 3, Mega: 2 }[tier];
  const fmt = { "1": "Instagram Reel", "0.35": "Story set (3 frames)", "0.6": "Static post or carousel", "1.8": "YouTube video" };
  return (
    <div className="flex flex-col gap-4">
      <Range label="Followers" value={f.F} onChange={(v) => setF({ ...f, F: v })} min={0} max={100} display={fol(followers)} testid="studio-rate-followers" />
      <Range label="Engagement rate" value={f.e} onChange={(v) => setF({ ...f, e: v })} min={1} max={12} step={0.1} display={`${f.e.toFixed(1)}%`} testid="studio-rate-engagement" />
      <Sel label="Format" value={f.m} onChange={(v) => setF({ ...f, m: v })} options={Object.entries(fmt)} testid="studio-rate-format" />
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3" data-testid="studio-rate-output"><Kpi value={`${inr(r * 0.75)} – ${inr(r * 1.25)}`} label="Suggested range per deliverable" /><Kpi value={tier} label="Creator tier" /><Kpi value={f.e >= typ * 1.2 ? "Above average" : f.e <= typ * 0.75 ? "Below average" : "Average"} label="Engagement for this tier" /></div>
      <Fine>Illustrative estimate. Real rates vary by niche, city and usage rights.</Fine>
      <LiveAI tool="rate" inputs={{ followers: Math.round(followers), engagement_pct: f.e, format: fmt[f.m] }} render={(o) => <><p className="font-display text-xl font-bold">₹{o.range?.low?.toLocaleString("en-IN")} – ₹{o.range?.high?.toLocaleString("en-IN")} <span className="text-sm font-sans font-normal text-muted-foreground">· {o.tier} · {o.engagement_read}</span></p><ul className="list-disc pl-5">{(o.factors || []).map((x) => <li key={x}>{x}</li>)}</ul><p className="text-muted-foreground">{o.note}</p></>} />
    </div>
  );
}

function AudienceDemo() {
  const [i, setI] = useState(0);
  const a = AUDIENCE_SAMPLES[i];
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-2" role="group">{AUDIENCE_SAMPLES.map((s, j) => <button key={s.label} type="button" aria-pressed={i === j} onClick={() => setI(j)} data-testid={`studio-audience-${j}`} className={`pill-tab !py-2 !px-3.5 text-sm ${i === j ? "on" : ""}`}>{s.label}</button>)}</div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" data-testid="studio-audience-output"><Kpi value={`${a.s}/100`} label="Audience quality score" /><div className="border-t border-foreground pt-3"><div className="font-semibold">{a.v}</div><small className="text-muted-foreground text-xs">{a.w}</small></div></div>
      <div className="grid gap-3">{a.r.map(([l, v]) => <div key={l} className="grid grid-cols-[1fr_44px] sm:grid-cols-[150px_1fr_44px] gap-3 items-center text-sm tabular-nums"><span>{l}</span><div className="bar col-span-2 sm:col-span-1 order-3 sm:order-none"><i style={{ width: `${v}%` }} /></div><span>{v}%</span></div>)}</div>
      <Fine>Three sample reports. Demo data.</Fine>
      <LiveAI tool="audience" inputs={{ profile: a.label, followers: "42K", engagement_pct: 6.1, growth_pattern: a.w, signals: Object.fromEntries(a.r) }} render={(o) => <><p className="font-display text-xl font-bold">{o.score}/100 · {o.verdict}</p><p>{o.why}</p>{(o.rows || []).map((r) => <p key={r.label}><b>{r.label}</b> {r.value}% — {r.note}</p>)}<p className="text-ray-text">{o.advice}</p></>} />
    </div>
  );
}

function IdeasDemo() {
  const [f, setF] = useState({ n: "food", fmt: "reel" });
  return (
    <div className="flex flex-col gap-4">
      <div className="grid sm:grid-cols-2 gap-3"><Sel label="Niche" value={f.n} onChange={(v) => setF({ ...f, n: v })} options={INDUSTRIES.map(([k, l]) => [k, l.replace("Restaurant & food", "Food & dining").replace("Clinic & wellness", "Health & wellness").replace("Real estate & interiors", "Home & real estate")])} testid="studio-ideas-niche" /><Sel label="Format" value={f.fmt} onChange={(v) => setF({ ...f, fmt: v })} options={[["reel", "Reel"], ["story", "Stories"], ["long", "Long video"]]} testid="studio-ideas-format" /></div>
      <ul className="border-t border-line" data-testid="studio-ideas-output">{IDEAS[f.n].map((x) => <li key={x} className="py-3.5 border-b border-line font-display font-bold text-lg leading-snug">{x}</li>)}</ul>
      <Fine>{IDEA_TIPS[f.fmt]}</Fine>
      <LiveAI tool="ideas" inputs={{ niche: f.n, format: f.fmt }} render={(o) => <>{(o.ideas || []).map((x) => <p key={x.hook}><b>{x.hook}</b> <span className="text-muted-foreground">— {x.why}</span></p>)}<p className="text-ray-text">{o.format_tip}</p></>} />
    </div>
  );
}

function ForecastDemo() {
  const [f, setF] = useState({ n: 5, t: "micro" });
  const [F, er] = FORECAST_TIERS[f.t];
  const r = rate(F, er, 1) * f.n;
  return (
    <div className="flex flex-col gap-4">
      <Range label="Creators in the campaign" value={f.n} onChange={(v) => setF({ ...f, n: v })} min={1} max={20} display={f.n} testid="studio-forecast-creators" />
      <Sel label="Creator tier" value={f.t} onChange={(v) => setF({ ...f, t: v })} options={[["nano", "Nano (about 6K followers)"], ["micro", "Micro (about 45K followers)"], ["macro", "Macro (about 300K followers)"]]} testid="studio-forecast-tier" />
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3" data-testid="studio-forecast-output"><Kpi value={`${big(f.n * F * 0.25)} – ${big(f.n * F * 0.45)}`} label="Estimated reach" /><Kpi value={big((f.n * F * er) / 100)} label="Estimated engagements" /><Kpi value={`${inr(r * 0.75)} – ${inr(r * 1.25)}`} label="Estimated creator fees" /></div>
      <Fine>Illustrative estimate for one Reel per creator.</Fine>
      <LiveAI tool="forecast" inputs={{ creators: f.n, tier: f.t, benchmark_followers: F, benchmark_engagement_pct: er }} render={(o) => <><div className="grid grid-cols-3 gap-3"><Kpi value={`${big(o.reach?.low || 0)} – ${big(o.reach?.high || 0)}`} label="Reach" /><Kpi value={`${big(o.engagements?.low || 0)} – ${big(o.engagements?.high || 0)}`} label="Engagements" /><Kpi value={`₹${(o.fees?.low || 0).toLocaleString("en-IN")} – ₹${(o.fees?.high || 0).toLocaleString("en-IN")}`} label="Fees" /></div><ul className="list-disc pl-5 text-muted-foreground">{(o.assumptions || []).map((x) => <li key={x}>{x}</li>)}</ul><p className="text-ray-text">{o.recommendation}</p></>} />
    </div>
  );
}

const DEMOS = [MatchDemo, BriefDemo, RateDemo, AudienceDemo, IdeasDemo, ForecastDemo];

export function AIStudioSection({ embedded = false }) {
  const [tab, setTab] = useState(0);
  const Demo = DEMOS[tab];
  const [title, desc, uses] = TOOLS[tab];
  const body = (
    <>
      <div className="flex gap-2 overflow-x-auto pb-2 mb-7" role="tablist">{TOOLS.map(([t], i) => <button key={t} role="tab" aria-selected={tab === i} onClick={() => setTab(i)} data-testid={`studio-tab-${i}`} className="pill-tab shrink-0">{t}</button>)}</div>
      <div className="surface p-5 sm:p-9 grid lg:grid-cols-[.8fr_1.2fr] gap-7 lg:gap-11" data-testid={`studio-panel-${tab}`}>
        <div className="flex flex-col gap-4"><h3 className="font-display text-2xl font-bold">{title}</h3><p className="text-muted-foreground">{desc}</p>
          <ul className="grid gap-2 text-sm text-muted-foreground">{uses.map((u) => <li key={u} className="flex gap-2.5"><span className="mt-3 h-px w-3.5 bg-ray-text shrink-0" style={{ background: "var(--ray-text)" }} />{u}</li>)}</ul></div>
        <div className="bg-background border border-line rounded-[20px] p-5"><Demo /></div>
      </div>
    </>
  );
  if (embedded) return body;
  return (
    <Section id="ai">
      <Head eyebrow="AI Studio" title={<>AI influencer matching. <Em>You make the decision.</Em></>} lede="Six tools work for both sides, so a brand and a creator start every conversation from the same facts. Every demo runs instantly on sample data — then press “Run with live AI” for a real answer." />
      {body}
    </Section>
  );
}
