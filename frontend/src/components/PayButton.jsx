import { useState } from "react";
import { CreditCard, Loader2, Lock } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/context/AuthContext";
import { api, errMsg } from "@/lib/api";
import { checkout, CANCELLED } from "@/lib/razorpay";

export const payErr = (e) => (e?.response ? errMsg(e) : e?.message || "Payment failed");

export function PayButton({ orderUrl, orderBody, label = "Pay securely", onPaid, disabled, className = "", testid = "pay-btn", size }) {
  const { config } = useAuth();
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    try {
      const { data: order } = await api.post(orderUrl, orderBody || {});
      const res = await checkout(order);
      toast.success("Payment confirmed");
      onPaid?.(res);
    } catch (e) {
      const m = payErr(e);
      if (m === CANCELLED) toast.message("Checkout closed — nothing was charged"); else toast.error(m);
    } finally { setBusy(false); }
  };
  if (!config?.payments_enabled) {
    return (
      <Button type="button" variant="secondary" size={size} className={`rounded-full ${className}`} disabled data-testid={`${testid}-disabled`} title="Payments are awaiting provider setup">
        <Lock className="h-4 w-4" />Payments open soon
      </Button>
    );
  }
  return (
    <Button type="button" size={size} className={`rounded-full btn-glow ${className}`} onClick={run} disabled={busy || disabled} data-testid={testid}>
      {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <CreditCard className="h-4 w-4" />}{label}
    </Button>
  );
}

export function PaymentsSetupNote({ testid = "payments-setup-note" }) {
  const { config } = useAuth();
  if (!config || config.payments_enabled) return null;
  return (
    <div className="surface p-5 mb-6 flex gap-3 items-start ring-1 ring-amber-500/20" data-testid={testid}>
      <Lock className="h-5 w-5 text-amber-300 shrink-0 mt-0.5" />
      <p className="text-sm text-slate-300">Payments are awaiting provider setup. Agreed amounts are recorded now; secure Razorpay funding and creator payouts switch on automatically as soon as the administrator connects the account.</p>
    </div>
  );
}
