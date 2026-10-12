import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { Menu, Moon, Sun, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTrigger, SheetTitle } from "@/components/ui/sheet";
import { useAuth, homeFor } from "@/context/AuthContext";
import { usePrefs } from "@/context/PrefsContext";
import { Logo } from "@/components/common";
import { InstallDialog } from "@/components/InstallDialog";

const LINKS = [
  ["/#about", "About"],
  ["/#how", "How it works"],
  ["/#ai", "AI Studio"],
  ["/#ready", "Brands & creators", true],
  ["/#niches", "Niches", true],
  ["/discover/creators", "Discover"],
  ["/pricing", "Pricing"],
  ["/#faq", "FAQ"],
  ["/contact", "Contact"],
];

const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-");

export function ThemeToggle({ className = "" }) {
  const { theme, setTheme } = usePrefs();
  const { user } = useAuth();
  const next = theme === "dark" ? "light" : "dark";
  return (
    <button type="button" onClick={() => setTheme(next, user)} data-testid="theme-toggle"
      className={`inline-flex items-center gap-2 rounded-full border border-line px-3.5 py-2 text-sm font-semibold hover:border-foreground transition-colors ${className}`}
      aria-label={`Switch to ${next} theme`}>
      {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}<span className="hidden sm:inline capitalize">{next}</span>
    </button>
  );
}

function AuthButtons({ stacked, onInstall }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  return (
    <div className={`flex ${stacked ? "flex-col" : "items-center"} gap-2`}>
      <Button variant="outline" className="rounded-full bg-transparent border-line hover:border-foreground" onClick={onInstall} data-testid="nav-get-app-btn"><Smartphone className="h-4 w-4" />Get the app</Button>
      {user ? <Button className="btn-glow rounded-full" onClick={() => navigate(homeFor(user))} data-testid="nav-dashboard-btn">Open dashboard</Button> : <>
        <Button variant="ghost" className="rounded-full" onClick={() => navigate("/login")} data-testid="nav-login-btn">Log in</Button>
        <Button className="btn-glow rounded-full px-5" onClick={() => navigate("/signup")} data-testid="nav-signup-btn">Get started</Button>
      </>}
    </div>
  );
}

function Footer({ onInstall }) {
  const cols = [
    ["Product", [["/#how", "How it works"], ["/#ai", "AI Studio"], ["/pricing", "Pricing"], ["/discover/creators", "Discover creators"], ["/discover/brands", "Discover brands"]]],
    ["For you", [["/#brands", "Brands"], ["/#creators", "Creators"], ["/#niches", "Niches"], ["/featured", "Featured creators"], ["/blog", "Blog"]]],
    ["Company", [["/contact", "Contact us"], ["/#faq", "FAQ"], ["/help", "Help center"], ["/legal/terms", "Terms"], ["/legal/privacy", "Privacy"]]],
  ];
  return (
    <footer className="border-t border-line mt-24 text-[0.93rem]">
      <div className="max-w-[1160px] mx-auto px-5 sm:px-6 py-14 grid gap-10 md:grid-cols-[1.4fr_repeat(3,1fr)]">
        <div className="space-y-4">
          <Logo size="lg" />
          <p className="text-muted-foreground max-w-[34ch]">The AI platform where brands and creators find each other, agree the work and get it done.</p>
          <button type="button" onClick={onInstall} className="text-sm font-semibold text-ray-text hover:underline" data-testid="footer-get-app">Get the app →</button>
        </div>
        {cols.map(([title, links]) => (
          <div key={title} className="flex flex-col gap-2.5">
            <span className="mono-label mb-1">{title}</span>
            {links.map(([to, label]) => <Link key={to + label} to={to} className="text-muted-foreground hover:text-foreground transition-colors" data-testid={`footer-${slug(label)}`}>{label}</Link>)}
          </div>
        ))}
      </div>
      <div className="max-w-[1160px] mx-auto px-5 sm:px-6 border-t border-line py-6 flex flex-wrap justify-between gap-3 text-xs text-muted-foreground">
        <span>© {new Date().getFullYear()} Raycollab Media. RayCollab is a brand of Raycollab Media.</span><span>Made in India</span>
      </div>
    </footer>
  );
}

export default function PublicLayout() {
  const [open, setOpen] = useState(false);
  const [install, setInstall] = useState(false);
  const [prog, setProg] = useState(0);
  const { hash, pathname } = useLocation();

  useEffect(() => {
    const onScroll = () => { const h = document.documentElement; const m = h.scrollHeight - h.clientHeight; setProg(m > 0 ? Math.min(100, (h.scrollTop / m) * 100) : 0); };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (hash) { const t = setTimeout(() => document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: "smooth" }), 80); return () => clearTimeout(t); }
    window.scrollTo(0, 0);
  }, [hash, pathname]);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-50 bg-background/95 backdrop-blur border-b border-line">
        <div className="max-w-[1160px] xl:max-w-[1400px] mx-auto px-5 sm:px-6 h-[72px] flex items-center justify-between gap-4 relative">
          <Logo animate />
          <nav className="hidden xl:flex items-center gap-6 text-[0.93rem] font-medium shrink-0">
            {LINKS.filter((l) => !l[2]).map(([to, label]) => <NavLink key={to} to={to} data-testid={`public-nav-${slug(label)}`} className="text-muted-foreground hover:text-foreground transition-colors whitespace-nowrap">{label}</NavLink>)}
          </nav>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <div className="hidden xl:block"><AuthButtons onInstall={() => setInstall(true)} /></div>
            <Sheet open={open} onOpenChange={setOpen}>
              <SheetTrigger asChild>
                <Button variant="outline" className="xl:hidden rounded-full bg-transparent border-line" data-testid="public-mobile-menu"><Menu className="h-4 w-4" />Menu</Button>
              </SheetTrigger>
              <SheetContent side="right" className="bg-background border-line w-80 overflow-y-auto">
                <SheetTitle className="sr-only">Menu</SheetTitle>
                <div className="mt-8 flex flex-col gap-1">
                  {LINKS.map(([to, label]) => <Link key={to} to={to} onClick={() => setOpen(false)} className="px-3 py-3 border-b border-line text-foreground/90 text-lg">{label}</Link>)}
                  <div className="mt-6" onClick={() => setOpen(false)}><AuthButtons stacked onInstall={() => setInstall(true)} /></div>
                </div>
              </SheetContent>
            </Sheet>
          </div>
          <div className="absolute left-0 -bottom-px h-0.5 ray-gradient transition-[width] duration-150" style={{ width: `${prog}%` }} />
        </div>
      </header>
      <Outlet context={{ openInstall: () => setInstall(true) }} />
      <Footer onInstall={() => setInstall(true)} />
      <InstallDialog open={install} onOpenChange={setInstall} />
    </div>
  );
}
