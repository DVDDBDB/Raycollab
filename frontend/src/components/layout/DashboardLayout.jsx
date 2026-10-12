import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { Bell, LogOut, Menu, MessagesSquare, Settings, UserRound, ExternalLink, Sparkles, LayoutDashboard, Compass, Briefcase, Wallet, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTrigger, SheetTitle } from "@/components/ui/sheet";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useAuth } from "@/context/AuthContext";
import { usePrefs } from "@/context/PrefsContext";
import { api } from "@/lib/api";
import { navFor } from "./navConfig";
import { Logo, UserAvatar } from "@/components/common";
import { ThemeToggle } from "./PublicLayout";
import { InstallDialog } from "@/components/InstallDialog";

const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-");

function SidebarContent({ nav, counts }) {
  return (
    <div className="flex h-full flex-col">
      <div className="px-5 h-[72px] flex items-center border-b border-line shrink-0"><Logo /></div>
      <nav className="flex-1 overflow-y-auto px-3 py-5 space-y-6" data-testid="sidebar-nav">
        {nav.map((section) => (
          <div key={section.title}>
            <p className="px-3 mb-2 mono-label">{section.title}</p>
            <div className="space-y-0.5">
              {section.items.map((it) => (
                <NavLink key={it.to} to={it.to} end={it.end} data-testid={`nav-${slug(it.label)}`}
                  className={({ isActive }) => `group flex items-center gap-3 rounded-xl px-3 py-2 text-sm transition-colors ${isActive ? "bg-side/15 text-foreground ring-1 ring-side/40" : "text-muted-foreground hover:text-foreground hover:bg-bg2"}`}>
                  <it.icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{it.label}</span>
                  {it.ai && <Sparkles className="ml-auto h-3 w-3 text-ray-text" />}
                  {it.badge && counts[it.badge] > 0 && <span className="ml-auto rounded-full bg-side px-1.5 text-[10px] font-semibold text-ink">{counts[it.badge]}</span>}
                </NavLink>
              ))}
            </div>
          </div>
        ))}
      </nav>
    </div>
  );
}

