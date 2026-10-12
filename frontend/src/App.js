import "@/App.css";
import { BrowserRouter, Routes, Route, Navigate, useLocation } from "react-router-dom";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider, useAuth } from "@/context/AuthContext";
import { PrefsProvider } from "@/context/PrefsContext";
import { FullLoader } from "@/components/common";
import PublicLayout from "@/components/layout/PublicLayout";
import DashboardLayout from "@/components/layout/DashboardLayout";
import Home from "@/pages/public/Home";
import { HowItWorks, Pricing, FeaturedCreators } from "@/pages/public/Info";
import Help from "@/pages/public/Help";
import { BlogList, BlogPost } from "@/pages/public/Blog";
import Legal from "@/pages/public/Legal";
import PublicProfile from "@/pages/public/PublicProfile";
import { Login, Signup, ForgotPassword, ResetPassword } from "@/pages/auth/AuthPages";
import AuthCallback from "@/pages/auth/AuthCallback";
import Onboarding from "@/pages/Onboarding";
import Discover from "@/pages/app/Discover";
import Dashboard from "@/pages/app/Dashboard";
import ProfileEdit from "@/pages/app/ProfileEdit";
import { SocialAccounts, Portfolio } from "@/pages/app/SocialPortfolio";
import CampaignForm from "@/pages/app/CampaignForm";
import MyCampaigns from "@/pages/app/MyCampaigns";
import CampaignDetail from "@/pages/app/CampaignDetail";
import Invitations from "@/pages/app/Invitations";
import { NegotiationsList, NegotiationDetail } from "@/pages/app/Negotiations";
import Chat from "@/pages/app/Chat";
import { CollaborationsList, CollaborationDetail, ContentApprovals } from "@/pages/app/Collaborations";
import Reviews from "@/pages/app/Reviews";
import CalendarPage from "@/pages/app/CalendarPage";
import { Earnings, Analytics } from "@/pages/app/Insights";
import AIAssistant from "@/pages/app/AIAssistant";
import Notifications from "@/pages/app/Notifications";
import Settings from "@/pages/app/Settings";
import Verification from "@/pages/app/Verification";
import Shortlists from "@/pages/app/Shortlists";
import Agency from "@/pages/app/Agency";
import Payments from "@/pages/app/Payments";
import Promotions from "@/pages/app/Promotions";
import Featured from "@/pages/app/Featured";
import AIStudio from "@/pages/app/AIStudio";
import { AdminDashboard, AdminUsers } from "@/pages/admin/AdminCore";
import { AdminVerification, AdminCampaigns, AdminReviews, AdminDisputes, AdminInvestigations } from "@/pages/admin/AdminTrust";
import { AdminAI, AdminLocations, AdminNotifications, AdminSupport, AdminAudit, AdminSettings, AdminBlog } from "@/pages/admin/AdminSystem";
import { AdminPayments, AdminPayouts, AdminRevenue } from "@/pages/admin/AdminMoney";
import { AdminPromotions, AdminPlans, AdminFeatured, AdminCommission } from "@/pages/admin/AdminCatalog";

function Protected({ children, roles, allowUnonboarded }) {
  const { user } = useAuth();
  const loc = useLocation();
  if (user === null) return <FullLoader />;
  if (!user) return <Navigate to="/login" state={{ from: loc.pathname }} replace />;
  if (!allowUnonboarded && user.role !== "admin" && (!user.onboarded || !user.role)) return <Navigate to="/onboarding" replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to={user.role === "admin" ? "/admin" : "/app"} replace />;
  return children;
}

const only = (roles, el) => <Protected roles={roles}>{el}</Protected>;
const MARKET = ["brand", "creator", "agency"];

