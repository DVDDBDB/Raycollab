import { useCallback, useEffect, useState } from "react";
import { Compass, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { api, cityLabel } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { EmptyState, Loader, PageHeader } from "@/components/common";
import { CityPicker } from "@/components/CityPicker";
import { CampaignCard, ProfileCard } from "@/components/cards";

const SCOPES = [["smart", "Best match"], ["city", "Same city"], ["radius", "Nearby radius"], ["state", "Same state"], ["country", "Same country"], ["worldwide", "Worldwide"], ["remote", "Remote"]];

const COPY = {
  creators: ["Discover Creators", "Location-aware matching ranks creators by city, category, budget fit and genuine track record."],
  brands: ["Discover Brands", "Find brands near you or worldwide that fit your categories and rates."],
  campaigns: ["Discover Campaigns", "Open campaigns and proposals ranked by fit and distance."],
};

export default function Discover({ kind, publicMode }) {
  const { user, config } = useAuth();
  const inApp = !publicMode && !!user;
  const [scope, setScope] = useState("smart");
  const [radius, setRadius] = useState(50);
  const [q, setQ] = useState("");
  const [category, setCategory] = useState("all");
  const [platform, setPlatform] = useState("all");
  const [verified, setVerified] = useState(false);
  const [base, setBase] = useState(null);
  const [data, setData] = useState(null);

  const ctype = kind === "campaigns" ? (user?.role === "brand" ? "creator_proposal" : "brand_campaign") : null;
  const [title, subtitle] = kind === "campaigns" && ctype === "creator_proposal" ? ["Discover Creator Campaigns", "Collaboration proposals from creators looking for brand partners."] : COPY[kind];

  const load = useCallback(async () => {
    setData(null);
    const params = { scope, radius_km: radius, q: q || undefined, category: category === "all" ? undefined : category, platform: platform === "all" ? undefined : platform, verified: verified || undefined, limit: 60 };
    if (ctype) params.type = ctype;
    if (base) Object.assign(params, { lat: base.lat, lng: base.lng, city: base.city, state: base.state, country: base.country, country_code: base.country_code, place_id: base.place_id });
    const { data: d } = await api.get(`/discover/${kind}`, { params });
    setData(d);
  }, [kind, scope, radius, q, category, platform, verified, base, ctype]);

  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [load]);

  const needsLocation = ["city", "radius", "state", "country"].includes(scope) && !base && !(user?.location);

  return (
    <div className={publicMode ? "max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12" : ""} data-testid={`discover-${kind}-page`}>
      <PageHeader eyebrow="Discovery" title={title} subtitle={subtitle} />
      <div className="surface p-5 space-y-5 mb-8" data-testid="discover-filters">
        <div className="flex flex-wrap gap-2">
          {SCOPES.map(([k, l]) => (
            <button key={k} onClick={() => setScope(k)} data-testid={`location-scope-${k}-button`}
              className={`rounded-full px-4 py-1.5 text-sm border transition-colors ${scope === k ? "bg-blue-600 border-blue-500 text-white" : "border-white/10 text-slate-300 hover:border-blue-500/40"}`}>{l}</button>
          ))}
        </div>
        <div className="grid md:grid-cols-12 gap-3">
          <div className="md:col-span-4 relative">
            <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, niche, city…" className="pl-9" data-testid="discover-search-input" />
          </div>
          <div className="md:col-span-3"><CityPicker value={base} onChange={setBase} placeholder={user?.location ? `Around ${user.location.city} (your city)` : "Search around a city"} testid="discover-city-picker" allowDetect /></div>
          <div className="md:col-span-2">
            <Select value={category} onValueChange={setCategory}>
              <SelectTrigger data-testid="discover-category-select"><SelectValue placeholder="Category" /></SelectTrigger>
              <SelectContent><SelectItem value="all">All categories</SelectItem>{(config?.categories || []).map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          {kind !== "brands" && (
            <div className="md:col-span-2">
              <Select value={platform} onValueChange={setPlatform}>
                <SelectTrigger data-testid="discover-platform-select"><SelectValue placeholder="Platform" /></SelectTrigger>
                <SelectContent><SelectItem value="all">All platforms</SelectItem>{(config?.platforms || []).map((c) => <SelectItem key={c} value={c} className="capitalize">{c}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          )}
          {kind !== "campaigns" && (
            <label className="md:col-span-1 flex items-center gap-2 text-sm text-slate-300"><Switch checked={verified} onCheckedChange={setVerified} data-testid="discover-verified-switch" />Verified</label>
          )}
        </div>
        {scope === "radius" && (
          <div className="flex items-center gap-4 max-w-md" data-testid="discover-radius-control">
            <span className="text-xs text-slate-400 w-20">Radius</span>
            <Slider value={[radius]} min={5} max={500} step={5} onValueChange={(v) => setRadius(v[0])} data-testid="discover-radius-slider" />
            <span className="font-mono text-sm w-16 text-right">{radius} km</span>
          </div>
        )}
      </div>

      {needsLocation && <p className="text-sm text-amber-300 mb-4">Choose a city above to use this location filter.</p>}
      {!data ? <Loader label="Finding matches" /> : (
        <>
          <p className="text-sm text-slate-400 mb-4" data-testid="discover-result-count">
            {data.total} result{data.total === 1 ? "" : "s"}{data.reference ? ` · around ${cityLabel(data.reference)}` : ""}{inApp ? " · ranked by AI match score" : ""}
          </p>
          {data.items.length === 0 ? <EmptyState icon={Compass} title="No matches for these filters" text="Try widening the location scope to country, worldwide or remote." /> : (
            <div className="grid sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-5">
              {data.items.map((it) => kind === "campaigns"
                ? <CampaignCard key={it.id} item={it} publicMode={!inApp} onChange={load} />
                : <ProfileCard key={it.id} item={it} publicMode={!inApp} />)}
            </div>
          )}
        </>
      )}
    </div>
  );
}
