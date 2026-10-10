import { useState } from "react";
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { Building2, Layers, UserRound, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { api, errMsg } from "@/lib/api";
import { useAuth, homeFor } from "@/context/AuthContext";
import { Field, Logo } from "@/components/common";

function Shell({ title, subtitle, children }) {
  return (
    <div className="min-h-screen grid lg:grid-cols-2 bg-[#070D1E]">
      <div className="hidden lg:block relative overflow-hidden">
        <img src="/images/demo/creator5.jpg" alt="" className="absolute inset-0 h-full w-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#070D1E] via-[#070D1E]/40 to-[#070D1E]/10" />
        <div className="absolute bottom-12 left-12 right-12">
          <p className="font-display text-5xl font-extrabold tracking-tight leading-tight">Connect.<br />Create.<br /><span className="text-electric">Amplify.</span></p>
        </div>
      </div>
      <div className="flex flex-col px-6 sm:px-12 py-10">
        <Logo />
        <div className="flex-1 flex items-center">
          <div className="w-full max-w-md mx-auto reveal">
            <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight">{title}</h1>
            {subtitle && <p className="text-slate-400 mt-2">{subtitle}</p>}
            <div className="mt-8">{children}</div>
          </div>
        </div>
      </div>
    </div>
  );
}

function GoogleButton() {
  const go = () => {
    // REMINDER: DO NOT HARDCODE THE URL, OR ADD ANY FALLBACKS OR REDIRECT URLS, THIS BREAKS THE AUTH
    const redirectUrl = window.location.origin + "/app";
    window.location.href = `https://auth.emergentagent.com/?redirect=${encodeURIComponent(redirectUrl)}`;
  };
  return (
    <Button type="button" variant="outline" className="w-full rounded-full bg-white text-[#070D1E] hover:bg-slate-100 border-white" onClick={go} data-testid="google-login-btn">
      <svg viewBox="0 0 24 24" className="h-4 w-4"><path fill="#4285F4" d="M22.6 12.2c0-.8-.1-1.5-.2-2.2H12v4.2h5.9a5 5 0 0 1-2.2 3.3v2.7h3.6c2.1-1.9 3.3-4.8 3.3-8z" /><path fill="#34A853" d="M12 23c3 0 5.5-1 7.3-2.7l-3.6-2.7c-1 .7-2.2 1.1-3.7 1.1-2.9 0-5.3-1.9-6.2-4.5H2.1v2.8A11 11 0 0 0 12 23z" /><path fill="#FBBC05" d="M5.8 14.2a6.6 6.6 0 0 1 0-4.3V7.1H2.1a11 11 0 0 0 0 9.9l3.7-2.8z" /><path fill="#EA4335" d="M12 5.4c1.6 0 3.1.6 4.2 1.7l3.2-3.2A11 11 0 0 0 2.1 7.1l3.7 2.8C6.7 7.3 9.1 5.4 12 5.4z" /></svg>
      Continue with Google
    </Button>
  );
}

const Divider = () => <div className="flex items-center gap-3 my-6 text-xs text-slate-500"><span className="h-px flex-1 bg-white/10" />or<span className="h-px flex-1 bg-white/10" /></div>;

export function Login() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const loc = useLocation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  if (user) return <Navigate to={homeFor(user)} replace />;
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const u = await login(email, password);
      navigate(loc.state?.from && u.role !== "admin" ? loc.state.from : homeFor(u), { replace: true });
    } catch (err) { toast.error(errMsg(err)); } finally { setBusy(false); }
  };
  return (
    <Shell title="Welcome back" subtitle="Log in to your RayCollab workspace.">
      <GoogleButton />
      <Divider />
      <form onSubmit={submit} className="space-y-4" data-testid="login-form">
        <Field label="Email"><Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} data-testid="login-email-input" /></Field>
        <Field label="Password"><Input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} data-testid="login-password-input" /></Field>
        <div className="flex justify-end"><Link to="/forgot-password" className="text-xs text-blue-400 hover:underline" data-testid="forgot-password-link">Forgot password?</Link></div>
        <Button type="submit" disabled={busy} className="w-full rounded-full btn-glow" data-testid="login-submit-btn">{busy && <Loader2 className="h-4 w-4 animate-spin" />}Log in</Button>
      </form>
      <p className="text-sm text-slate-400 mt-6 text-center">New to RayCollab? <Link to="/signup" className="text-blue-400 hover:underline" data-testid="goto-signup-link">Create an account</Link></p>
    </Shell>
  );
}

