import { api } from "@/lib/api";

let loading = null;

export function loadRazorpay() {
  if (window.Razorpay) return Promise.resolve(true);
  if (!loading) {
    loading = new Promise((resolve) => {
      const s = document.createElement("script");
      s.src = "https://checkout.razorpay.com/v1/checkout.js";
      s.onload = () => resolve(true);
      s.onerror = () => { loading = null; resolve(false); };
      document.body.appendChild(s);
    });
  }
  return loading;
}

export const CANCELLED = "Payment cancelled";

export async function checkout(order) {
  const ok = await loadRazorpay();
  if (!ok) throw new Error("Could not load the Razorpay checkout. Check your connection and try again.");
  return new Promise((resolve, reject) => {
    const rzp = new window.Razorpay({
      key: order.key_id, amount: order.amount, currency: order.currency, name: order.name, description: order.description,
      order_id: order.order_id, prefill: order.prefill, theme: { color: "#2563EB" },
      modal: { ondismiss: () => reject(new Error(CANCELLED)) },
      handler: async (res) => {
        try {
          const { data } = await api.post("/payments/verify", { payment_id: order.payment_id, ...res });
          resolve(data);
        } catch (e) { reject(e); }
      },
    });
    rzp.on("payment.failed", (r) => reject(new Error(r?.error?.description || "Payment failed")));
    rzp.open();
  });
}
