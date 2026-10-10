import { useEffect, useRef, useState } from "react";
import { ChevronsUpDown, LocateFixed, MapPin, X, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { api, errMsg, cityLabel } from "@/lib/api";

const uuid = () => (window.crypto?.randomUUID ? window.crypto.randomUUID() : `${Date.now()}-${Math.random()}`);

export function CityPicker({ value, onChange, placeholder = "Search a city", testid = "city-picker", allowDetect = false }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [items, setItems] = useState([]);
  const [mode, setMode] = useState(null);
  const [busy, setBusy] = useState(false);
  const token = useRef(uuid());

  useEffect(() => {
    if (!q.trim()) { setItems([]); return undefined; }
    const t = setTimeout(async () => {
      try {
        const { data } = await api.get("/places/autocomplete", { params: { q, session_token: token.current } });
        setItems(data.suggestions);
        setMode(data.mode);
      } catch (e) {
        toast.error(errMsg(e));
      }
    }, 250);
    return () => clearTimeout(t);
  }, [q]);

  const choose = async (p) => {
    setBusy(true);
    try {
      const { data } = await api.get(`/places/details/${encodeURIComponent(p.place_id)}`, { params: { session_token: token.current } });
      onChange(data);
      setOpen(false);
      setQ("");
      token.current = uuid();
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  const detect = () => {
    if (!navigator.geolocation) return toast.error("Location detection is not supported in this browser");
    setBusy(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const { data } = await api.get("/places/nearby", { params: { lat: pos.coords.latitude, lng: pos.coords.longitude } });
          onChange(data);
          toast.success(`Detected ${cityLabel(data)}`);
        } catch (e) {
          toast.error(errMsg(e));
        } finally {
          setBusy(false);
        }
      },
      () => { setBusy(false); toast.error("Location permission was denied"); }
    );
  };

  return (
    <div className="flex gap-2">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button type="button" variant="outline" className="w-full justify-between font-normal bg-transparent" data-testid={testid}>
            <span className="flex items-center gap-2 truncate">
              <MapPin className="h-4 w-4 text-blue-400 shrink-0" />
              <span className="truncate">{value ? cityLabel(value) : <span className="text-slate-500">{placeholder}</span>}</span>
            </span>
            <ChevronsUpDown className="h-4 w-4 opacity-50 shrink-0" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-[--radix-popover-trigger-width] min-w-[280px] p-2" align="start">
          <Input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Type a city name…" data-testid={`${testid}-search`} />
          <div role="listbox" className="mt-2 max-h-60 overflow-auto">
            {busy && <div className="p-2 text-xs text-slate-400 flex items-center gap-2"><Loader2 className="h-3 w-3 animate-spin" />Loading…</div>}
            {items.map((p, i) => (
              <button key={p.place_id} role="option" aria-selected={false} type="button" onClick={() => choose(p)} data-testid={`${testid}-option-${i}`}
                className="flex w-full items-center gap-2 rounded-md px-2 py-2 text-left text-sm hover:bg-white/5">
                <MapPin className="h-3.5 w-3.5 text-slate-500 shrink-0" />{p.description}
              </button>
            ))}
            {q && !items.length && <p className="p-2 text-xs text-slate-500">No cities found</p>}
          </div>
          <p className="mt-2 border-t border-white/5 pt-2 text-[10px] text-slate-500" data-testid={`${testid}-mode`}>
            {mode === "sandbox" ? "SANDBOX city list — connect Google Places for full worldwide search" : mode === "google" ? "Powered by Google" : "Standardized city search"}
          </p>
        </PopoverContent>
      </Popover>
      {allowDetect && (
        <Button type="button" variant="outline" size="icon" onClick={detect} title="Use my location (asks permission)" data-testid={`${testid}-detect`} className="shrink-0 bg-transparent">
          <LocateFixed className="h-4 w-4" />
        </Button>
      )}
    </div>
  );
}

export function MultiCityPicker({ value = [], onChange, testid = "multi-city", max = 15, placeholder = "Add a city" }) {
  const add = (c) => {
    if (value.some((v) => v.place_id === c.place_id)) return;
    if (value.length >= max) return toast.error(`Up to ${max} cities`);
    onChange([...value, c]);
  };
  return (
    <div className="space-y-2" data-testid={testid}>
      <CityPicker value={null} onChange={add} placeholder={placeholder} testid={`${testid}-picker`} />
      {value.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {value.map((c, i) => (
            <span key={c.place_id || i} className="inline-flex items-center gap-1.5 rounded-full bg-blue-600/15 border border-blue-500/30 px-3 py-1 text-xs">
              <MapPin className="h-3 w-3" />{c.city}{c.country_code ? `, ${c.country_code}` : ""}
              <button type="button" onClick={() => onChange(value.filter((_, j) => j !== i))} data-testid={`${testid}-remove-${i}`}><X className="h-3 w-3" /></button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