const ROLES = [["brand", "Brand", Building2, "Find creators & run campaigns"], ["creator", "Creator", UserRound, "Get discovered & collaborate"], ["agency", "Agency", Layers, "Manage brands & creators"]];

export function Signup() {
  const { user, register } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [form, setForm] = useState({ name: "", email: "", password: "", role: params.get("role") || "brand", accept_terms: false });
  const [busy, setBusy] = useState(false);
  if (user) return <Navigate to={homeFor(user)} replace />;
  const submit = async (e) => {
    e.preventDefault();
    if (!form.accept_terms) return toast.error("Please accept the Terms and Privacy Policy");
    setBusy(true);
    try {
      await register(form);
      navigate("/onboarding", { replace: true });
    } catch (err) { toast.error(errMsg(err)); } finally { setBusy(false); }
  };
  return (
    <Shell title="Create your account" subtitle="Free to join. Pick how you'll use RayCollab.">
      <div className="grid grid-cols-3 gap-2 mb-6" data-testid="signup-role-select">
        {ROLES.map(([k, label, Icon, hint]) => (
          <button type="button" key={k} onClick={() => setForm({ ...form, role: k })} data-testid={`signup-role-${k}`}
            className={`rounded-2xl border p-3 text-left transition-colors ${form.role === k ? "border-blue-500 bg-blue-600/15" : "border-white/10 hover:border-white/25"}`}>
            <Icon className="h-4 w-4 text-blue-400" /><p className="font-medium text-sm mt-2">{label}</p><p className="text-[10px] text-slate-500 leading-tight mt-0.5">{hint}</p>
          </button>
        ))}
      </div>
      <form onSubmit={submit} className="space-y-4" data-testid="signup-form">
        <Field label={form.role === "creator" ? "Your name" : "Your name (you can add company details next)"}><Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} data-testid="signup-name-input" /></Field>
        <Field label="Email"><Input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} data-testid="signup-email-input" /></Field>
        <Field label="Password" hint="At least 8 characters"><Input type="password" required minLength={8} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} data-testid="signup-password-input" /></Field>
        <label className="flex items-start gap-2 text-sm text-slate-400">
          <Checkbox checked={form.accept_terms} onCheckedChange={(v) => setForm({ ...form, accept_terms: !!v })} data-testid="signup-terms-checkbox" className="mt-0.5" />
          <span>I agree to the <Link to="/legal/terms" className="text-blue-400">Terms</Link>, <Link to="/legal/privacy" className="text-blue-400">Privacy Policy</Link> and <Link to="/legal/non-circumvention" className="text-blue-400">Non-Circumvention Policy</Link>.</span>
        </label>
        <Button type="submit" disabled={busy} className="w-full rounded-full btn-glow" data-testid="signup-submit-btn">{busy && <Loader2 className="h-4 w-4 animate-spin" />}Create account</Button>
      </form>
      <Divider />
      <GoogleButton />
      <p className="text-sm text-slate-400 mt-6 text-center">Already have an account? <Link to="/login" className="text-blue-400 hover:underline" data-testid="goto-login-link">Log in</Link></p>
    </Shell>
  );
}

export function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(null);
  const submit = async (e) => {
    e.preventDefault();
    try { const { data } = await api.post("/auth/forgot-password", { email }); setSent(data.message); } catch (err) { toast.error(errMsg(err)); }
  };
  return (
    <Shell title="Reset your password" subtitle="We'll generate a secure reset link.">
      {sent ? <p className="text-slate-300" data-testid="forgot-sent-msg">{sent} Email delivery is not connected yet — contact support if you don't receive it.</p> : (
        <form onSubmit={submit} className="space-y-4">
          <Field label="Email"><Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} data-testid="forgot-email-input" /></Field>
          <Button type="submit" className="w-full rounded-full btn-glow" data-testid="forgot-submit-btn">Send reset link</Button>
        </form>
      )}
      <p className="text-sm mt-6 text-center"><Link to="/login" className="text-blue-400">Back to login</Link></p>
    </Shell>
  );
}

export function ResetPassword() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const submit = async (e) => {
    e.preventDefault();
    try { await api.post("/auth/reset-password", { token: params.get("token"), password }); toast.success("Password updated"); navigate("/login"); } catch (err) { toast.error(errMsg(err)); }
  };
  return (
    <Shell title="Choose a new password">
      <form onSubmit={submit} className="space-y-4">
        <Field label="New password"><Input type="password" minLength={8} required value={password} onChange={(e) => setPassword(e.target.value)} data-testid="reset-password-input" /></Field>
        <Button type="submit" className="w-full rounded-full btn-glow" data-testid="reset-submit-btn">Update password</Button>
      </form>
    </Shell>
  );
}
