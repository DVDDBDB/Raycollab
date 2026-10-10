import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Check, Inbox, Undo2, X, ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { api, errMsg, money, timeAgo } from "@/lib/api";
import { EmptyState, Loader, PageHeader, StatusBadge, Tone, UserAvatar, VerifiedBadge } from "@/components/common";

export default function Invitations({ interestOnly }) {
  const navigate = useNavigate();
  const [box, setBox] = useState("received");
  const [items, setItems] = useState(null);
  const kind = interestOnly ? "interest" : undefined;
  const load = useCallback(() => { setItems(null); api.get("/invitations", { params: { box: interestOnly ? "received" : box, kind } }).then((r) => setItems(r.data)); }, [box, kind, interestOnly]);
  useEffect(() => { load(); }, [load]);
  const respond = async (id, action) => {
    try {
      const { data } = await api.post(`/invitations/${id}/respond`, { action });
      if (data.negotiation_id) { toast.success("Accepted — negotiation room opened"); navigate(`/app/negotiations/${data.negotiation_id}`); } else load();
    } catch (e) { toast.error(errMsg(e)); }
  };
  const withdraw = async (id) => { try { await api.post(`/invitations/${id}/withdraw`); load(); } catch (e) { toast.error(errMsg(e)); } };
  return (
    <div data-testid={interestOnly ? "interested-brands-page" : "invitations-page"}>
      <PageHeader title={interestOnly ? "Interested brands" : "Invitations"} subtitle={interestOnly ? "Brands that expressed interest in your collaboration proposals." : "Invitations you received and sent, plus applications and interest."} />
      {!interestOnly && <Tabs value={box} onValueChange={setBox} className="mb-6"><TabsList><TabsTrigger value="received" data-testid="invitations-tab-received">Received</TabsTrigger><TabsTrigger value="sent" data-testid="invitations-tab-sent">Sent</TabsTrigger></TabsList></Tabs>}
      {!items ? <Loader /> : items.length === 0 ? <EmptyState icon={Inbox} title="Nothing here yet" /> : (
        <div className="space-y-3">
          {items.map((i) => {
            const other = (interestOnly || box === "received") ? i.from_user : i.to_user;
            const received = interestOnly || box === "received";
            return (
              <div key={i.id} className="surface p-5 flex flex-col md:flex-row gap-4" data-testid={`invitation-card-${i.id}`}>
                <UserAvatar user={other} />
                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link to={`/u/${other?.id}`} className="font-medium hover:text-blue-300">{other?.name}</Link>
                    {other?.verified && <VerifiedBadge role={other.role} />}
                    <Tone tone={i.kind === "interest" ? "cyan" : "blue"}>{i.kind === "interest" ? (received ? "Interested in your campaign" : "Your application") : (received ? "Invited you" : "You invited")}</Tone>
                    <StatusBadge status={i.status} />
                  </div>
                  <Link to={`/app/campaigns/${i.campaign_id}`} className="text-sm text-blue-300 hover:underline">{i.campaign_title}</Link>
                  {i.message && <p className="text-sm text-slate-400 whitespace-pre-line line-clamp-4">{i.message}</p>}
                  {i.contact_flags?.length > 0 && <p className="text-xs text-amber-300 flex items-center gap-1"><ShieldAlert className="h-3.5 w-3.5" />Contact details were hidden before agreement</p>}
                  <p className="text-xs text-slate-500">{i.proposed_fee ? `Proposed fee ${money(i.proposed_fee, i.currency)} · ` : ""}{timeAgo(i.created_at)}</p>
                </div>
                <div className="flex gap-2 md:self-center">
                  {received && i.status === "pending" && <>
                    <Button size="sm" className="rounded-full btn-glow" onClick={() => respond(i.id, "accept")} data-testid={`invitation-accept-${i.id}`}><Check className="h-4 w-4" />Accept</Button>
                    <Button size="sm" variant="ghost" onClick={() => respond(i.id, "decline")} data-testid={`invitation-decline-${i.id}`}><X className="h-4 w-4" />Decline</Button>
                  </>}
                  {!received && i.status === "pending" && <Button size="sm" variant="ghost" onClick={() => withdraw(i.id)} data-testid={`invitation-withdraw-${i.id}`}><Undo2 className="h-4 w-4" />Withdraw</Button>}
                  {i.negotiation_id && <Button size="sm" variant="secondary" asChild><Link to={`/app/negotiations/${i.negotiation_id}`} data-testid={`invitation-negotiation-${i.id}`}>Open negotiation</Link></Button>}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