function UserMenu({ user, logout }) {
  const navigate = useNavigate();
  const base = user.role === "admin" ? "/admin" : "/app";
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button className="flex items-center gap-2 rounded-full pl-1 pr-3 py-1 hover:bg-bg2 transition-colors" data-testid="user-menu-trigger">
          <UserAvatar user={user} size="sm" /><span className="hidden sm:block text-sm font-medium max-w-[140px] truncate">{user.name}</span>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <div className="px-2 py-1.5"><p className="text-sm font-medium truncate">{user.name}</p><p className="text-xs text-muted-foreground truncate">{user.email}</p></div>
        <DropdownMenuSeparator />
        {user.role !== "admin" && <>
          <DropdownMenuItem onClick={() => navigate("/app/profile")} data-testid="menu-profile"><UserRound className="mr-2 h-4 w-4" />Edit profile</DropdownMenuItem>
          <DropdownMenuItem onClick={() => navigate(`/u/${user.id}`)} data-testid="menu-public-profile"><ExternalLink className="mr-2 h-4 w-4" />View public profile</DropdownMenuItem>
        </>}
        <DropdownMenuItem onClick={() => navigate(`${base}/settings`)} data-testid="menu-settings"><Settings className="mr-2 h-4 w-4" />Settings</DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={async () => { await logout(); navigate("/login"); }} data-testid="menu-logout"><LogOut className="mr-2 h-4 w-4" />Log out</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

const BOTTOM = {
  creator: [["/app", "Home", LayoutDashboard], ["/app/discover/campaigns", "Discover", Compass], ["/app/ai-studio", "AI Studio", Sparkles], ["/app/chat", "Chat", MessagesSquare], ["/app/earnings", "Earnings", Wallet]],
  brand: [["/app", "Home", LayoutDashboard], ["/app/discover/creators", "Discover", Compass], ["/app/ai-studio", "AI Studio", Sparkles], ["/app/chat", "Chat", MessagesSquare], ["/app/collaborations", "Projects", Briefcase]],
  agency: [["/app", "Home", LayoutDashboard], ["/app/discover/creators", "Discover", Compass], ["/app/ai-studio", "AI Studio", Sparkles], ["/app/chat", "Chat", MessagesSquare], ["/app/collaborations", "Projects", Briefcase]],
  admin: [["/admin", "Home", LayoutDashboard], ["/admin/users", "Users", UserRound], ["/admin/payments", "Payments", Wallet], ["/admin/disputes", "Disputes", Briefcase], ["/admin/settings", "Settings", Settings]],
};

export default function DashboardLayout() {
  const { user, logout } = useAuth();
  const { setSide } = usePrefs();
  const nav = navFor(user.role);
  const [open, setOpen] = useState(false);
  const [install, setInstall] = useState(false);
  const [counts, setCounts] = useState({ notifications: 0, messages: 0 });
  const location = useLocation();

  useEffect(() => { setSide(user.role === "creator" ? "creator" : user.role === "brand" ? "brand" : "ray"); }, [user.role, setSide]);

  useEffect(() => {
    let alive = true;
    const load = () => api.get("/notifications/unread-count").then((r) => alive && setCounts(r.data)).catch(() => null);
    load();
    const t = setInterval(load, 30000);
    return () => { alive = false; clearInterval(t); };
  }, [location.pathname]);

  useEffect(() => setOpen(false), [location.pathname]);

  return (
    <div className="min-h-screen bg-background text-foreground lg:flex">
      <aside className="hidden lg:block lg:w-64 xl:w-72 shrink-0 border-r border-line h-screen sticky top-0 bg-bg2/40">
        <SidebarContent nav={nav} counts={counts} />
      </aside>
      <div className="flex-1 min-w-0">
        <header className="glass sticky top-0 z-40 h-[64px] flex items-center justify-between px-4 sm:px-6 lg:px-10">
          <div className="flex items-center gap-3">
            <Sheet open={open} onOpenChange={setOpen}>
              <SheetTrigger asChild><Button variant="ghost" size="icon" className="lg:hidden" data-testid="mobile-nav-toggle"><Menu className="h-5 w-5" /></Button></SheetTrigger>
              <SheetContent side="left" className="w-72 p-0 bg-background border-line">
                <SheetTitle className="sr-only">Navigation</SheetTitle>
                <SidebarContent nav={nav} counts={counts} />
              </SheetContent>
            </Sheet>
            <span className="lg:hidden"><Logo tagline={false} /></span>
            <span className="hidden lg:inline-flex items-center gap-2 rounded-full border border-line px-3 py-1 mono-label" data-testid="role-chip">
              <span className="h-1.5 w-1.5 rounded-full bg-side" />{user.role === "admin" ? "Super Admin" : `${user.role} workspace`}
            </span>
          </div>
          <div className="flex items-center gap-1 sm:gap-2">
            <button type="button" onClick={() => setInstall(true)} className="hidden sm:inline-flex p-2 rounded-full hover:bg-bg2" title="Get the app" data-testid="header-get-app"><Smartphone className="h-5 w-5 text-muted-foreground" /></button>
            <ThemeToggle className="!px-2.5" />
            {user.role !== "admin" && <>
              <Link to="/app/chat" className="relative p-2 rounded-full hover:bg-bg2" data-testid="header-chat-link">
                <MessagesSquare className="h-5 w-5 text-muted-foreground" />
                {counts.messages > 0 && <span className="absolute -top-0.5 -right-0.5 h-4 min-w-4 px-1 rounded-full bg-side text-ink text-[10px] grid place-items-center font-bold">{counts.messages}</span>}
              </Link>
              <Link to="/app/notifications" className="relative p-2 rounded-full hover:bg-bg2" data-testid="header-notifications-link">
                <Bell className="h-5 w-5 text-muted-foreground" />
                {counts.notifications > 0 && <span className="absolute -top-0.5 -right-0.5 h-4 min-w-4 px-1 rounded-full bg-ray text-ink text-[10px] grid place-items-center font-bold">{counts.notifications}</span>}
              </Link>
            </>}
            <UserMenu user={user} logout={logout} />
          </div>
        </header>
        <main className="px-4 sm:px-6 lg:px-10 py-8 lg:py-10 max-w-[1440px] pb-24 lg:pb-10"><Outlet /></main>
      </div>
      <nav className="bottom-nav lg:hidden" data-testid="bottom-nav">
        {(BOTTOM[user.role] || BOTTOM.brand).map(([to, label, Icon]) => (
          <NavLink key={to} to={to} end={to === "/app" || to === "/admin"} className={({ isActive }) => (isActive ? "active" : "")} data-testid={`bottom-nav-${slug(label)}`}><Icon className="h-5 w-5" />{label}</NavLink>
        ))}
      </nav>
      <InstallDialog open={install} onOpenChange={setInstall} />
    </div>
  );
}
