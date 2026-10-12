import { useId, useState } from "react";
import { Link } from "react-router-dom";
import { BadgeCheck, FlaskConical, Loader2, Plus, Sparkles, Star, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

export function Mark({ className = "h-10 w-11", animate = false }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg viewBox="0 0 110 96" className={`${className} overflow-visible shrink-0 ${animate ? "logo-anim" : ""}`} aria-hidden="true">
      <defs>
        <linearGradient id={`g${id}`} x1="0" x2="1"><stop offset="0" stopColor="var(--ray)" /><stop offset="1" stopColor="var(--beam)" /></linearGradient>
        <filter id={`f${id}`} x="-50%" y="-150%" width="200%" height="400%"><feGaussianBlur stdDeviation="5" /></filter>
      </defs>
      <g className="k-beamg">
        <path className="k-glow" filter={`url(#f${id})`} d="M58 42.5L92 33A15 15 0 0 1 92 63L58 53.5Z" />
        <path fill={`url(#g${id})`} d="M58 42.5L92 33A15 15 0 0 1 92 63L58 53.5Z" />
      </g>
      <path className="k-a" d="M10 12L38 40" />
      <path className="k-b" d="M10 84L38 56" />
      <g className="k-node"><circle className="k-nb" cx="46" cy="48" r="17" /><path className="k-na" d="M29 48A17 17 0 0 1 63 48A8.5 8.5 0 0 1 46 48A8.5 8.5 0 0 0 29 48Z" /></g>
    </svg>
  );
}

export const Tagline = ({ className = "" }) => (
  <span className={`tag-words font-sans font-extrabold uppercase tracking-[0.16em] ${className}`} aria-label="Connect. Create. Amplify.">
    <span>Connect.</span> <span>Create.</span> <span>Amplify.</span>
  </span>
);

export function Logo({ to = "/", size = "md", tagline = true, animate = false }) {
  const big = size === "lg";
  return (
    <Link to={to} className="logo-link flex items-center gap-2.5 min-w-0" data-testid="logo-link" aria-label="RayCollab. Connect. Create. Amplify.">
      <Mark className={big ? "h-16 w-[76px]" : "h-9 w-10 sm:h-11 sm:w-[50px]"} animate={animate} />
      <span className="flex flex-col leading-none min-w-0">
        <b className={`font-display font-extrabold tracking-[-0.04em] whitespace-nowrap ${big ? "text-4xl" : "text-xl sm:text-[1.7rem]"}`}>Ray<i className="not-italic wm-grad">Collab</i></b>
        {tagline && <Tagline className={big ? "text-[0.76rem] mt-1.5" : "text-[0.5rem] sm:text-[0.6rem] mt-1"} />}
      </span>
    </Link>
  );
}

export const FullLoader = () => (
  <div className="min-h-screen grid place-items-center bg-[#070D1E]" data-testid="full-loader">
    <Loader2 className="h-7 w-7 animate-spin text-blue-500" />
  </div>
);

export const Loader = ({ label = "Loading" }) => (
  <div className="flex items-center gap-3 py-16 justify-center text-slate-400" data-testid="loader">
    <Loader2 className="h-5 w-5 animate-spin text-blue-500" /> <span className="text-sm">{label}…</span>
  </div>
);

