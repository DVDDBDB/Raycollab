import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { CreditCard, FileText, Printer } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api, errMsg, fmtDate, money } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { EmptyState, Loader, PageHeader, StatusBadge, Tone } from "@/components/common";
import { PaymentsSetupNote } from "@/components/PayButton";

const KIND = { collaboration: "Collaboration", promotion: "Promotion", subscription: "Subscription" };

function InvoiceDialog({ id, onClose }) {
  const [inv, setInv] = useState(null);
  useEffect(() => { if (id) api.get(`/payments/${id}/invoice`).then((r) => setInv(r.data)).catch((e) => { toast.error(errMsg(e)); onClose(); }); }, [id, onClose]);
  const p = inv?.payment;
  return (
    <Dialog open={!!id} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg" data-testid="invoice-dialog">
        <DialogHeader><DialogTitle className="flex items-center gap-2"><FileText className="h-4 w-4" />Invoice</DialogTitle></DialogHeader>
        {!inv ? <Loader /> : (
          <div className="space-y-4 text-sm" id="invoice-print">
            <div className="flex justify-between"><div><p className="font-display text-lg font-semibold">{inv.issuer.brand}</p><p className="text-xs text-slate-400">{inv.issuer.name}</p></div>
              <div className="text-right"><p className="font-mono" data-testid="invoice-no">{inv.invoice_no}</p><p className="text-xs text-slate-400">{fmtDate(p.created_at)}</p></div></div>
            <div className="grid grid-cols-2 gap-3 border-t border-white/5 pt-3">
              <div><p className="text-xs text-slate-500">Billed to</p><p>{inv.payer?.name || "—"}</p></div>
              {inv.payee && <div><p className="text-xs text-slate-500">Payee</p><p>{inv.payee.name}</p></div>}
            </div>
            <div className="rounded-xl border border-white/5 p-3 space-y-1.5">
              <div className="flex justify-between"><span>{p.description}</span><span className="font-mono">{money(p.amount, p.currency)}</span></div>
              {p.kind === "collaboration" && <>
                <div className="flex justify-between text-slate-400"><span>Platform commission ({p.commission_pct}%)</span><span className="font-mono">{money(p.commission_amount, p.currency)}</span></div>
                <div className="flex justify-between text-slate-400"><span>Creator share</span><span className="font-mono">{money(p.creator_amount, p.currency)}</span></div>
              </>}
              <div className="flex justify-between font-semibold border-t border-white/5 pt-1.5"><span>Total paid</span><span className="font-mono">{money(p.amount, p.currency)}</span></div>
            </div>
            <div className="flex items-center justify-between"><StatusBadge status={p.status} />{p.provider_payment_id && <span className="text-xs font-mono text-slate-400">Razorpay {p.provider_payment_id}</span>}</div>
            <p className="text-[11px] text-slate-500">{inv.issuer.tax_note}</p>
            <Button size="sm" variant="secondary" className="rounded-full" onClick={() => window.print()} data-testid="invoice-print-btn"><Printer className="h-4 w-4" />Print / save PDF</Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

export default function Payments() {
  const { user } = useAuth();
  const [items, setItems] = useState(null);
  const [inv, setInv] = useState(null);
  useEffect(() => { api.get("/payments/mine").then((r) => setItems(r.data)); }, []);
  const creator = user.role === "creator";
  return (
    <div data-testid="payments-page">
      <PageHeader title="Payments" subtitle={creator ? "Payments brands have secured for your collaborations, plus your own purchases." : "Everything you have paid through RayCollab — collaboration funding, promotions and plans."}
        actions={creator && <Button variant="secondary" className="rounded-full" asChild><Link to="/app/earnings" data-testid="payments-earnings-link">Earnings & payouts</Link></Button>} />
      <PaymentsSetupNote />
      {!items ? <Loader /> : items.length === 0 ? <EmptyState icon={CreditCard} title="No payments yet" text={creator ? "When a brand funds one of your collaborations it appears here." : "Fund a collaboration from its page, or buy a promotion or plan."} /> : (
        <div className="surface overflow-x-auto">
          <Table data-testid="payments-table">
            <TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Type</TableHead><TableHead>Description</TableHead><TableHead>{creator ? "Brand" : "Creator"}</TableHead><TableHead>Amount</TableHead><TableHead>Status</TableHead><TableHead /></TableRow></TableHeader>
            <TableBody>{items.map((p) => (
              <TableRow key={p.id} data-testid={`payment-row-${p.id}`}>
                <TableCell className="text-xs text-slate-400 whitespace-nowrap">{fmtDate(p.created_at)}</TableCell>
                <TableCell><Tone tone="blue">{KIND[p.kind] || p.kind}</Tone></TableCell>
                <TableCell className="max-w-xs truncate">{p.description}</TableCell>
                <TableCell className="text-sm text-slate-400">{(creator ? p.brand : p.creator)?.name || "—"}</TableCell>
                <TableCell className="font-mono">{money(creator && p.kind === "collaboration" ? p.creator_amount : p.amount, p.currency)}</TableCell>
                <TableCell><StatusBadge status={p.status} /></TableCell>
                <TableCell><Button size="sm" variant="ghost" onClick={() => setInv(p.id)} data-testid={`invoice-btn-${p.id}`}><FileText className="h-3.5 w-3.5" />Invoice</Button></TableCell>
              </TableRow>
            ))}</TableBody>
          </Table>
        </div>
      )}
      <InvoiceDialog id={inv} onClose={() => setInv(null)} />
    </div>
  );
}
