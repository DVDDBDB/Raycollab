import { useEffect, useState } from "react";
import { Mark } from "@/components/common";

export function IntroOverlay() {
  const [show, setShow] = useState(() => {
    try { return !sessionStorage.getItem("rc-intro") && !window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) { return false; }
  });
  const [out, setOut] = useState(false);
  useEffect(() => {
    if (!show) return;
    const end = setTimeout(() => setOut(true), 2600);
    const hide = setTimeout(() => setShow(false), 3300);
    return () => { clearTimeout(end); clearTimeout(hide); };
  }, [show]);
  useEffect(() => { if (out) { try { sessionStorage.setItem("rc-intro", "1"); } catch (e) { /* ignore */ } } }, [out]);
  if (!show) return null;
  return (
    <div className={`intro ${out ? "out" : ""}`} onClick={() => { setOut(true); setTimeout(() => setShow(false), 600); }} aria-hidden="true" data-testid="intro-overlay">
      <div className="flex flex-col items-center gap-8 px-6">
        <Mark className="h-28 w-32" animate />
        <p className="font-display text-4xl sm:text-5xl font-extrabold tracking-[-0.04em]">Ray<i className="not-italic wm-grad">Collab</i></p>
        <p className="flex gap-3 flex-wrap justify-center">
          {["Connect.", "Create.", "Amplify."].map((w, i) => (
            <span key={w} className="intro-word" style={{ animationDelay: `${0.9 + i * 0.35}s`, color: ["var(--brand)", "var(--ray-text)", "var(--creator)"][i] }}>{w}</span>
          ))}
        </p>
        <span className="mono-label mt-6">Tap to skip</span>
      </div>
    </div>
  );
}
