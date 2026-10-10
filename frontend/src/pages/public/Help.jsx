import { useEffect, useRef, useState } from "react";
import { Bot, Send, UserRound, LifeBuoy } from "lucide-react";
import { toast } from "sonner";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { api, errMsg, streamSSE } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { Field, Prose } from "@/components/common";

const FAQ = [
  ["Who can create campaigns?", "Brands create campaigns and invite creators. Creators publish collaboration proposals and invite brands. Agencies create campaigns for clients who authorize them."],
  ["How does location matching work?", "Discovery supports same city, a distance radius, same state, same country, worldwide and remote. Smart ranking puts nearby compatible matches first without hiding good remote or global ones."],
  ["Why was part of my message hidden?", "Before an agreement, phone numbers, emails, messaging handles and payment links are hidden to protect both parties. You can appeal from Settings → Safety."],
  ["Are payments live?", "Not yet. Provider-managed payments and payouts launch in the next phase. Until then, no money moves through RayCollab."],
  ["When can I leave a review?", "Only after a collaboration is completed. Each party can review the other once."],
  ["How do I get verified?", "Submit identity, business or social checks on the Verification page. An administrator reviews each request."],
];

function TicketDialog({ open, onOpenChange, transcript }) {
  const { user } = useAuth();
  const [form, setForm] = useState({ subject: "", message: "", email: "" });
  const submit = async () => {
    try {
      await api.post("/support/tickets", { ...form, email: user ? null : form.email, transcript });
      toast.success("Ticket created — our team will reply soon");
      onOpenChange(false);
    } catch (e) { toast.error(errMsg(e)); }
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent data-testid="ticket-dialog">
        <DialogHeader><DialogTitle>Talk to a human</DialogTitle></DialogHeader>
        <div className="space-y-3">
          {!user && <Field label="Your email"><Input value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} data-testid="ticket-email-input" /></Field>}
          <Field label="Subject"><Input value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} data-testid="ticket-subject-input" /></Field>
          <Field label="How can we help?"><Textarea rows={4} value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} data-testid="ticket-message-input" /></Field>
          {transcript.length > 0 && <p className="text-xs text-slate-500">Your AI chat transcript will be attached.</p>}
        </div>
        <DialogFooter><Button onClick={submit} className="btn-glow" data-testid="ticket-submit-btn">Create ticket</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function SupportChat() {
  const [msgs, setMsgs] = useState([{ role: "assistant", content: "Hi! I'm RayCollab's AI support agent. Ask me anything about using the marketplace." }]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [ticket, setTicket] = useState(false);
  const [escalate, setEscalate] = useState(false);
  const end = useRef(null);
  useEffect(() => end.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }), [msgs]);

  const send = async () => {
    if (!text.trim() || busy) return;
    const history = msgs.slice(1);
    const q = text.trim();
    setText("");
    setBusy(true);
    setMsgs((m) => [...m, { role: "user", content: q }, { role: "assistant", content: "" }]);
    try {
      await streamSSE("/ai/support/stream", { message: q, history }, (ev) => {
        if (ev.delta) setMsgs((m) => { const c = [...m]; c[c.length - 1] = { role: "assistant", content: c[c.length - 1].content + ev.delta }; return c; });
        if (ev.error) toast.error(ev.error);
      });
      setMsgs((m) => {
        const last = m[m.length - 1].content;
        if (last.includes("[ESCALATE]")) {
          setEscalate(true);
          const c = [...m];
          c[c.length - 1] = { role: "assistant", content: last.replace("[ESCALATE]", "").trim() };
          return c;
        }
        return m;
      });
    } catch (e) { toast.error(e.message); } finally { setBusy(false); }
  };

  return (
    <div className="surface flex flex-col h-[560px]" data-testid="support-chat">
      <div className="px-5 py-4 border-b border-white/5 flex items-center justify-between">
        <p className="font-display font-semibold flex items-center gap-2"><Bot className="h-4 w-4 text-cyan-400" />AI Support</p>
        <Button size="sm" variant="outline" className="rounded-full bg-transparent" onClick={() => setTicket(true)} data-testid="talk-to-human-btn"><LifeBuoy className="h-4 w-4" />Talk to a human</Button>
      </div>
      <div className="flex-1 overflow-y-auto p-5 space-y-4">
        {msgs.map((m, i) => (
          <div key={i} className={`flex gap-3 ${m.role === "user" ? "justify-end" : ""}`}>
            {m.role !== "user" && <Bot className="h-5 w-5 text-cyan-400 shrink-0 mt-1" />}
            <div className={`max-w-[80%] rounded-2xl px-4 py-3 ${m.role === "user" ? "bg-blue-600 text-white" : "bg-white/[0.04] border border-white/5"}`}>
              {m.role === "user" ? <p className="text-sm">{m.content}</p> : <Prose text={m.content || "…"} />}
            </div>
            {m.role === "user" && <UserRound className="h-5 w-5 text-slate-400 shrink-0 mt-1" />}
          </div>
        ))}
        {escalate && (
          <div className="surface p-4 border-amber-500/30" data-testid="escalation-banner">
            <p className="text-sm">This needs a human. <button className="text-blue-400 underline" onClick={() => setTicket(true)}>Create a support ticket</button> with this conversation attached.</p>
          </div>
        )}
        <div ref={end} />
      </div>
      <div className="p-4 border-t border-white/5 flex gap-2">
        <Input value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === "Enter" && send()} placeholder="Ask a question…" data-testid="support-chat-input" />
        <Button onClick={send} disabled={busy} className="btn-glow" data-testid="support-chat-send"><Send className="h-4 w-4" /></Button>
      </div>
      <TicketDialog open={ticket} onOpenChange={setTicket} transcript={msgs.slice(1)} />
    </div>
  );
}

export default function Help() {
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 grid lg:grid-cols-2 gap-12" data-testid="help-page">
      <div>
        <p className="eyebrow">Help center</p>
        <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight mt-3">How can we help?</h1>
        <Accordion type="single" collapsible className="mt-10">
          {FAQ.map(([q, a], i) => (
            <AccordionItem key={q} value={`f${i}`} className="border-white/10">
              <AccordionTrigger className="text-left" data-testid={`faq-trigger-${i}`}>{q}</AccordionTrigger>
              <AccordionContent className="text-slate-400">{a}</AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </div>
      <SupportChat />
    </div>
  );
}
