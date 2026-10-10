import { useState } from "react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import { Menu } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTrigger, SheetTitle } from "@/components/ui/sheet";
import { useAuth, homeFor } from "@/context/AuthContext";
import { Logo } from "@/components/common";

const LINKS = [
  ["/discover/creators", "Discover Creators"],
  ["/discover/brands", "Discover Brands"],
  ["/how-it-works", "How It Works"],
  ["/pricing", "Pricing"],
  ["/featured", "Featured"],
  ["/blog", "Blog"],
  ["/help", "Help"],
];

const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-");

function AuthButtons({ stacked }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  if (user) {
    return <Button className="btn-glow rounded-full" onClick={() => navigate(homeFor(user))} data-testid="nav-dashboard-btn">Open dashboard</Button>;
  }
  return (
    <div className={`flex ${stacked ? "flex-col" : "items-center"} gap-2`}>
      <Button variant="ghost" className="rounded-full" onClick={() => navigate("/login")} data-testid="nav-login-btn">Log in</Button>
      <Button className="btn-glow rounded-full px-5" onClick={() => navigate("/signup")} data-testid="nav-signup-btn">Get started</Button>
    </div>
  );
}

function Footer() {
  const cols = [
    ["Marketplace", [["/discover/creators", "Discover Creators"], ["/discover/brands", "Discover Brands"], ["/discover/campaigns", "Campaigns"], ["/featured", "Featured Creators"]]],
    ["Company", [["/how-it-works", "How It Works"], ["/pricing", "Pricing"], ["/blog", "Blog"], ["/help", "Help Center"]]],
    ["Legal", [["/legal/terms", "Terms of Service"], ["/legal/privacy", "Privacy Policy"], ["/legal/non-circumvention", "Non-Circumvention"], ["/legal/disclosure", "Sponsorship Disclosure"]]],
  ];
  return (
    <footer className="border-t border-white/5 mt-24">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 grid gap-12 md:grid-cols-5">
        <div className="md:col-span-2 space-y-4">
          <Logo />
          <p className="text-sm text-slate-400 max-w-sm">Connect. Create. Amplify. The AI-first, location-aware marketplace for brands, creators and agencies.</p>
        </div>
        {cols.map(([title, links]) => (
          <div key={title}>
            <p className="eyebrow text-slate-500 mb-4">{title}</p>
            <ul className="space-y-2.5">
              {links.map(([to, label]) => (
                <li key={to}><Link to={to} className="text-sm text-slate-300 hover:text-white transition-colors" data-testid={`footer-${slug(label)}`}>{label}</Link></li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-white/5 py-6 text-center text-xs text-slate-500">© {new Date().getFullYear()} RayCollab. All rights reserved.</div>
    </footer>
  );
}

export default function PublicLayout() {
  const [open, setOpen] = useState(false);
  return (
    <div className="min-h-screen bg-[#070D1E] text-slate-100">
      <header className="glass sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-6">
          <Logo />
          <nav className="hidden lg:flex items-center gap-1">
            {LINKS.map(([to, label]) => (
              <NavLink key={to} to={to} data-testid={`public-nav-${slug(label)}`}
                className={({ isActive }) => `px-3 py-2 rounded-full text-sm transition-colors ${isActive ? "text-white bg-white/5" : "text-slate-400 hover:text-white"}`}>
                {label}
              </NavLink>
            ))}
          </nav>
          <div className="hidden lg:block"><AuthButtons /></div>
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" className="lg:hidden" data-testid="public-mobile-menu"><Menu className="h-5 w-5" /></Button>
            </SheetTrigger>
            <SheetContent side="right" className="bg-[#070D1E] border-white/10 w-72">
              <SheetTitle className="sr-only">Menu</SheetTitle>
              <div className="mt-8 flex flex-col gap-1">
                {LINKS.map(([to, label]) => (
                  <Link key={to} to={to} onClick={() => setOpen(false)} className="px-3 py-2.5 rounded-lg text-slate-300 hover:bg-white/5">{label}</Link>
                ))}
                <div className="mt-6" onClick={() => setOpen(false)}><AuthButtons stacked /></div>
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </header>
      <Outlet />
      <Footer />
    </div>
  );
}
