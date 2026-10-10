import axios from "axios";

export const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
export const api = axios.create({ baseURL: API, withCredentials: true });

let refreshing = null;
const NO_REFRESH = ["/auth/refresh", "/auth/login", "/auth/register", "/auth/google"];

api.interceptors.response.use(
  (r) => r,
  async (error) => {
    const orig = error.config || {};
    const skip = NO_REFRESH.some((p) => (orig.url || "").includes(p));
    if (error.response?.status === 401 && !orig._retry && !skip) {
      orig._retry = true;
      try {
        refreshing = refreshing || api.post("/auth/refresh");
        await refreshing;
        refreshing = null;
        return api(orig);
      } catch (e) {
        refreshing = null;
      }
    }
    return Promise.reject(error);
  }
);

export function formatDetail(detail) {
  if (detail == null) return "Something went wrong. Please try again.";
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail))
    return detail.map((e) => (e && typeof e.msg === "string" ? e.msg.replace(/^Value error, /, "") : JSON.stringify(e))).join(" ");
  if (typeof detail.msg === "string") return detail.msg;
  return String(detail);
}

export const errMsg = (e) => formatDetail(e?.response?.data?.detail) || e?.message;

export async function streamSSE(path, body, onEvent, retry = true) {
  const res = await fetch(`${API}${path}`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (res.status === 401 && retry) {
    await api.post("/auth/refresh").catch(() => null);
    return streamSSE(path, body, onEvent, false);
  }
  if (!res.ok) {
    let detail;
    try {
      detail = (await res.json()).detail;
    } catch (e) {
      detail = null;
    }
    throw new Error(formatDetail(detail));
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    const parts = buf.split("\n\n");
    buf = parts.pop();
    for (const part of parts) {
      const line = part.split("\n").find((l) => l.startsWith("data: "));
      if (line) {
        try {
          onEvent(JSON.parse(line.slice(6)));
        } catch (e) {
          /* ignore malformed chunk */
        }
      }
    }
  }
}

export function money(n, cur = "USD") {
  if (n == null || n === "") return "—";
  try {
    return new Intl.NumberFormat(undefined, { style: "currency", currency: cur || "USD", maximumFractionDigits: 0 }).format(n);
  } catch (e) {
    return `${cur} ${Number(n).toLocaleString()}`;
  }
}

export const range = (min, max, cur) => {
  if (min == null && max == null) return "Budget open";
  if (min != null && max != null) return `${money(min, cur)} – ${money(max, cur)}`;
  return money(min ?? max, cur);
};

export const compact = (n) => (n == null ? "—" : new Intl.NumberFormat(undefined, { notation: "compact" }).format(n));

export function fmtDate(iso) {
  if (!iso) return "—";
  const d = new Date(iso.length === 10 ? `${iso}T00:00:00` : iso);
  return d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

export function timeAgo(iso) {
  if (!iso) return "";
  const s = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  if (s < 604800) return `${Math.floor(s / 86400)}d ago`;
  return fmtDate(iso);
}

export const cityLabel = (c) => (c ? [c.city || c.name, c.state, c.country].filter(Boolean).join(", ") : "");

export const CURRENCIES = ["USD", "INR", "GBP", "EUR", "AED", "SGD", "AUD", "CAD", "JPY", "BRL", "SAR", "ZAR"];