export function PageHeader({ title, subtitle, actions, eyebrow }) {
  return (
    <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between mb-8 reveal">
      <div>
        {eyebrow && <p className="eyebrow mb-2">{eyebrow}</p>}
        <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight" data-testid="page-title">{title}</h1>
        {subtitle && <p className="mt-2 text-slate-400 max-w-2xl text-sm sm:text-base">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function EmptyState({ icon: Icon = Sparkles, title, text, action, testid = "empty-state" }) {
  return (
    <div className="surface p-10 text-center flex flex-col items-center gap-3" data-testid={testid}>
      <span className="h-12 w-12 rounded-2xl bg-blue-600/15 grid place-items-center"><Icon className="h-5 w-5 text-blue-400" /></span>
      <p className="font-display text-lg font-semibold">{title}</p>
      {text && <p className="text-sm text-slate-400 max-w-md">{text}</p>}
      {action}
    </div>
  );
}

const TONES = {
  emerald: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-300 border-emerald-500/30",
  amber: "bg-ray/10 text-ray-text border-ray/40",
  red: "bg-creator/10 text-creator border-creator/40",
  blue: "bg-brand/10 text-brand border-brand/40",
  cyan: "bg-ray/15 text-ray-text border-ray/50",
  slate: "bg-bg2 text-muted-foreground border-line",
};
const STATUS_TONE = {
  active: "emerald", accepted: "emerald", agreed: "emerald", completed: "emerald", approved: "emerald", published: "emerald",
  resolved: "emerald", released: "emerald", overturned: "emerald", upheld: "emerald", actioned: "emerald", delivered: "slate",
  pending: "amber", pending_review: "amber", paused: "amber", revision_requested: "amber", pending_moderation: "amber",
  under_review: "amber", masked: "amber", escalated: "amber", awaiting_funding: "amber", pending_account: "amber", pending_payment: "amber",
  secured: "emerald", settled: "emerald", transferred: "emerald", paid_manual: "emerald", paid: "emerald", created: "blue",
  refunded: "slate", expired: "slate", not_set: "slate", failed: "red",
  open: "blue", submitted: "blue", draft: "slate", closed: "slate",
  withdrawn: "slate", superseded: "slate", hidden: "slate", dismissed: "slate", not_configured: "slate", rejected: "red",
  declined: "red", cancelled: "red", disputed: "red", held: "red", confirmed: "red", suspended: "red", high: "red", medium: "amber", low: "slate",
};

export function Tone({ tone = "slate", children, testid, className = "" }) {
  return <span data-testid={testid} className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium ${TONES[tone]} ${className}`}>{children}</span>;
}

export const StatusBadge = ({ status, testid }) => (
  <Tone tone={STATUS_TONE[status] || "slate"} testid={testid || "status-badge"}>{(status || "").replace(/_/g, " ")}</Tone>
);

export const VerifiedBadge = ({ role, testid = "verified-badge" }) => (
  <Tone tone="cyan" testid={testid}><BadgeCheck className="h-3.5 w-3.5" />Verified {role === "brand" ? "Brand" : role === "agency" ? "Agency" : "Creator"}</Tone>
);

export const DemoBadge = () => (
  <Tooltip>
    <TooltipTrigger asChild>
      <span><Tone tone="amber" testid="demo-badge"><FlaskConical className="h-3 w-3" />Demo profile</Tone></span>
    </TooltipTrigger>
    <TooltipContent>Sample account for exploring RayCollab. Metrics are illustrative and self-reported.</TooltipContent>
  </Tooltip>
);

export function MatchScore({ match, testid = "match-score" }) {
  if (!match) return null;
  const s = match.score;
  const color = s >= 60 ? "score-pill" : s >= 35 ? "text-brand border border-brand/40" : "text-muted-foreground border border-line";
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-mono ${color}`} data-testid={testid}>
          <Sparkles className="h-3 w-3" />{s}% <span className="text-[9px] tracking-widest">FIT</span>
        </span>
      </TooltipTrigger>
      <TooltipContent className="max-w-xs">
        <p className="font-medium mb-1">Why this match</p>
        <ul className="text-xs space-y-0.5">{match.reasons.map((r) => <li key={r}>• {r}</li>)}</ul>
      </TooltipContent>
    </Tooltip>
  );
}

export function StatCard({ label, value, icon: Icon, hint, testid, accent = false }) {
  return (
    <div className={`surface p-5 sm:p-6 ${accent ? "ring-1 ring-blue-500/30" : ""}`} data-testid={testid}>
      <div className="flex items-center justify-between">
        <p className="text-xs uppercase tracking-wider text-slate-400 font-medium">{label}</p>
        {Icon && <Icon className="h-4 w-4 text-blue-400" />}
      </div>
      <p className="mt-3 font-display text-3xl font-semibold tracking-tight">{value}</p>
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </div>
  );
}

const SIZES = { sm: "h-8 w-8 text-xs", md: "h-11 w-11 text-sm", lg: "h-16 w-16 text-lg", xl: "h-24 w-24 text-2xl" };

export function UserAvatar({ user, size = "md" }) {
  const initials = (user?.name || "?").split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase();
  if (user?.picture) return <img src={user.picture} alt={user.name} className={`${SIZES[size]} rounded-full object-cover ring-1 ring-white/10`} />;
  const tone = user?.role === "creator" ? "bg-creator text-ink" : user?.role === "agency" ? "bg-ray text-ink" : "bg-brand text-ink";
  return <span className={`${SIZES[size]} ${user?.role === "creator" ? "rounded-full" : "rounded-xl"} grid place-items-center font-bold ${tone}`}>{initials}</span>;
}

export function Stars({ value, count }) {
  if (!count) return <span className="text-xs text-slate-500" data-testid="rating-none">No reviews yet</span>;
  return (
    <span className="inline-flex items-center gap-1 text-sm" data-testid="rating-display">
      <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
      <span className="font-mono">{value?.toFixed(1)}</span>
      <span className="text-slate-500 text-xs">({count})</span>
    </span>
  );
}

export function Field({ label, hint, children, className = "" }) {
  return (
    <div className={`space-y-1.5 ${className}`}>
      {label && <Label className="text-slate-300 text-sm">{label}</Label>}
      {children}
      {hint && <p className="text-xs text-slate-500">{hint}</p>}
    </div>
  );
}

export function ChipSelect({ options, value = [], onChange, testid = "chip-select", max = 12 }) {
  const toggle = (o) => onChange(value.includes(o) ? value.filter((x) => x !== o) : value.length < max ? [...value, o] : value);
  return (
    <div className="flex flex-wrap gap-2" data-testid={testid}>
      {options.map((o) => (
        <button type="button" key={o} onClick={() => toggle(o)} data-testid={`${testid}-${o.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`}
          className={`rounded-full border px-3 py-1 text-xs capitalize transition-colors ${value.includes(o) ? "bg-blue-600 border-blue-500 text-white" : "border-white/10 text-slate-300 hover:border-blue-500/50"}`}>
          {o}
        </button>
      ))}
    </div>
  );
}

export function ListInput({ value = [], onChange, placeholder = "Add item", testid = "list-input" }) {
  const [draft, setDraft] = useState("");
  const add = () => { if (draft.trim()) { onChange([...value, draft.trim()]); setDraft(""); } };
  return (
    <div className="space-y-2" data-testid={testid}>
      <div className="flex gap-2">
        <Input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={placeholder} data-testid={`${testid}-input`}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }} />
        <Button type="button" variant="secondary" size="icon" onClick={add} data-testid={`${testid}-add`}><Plus className="h-4 w-4" /></Button>
      </div>
      {value.length > 0 && (
        <ul className="space-y-1.5">
          {value.map((v, i) => (
            <li key={`${v}-${i}`} className="flex items-start justify-between gap-2 rounded-lg bg-white/[0.03] border border-white/5 px-3 py-2 text-sm">
              <span className="break-words min-w-0">{v}</span>
              <button type="button" onClick={() => onChange(value.filter((_, j) => j !== i))} className="text-slate-500 hover:text-red-400" data-testid={`${testid}-remove-${i}`}><X className="h-4 w-4" /></button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function AIButton({ children, loading, ...props }) {
  return (
    <Button type="button" variant="outline" disabled={loading} {...props}
      className={`rounded-full border-ray/50 text-ray-text hover:bg-ray/10 bg-transparent ${props.className || ""}`}>
      {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
      {children}
    </Button>
  );
}

export function Prose({ text, testid = "ai-prose" }) {
  if (!text) return null;
  const lines = text.split("\n");
  const bold = (s) => s.split(/(\*\*[^*]+\*\*)/g).map((p, i) => (p.startsWith("**") ? <strong key={i} className="text-white">{p.slice(2, -2)}</strong> : p));
  return (
    <div className="space-y-2 text-sm leading-relaxed text-slate-300" data-testid={testid}>
      {lines.map((l, i) => {
        const t = l.trim();
        if (!t) return null;
        if (t.startsWith("#")) return <p key={i} className="font-display font-semibold text-white pt-2">{bold(t.replace(/^#+\s*/, ""))}</p>;
        if (/^[-*•]\s/.test(t)) return <p key={i} className="pl-4 relative before:content-['•'] before:absolute before:left-0 before:text-blue-400">{bold(t.replace(/^[-*•]\s/, ""))}</p>;
        if (/^\d+\.\s/.test(t)) return <p key={i} className="pl-1">{bold(t)}</p>;
        return <p key={i}>{bold(t)}</p>;
      })}
    </div>
  );
}

export const AINote = ({ children = "AI suggestion — review and edit before using." }) => (
  <p className="text-[11px] text-slate-500 flex items-center gap-1"><Sparkles className="h-3 w-3 text-cyan-400" />{children}</p>
);
