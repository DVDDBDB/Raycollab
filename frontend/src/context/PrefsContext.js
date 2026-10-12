import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { api } from "@/lib/api";

const PrefsContext = createContext(null);

const stored = (k, fallback) => {
  try { return localStorage.getItem(k) || fallback; } catch (e) { return fallback; }
};

export function PrefsProvider({ children }) {
  const [theme, setThemeState] = useState(() => stored("rc-theme", "dark"));
  const [side, setSideState] = useState(() => stored("rc-side", "brand"));
  const [installEvent, setInstallEvent] = useState(null);
  const [installed, setInstalled] = useState(() => window.matchMedia?.("(display-mode: standalone)").matches || window.navigator.standalone === true);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", theme === "dark" ? "#0A0B11" : "#F4F4F6");
    try { localStorage.setItem("rc-theme", theme); } catch (e) { /* private mode */ }
  }, [theme]);

  useEffect(() => {
    document.body.dataset.side = side;
    try { localStorage.setItem("rc-side", side); } catch (e) { /* private mode */ }
  }, [side]);

  useEffect(() => {
    const onPrompt = (e) => { e.preventDefault(); setInstallEvent(e); };
    const onInstalled = () => { setInstalled(true); setInstallEvent(null); };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => { window.removeEventListener("beforeinstallprompt", onPrompt); window.removeEventListener("appinstalled", onInstalled); };
  }, []);

  const setTheme = useCallback((t, user) => {
    setThemeState(t);
    if (user) api.patch("/me/preferences", { theme: t }).catch(() => null);
  }, []);

  const setSide = useCallback((s) => setSideState(s), []);

  const promptInstall = useCallback(async () => {
    if (!installEvent) return "unavailable";
    installEvent.prompt();
    const { outcome } = await installEvent.userChoice;
    if (outcome === "accepted") setInstallEvent(null);
    return outcome;
  }, [installEvent]);

  const isIOS = /iphone|ipad|ipod/i.test(window.navigator.userAgent);

  return (
    <PrefsContext.Provider value={{ theme, setTheme, side, setSide, canInstall: !!installEvent, installed, promptInstall, isIOS }}>
      {children}
    </PrefsContext.Provider>
  );
}

export const usePrefs = () => useContext(PrefsContext);