function AppRouter() {
  const location = useLocation();
  if (location.hash?.includes("session_id=")) return <AuthCallback />;
  return (
    <Routes>
      <Route element={<PublicLayout />}>
        <Route path="/" element={<Home />} />
        <Route path="/discover/creators" element={<Discover kind="creators" publicMode />} />
        <Route path="/discover/brands" element={<Discover kind="brands" publicMode />} />
        <Route path="/discover/campaigns" element={<Discover kind="campaigns" publicMode />} />
        <Route path="/how-it-works" element={<HowItWorks />} />
        <Route path="/pricing" element={<Pricing />} />
        <Route path="/featured" element={<FeaturedCreators />} />
        <Route path="/help" element={<Help />} />
        <Route path="/blog" element={<BlogList />} />
        <Route path="/blog/:slug" element={<BlogPost />} />
        <Route path="/legal/:doc" element={<Legal />} />
        <Route path="/u/:id" element={<PublicProfile />} />
        <Route path="/c/:id" element={<CampaignDetail publicMode />} />
      </Route>
      <Route path="/login" element={<Login />} />
      <Route path="/signup" element={<Signup />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route path="/onboarding" element={<Protected allowUnonboarded><Onboarding /></Protected>} />

      <Route path="/app" element={<Protected roles={MARKET}><DashboardLayout /></Protected>}>
        <Route index element={<Dashboard />} />
        <Route path="profile" element={<ProfileEdit />} />
        <Route path="social" element={only(["creator"], <SocialAccounts />)} />
        <Route path="portfolio" element={<Portfolio />} />
        <Route path="discover/creators" element={<Discover kind="creators" />} />
        <Route path="discover/brands" element={<Discover kind="brands" />} />
        <Route path="discover/campaigns" element={<Discover kind="campaigns" />} />
        <Route path="campaigns" element={<MyCampaigns />} />
        <Route path="campaigns/new" element={<CampaignForm />} />
        <Route path="campaigns/:id" element={<CampaignDetail />} />
        <Route path="campaigns/:id/edit" element={<CampaignForm />} />
        <Route path="shortlists" element={only(["brand", "agency"], <Shortlists />)} />
        <Route path="invitations" element={<Invitations key="inv" />} />
        <Route path="interested" element={<Invitations key="interest" interestOnly />} />
        <Route path="negotiations" element={<NegotiationsList />} />
        <Route path="negotiations/:id" element={<NegotiationDetail />} />
        <Route path="chat" element={<Chat />} />
        <Route path="chat/:id" element={<Chat />} />
        <Route path="collaborations" element={<CollaborationsList />} />
        <Route path="collaborations/:id" element={<CollaborationDetail />} />
        <Route path="approvals" element={only(["brand", "agency"], <ContentApprovals />)} />
        <Route path="calendar" element={<CalendarPage />} />
        <Route path="reviews" element={<Reviews />} />
        <Route path="earnings" element={only(["creator"], <Earnings />)} />
        <Route path="analytics" element={<Analytics />} />
        <Route path="ai" element={<AIAssistant />} />
        <Route path="notifications" element={<Notifications />} />
        <Route path="settings" element={<Settings />} />
        <Route path="verification" element={<Verification />} />
        <Route path="agency" element={only(["agency"], <Agency />)} />
        <Route path="ai-studio" element={<AIStudio />} />
        <Route path="promotions" element={only(["creator"], <Promotions />)} />
        <Route path="featured" element={only(["creator", "agency"], <Featured />)} />
        <Route path="payments" element={<Payments />} />
      </Route>

      <Route path="/admin" element={<Protected roles={["admin"]}><DashboardLayout /></Protected>}>
        <Route index element={<AdminDashboard />} />
        <Route path="users" element={<AdminUsers key="all" />} />
        <Route path="brands" element={<AdminUsers key="brand" role="brand" />} />
        <Route path="creators" element={<AdminUsers key="creator" role="creator" />} />
        <Route path="agencies" element={<AdminUsers key="agency" role="agency" />} />
        <Route path="verification" element={<AdminVerification />} />
        <Route path="campaigns" element={<AdminCampaigns />} />
        <Route path="reviews" element={<AdminReviews />} />
        <Route path="disputes" element={<AdminDisputes />} />
        <Route path="investigations" element={<AdminInvestigations />} />
        <Route path="ai" element={<AdminAI />} />
        <Route path="locations" element={<AdminLocations />} />
        <Route path="notifications" element={<AdminNotifications />} />
        <Route path="support" element={<AdminSupport />} />
        <Route path="audit" element={<AdminAudit />} />
        <Route path="settings" element={<AdminSettings />} />
        <Route path="blog" element={<AdminBlog />} />
        <Route path="promotions" element={<AdminPromotions />} />
        <Route path="featured" element={<AdminFeatured />} />
        <Route path="plans" element={<AdminPlans />} />
        <Route path="commission" element={<AdminCommission />} />
        <Route path="payments" element={<AdminPayments />} />
        <Route path="payouts" element={<AdminPayouts />} />
        <Route path="revenue" element={<AdminRevenue />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <div className="App">
      <BrowserRouter>
        <AuthProvider>
          <PrefsProvider>
            <TooltipProvider delayDuration={150}>
              <AppRouter />
              <Toaster position="top-right" theme="dark" richColors />
            </TooltipProvider>
          </PrefsProvider>
        </AuthProvider>
      </BrowserRouter>
    </div>
  );
}
