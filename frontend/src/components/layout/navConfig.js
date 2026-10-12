import {
  LayoutDashboard, UserRound, AtSign, Images, Compass, Building2, Megaphone, PlusCircle, FolderKanban, Rocket, Inbox,
  HeartHandshake, Handshake, MessagesSquare, Briefcase, CalendarDays, Star, Wallet, Crown, CreditCard, Sparkles, Bell,
  Settings, BadgeCheck, Bookmark, CheckSquare, BarChart3, Users, ShieldCheck, Gavel, ScanSearch, Bot, MapPin, Mail,
  LifeBuoy, ScrollText, SlidersHorizontal, Percent, Banknote, Receipt, LineChart, Newspaper, Tags, Layers, WandSparkles,
} from "lucide-react";

const I = (to, label, icon, extra = {}) => ({ to, label, icon, ...extra });

const common = {
  deals: (role) => ({
    title: "Deals",
    items: [
      I("/app/invitations", role === "creator" ? "Brand Invitations" : "Invitations", Inbox),
      ...(role === "creator" ? [I("/app/interested", "Interested Brands", HeartHandshake)] : []),
      I("/app/negotiations", "Negotiations", Handshake),
      I("/app/chat", "Chat", MessagesSquare, { badge: "messages" }),
      I("/app/collaborations", "Collaborations", Briefcase),
      ...(role !== "creator" ? [I("/app/approvals", "Content Approval", CheckSquare)] : []),
      I("/app/calendar", "Calendar", CalendarDays),
    ],
  }),
  ai: {
    title: "AI",
    items: [I("/app/ai-studio", "AI Studio", WandSparkles, { ai: true }), I("/app/ai", "AI Assistant", Sparkles, { ai: true })],
  },
  account: {
    title: "Account",
    items: [
      I("/app/notifications", "Notifications", Bell, { badge: "notifications" }),
      I("/app/verification", "Verification", BadgeCheck),
      I("/app/settings", "Settings", Settings),
    ],
  },
};

const NAV = {
  creator: [
    { title: "Overview", items: [I("/app", "Dashboard", LayoutDashboard, { end: true }), I("/app/profile", "Profile", UserRound), I("/app/social", "Social Accounts", AtSign), I("/app/portfolio", "Portfolio", Images)] },
    { title: "Discover", items: [I("/app/discover/brands", "Discover Brands", Building2), I("/app/discover/campaigns", "Brand Campaigns", Compass)] },
    { title: "Campaigns", items: [I("/app/campaigns/new", "Create Campaign", PlusCircle), I("/app/campaigns", "My Campaigns", FolderKanban, { end: true }), I("/app/promotions", "Paid Promotions", Rocket)] },
    common.deals("creator"),
    common.ai,
    { title: "Growth", items: [I("/app/reviews", "Reviews", Star), I("/app/earnings", "Earnings & Payouts", Wallet), I("/app/analytics", "Analytics", BarChart3), I("/app/featured", "Featured Plans", Crown), I("/app/payments", "Payments", CreditCard)] },
    common.account,
  ],
  brand: [
    { title: "Overview", items: [I("/app", "Dashboard", LayoutDashboard, { end: true }), I("/app/profile", "Profile", UserRound)] },
    { title: "Discover", items: [I("/app/discover/creators", "Discover Creators", Compass), I("/app/shortlists", "Shortlists", Bookmark), I("/app/discover/campaigns", "Creator Campaigns", Megaphone)] },
    { title: "Campaigns", items: [I("/app/campaigns/new", "Create Campaign", PlusCircle), I("/app/campaigns", "My Campaigns", FolderKanban, { end: true })] },
    common.deals("brand"),
    common.ai,
    { title: "Growth", items: [I("/app/reviews", "Reviews", Star), I("/app/analytics", "Analytics", BarChart3), I("/app/payments", "Payments", CreditCard)] },
    common.account,
  ],
  agency: [
    { title: "Overview", items: [I("/app", "Dashboard", LayoutDashboard, { end: true }), I("/app/agency", "Clients & Roster", Users), I("/app/profile", "Agency Profile", UserRound)] },
    { title: "Discover", items: [I("/app/discover/creators", "Discover Creators", Compass), I("/app/discover/brands", "Discover Brands", Building2), I("/app/shortlists", "Shortlists", Bookmark)] },
    { title: "Campaigns", items: [I("/app/campaigns/new", "Create Campaign", PlusCircle), I("/app/campaigns", "Managed Campaigns", FolderKanban, { end: true })] },
    common.deals("agency"),
    common.ai,
    { title: "Growth", items: [I("/app/analytics", "Analytics", BarChart3), I("/app/reviews", "Reviews", Star), I("/app/featured", "Agency Plans", Crown), I("/app/payments", "Payments", CreditCard)] },
    common.account,
  ],
  admin: [
    { title: "Overview", items: [I("/admin", "Dashboard", LayoutDashboard, { end: true })] },
    { title: "People", items: [I("/admin/users", "Users", Users), I("/admin/brands", "Brands", Building2), I("/admin/creators", "Creators", UserRound), I("/admin/agencies", "Agencies", Layers), I("/admin/verification", "Verification", BadgeCheck)] },
    { title: "Marketplace", items: [I("/admin/campaigns", "Campaigns", Megaphone), I("/admin/reviews", "Reviews", Star), I("/admin/disputes", "Disputes", Gavel), I("/admin/investigations", "Investigations", ScanSearch)] },
    { title: "Monetization", items: [I("/admin/promotions", "Promotions", Rocket), I("/admin/featured", "Featured & Plans", Crown), I("/admin/plans", "Subscription Plans", Tags), I("/admin/commission", "Commission Rules", Percent), I("/admin/payments", "Payments", Banknote), I("/admin/payouts", "Payouts", Receipt), I("/admin/revenue", "Revenue Reports", LineChart)] },
    { title: "Platform", items: [I("/admin/ai", "AI Settings", Bot), I("/admin/locations", "Locations", MapPin), I("/admin/notifications", "Notifications", Mail), I("/admin/support", "Support & Contact", LifeBuoy), I("/admin/blog", "Blog", Newspaper), I("/admin/audit", "Audit Logs", ScrollText), I("/admin/settings", "Platform Settings", SlidersHorizontal)] },
  ],
};

export const navFor = (role) => NAV[role] || [];
export { ShieldCheck };
