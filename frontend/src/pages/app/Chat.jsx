import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Flag, Languages, MessagesSquare, Send, ShieldAlert, ShieldCheck, Sparkles, FileText } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { api, errMsg, timeAgo } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { AIButton, EmptyState, Loader, PageHeader, Prose, Tone, UserAvatar } from "@/components/common";

function ConvList({ convs, active }) {
  if (!convs.length) return <EmptyState icon={MessagesSquare} title="No conversations" text="Message a brand or creator from their profile." />;
  return (
    <div className="space-y-1" data-testid="conversation-list">
      {convs.map((c) => {
        const o = c.others[0];
        return (
          <Link key={c.id} to={`/app/chat/${c.id}`} data-testid={`conversation-${c.id}`}
            className={`flex items-center gap-3 rounded-xl p-3 transition-colors ${active === c.id ? "bg-blue-600/15 ring-1 ring-blue-500/30" : "hover:bg-white/5"}`}>
            <UserAvatar user={o} size="sm" />
            <div className="flex-1 min-w-0">
              <div className="flex justify-between gap-2"><p className="text-sm font-medium truncate">{c.others.map((x) => x?.name).join(", ")}</p><span className="text-[10px] text-slate-500 shrink-0">{timeAgo(c.last_message_at)}</span></div>
              <p className="text-xs text-slate-500 truncate">{c.title ? `${c.title} · ` : ""}{c.last_message || "No messages yet"}</p>
            </div>
            {c.my_unread > 0 && <span className="h-5 min-w-5 px-1.5 rounded-full bg-blue-600 text-[10px] grid place-items-center">{c.my_unread}</span>}
          </Link>
        );
      })}
    </div>
  );
}

function Message({ m, mine, people }) {
  const [tr, setTr] = useState(null);
  const translate = async () => {
    try { const { data } = await api.post("/ai/chat/translate", { text: m.text, target_language: navigator.language || "English" }); setTr(data.text); } catch (e) { toast.error(errMsg(e)); }
  };
  const report = async () => {
    try { await api.post("/reports", { target_type: "message", target_id: m.id, reason: "off_platform" }); toast.success("Reported for review"); } catch (e) { toast.error(errMsg(e)); }
  };
  return (
    <div className={`flex ${mine ? "justify-end" : ""} group`} data-testid={`message-${m.id}`}>
      <div className="max-w-[78%] space-y-1">
        {!mine && <p className="text-[11px] text-slate-500">{people[m.sender_id]?.name}</p>}
        <div className={`rounded-2xl px-4 py-2.5 text-sm whitespace-pre-line break-words ${mine ? "bg-blue-600 text-white rounded-br-md" : "bg-white/[0.05] border border-white/5 rounded-bl-md"}`}>{m.text}</div>
        {tr && <div className="rounded-xl bg-cyan-500/5 border border-cyan-500/20 px-3 py-2 text-xs text-cyan-100">{tr}</div>}
        {m.flag?.warning && mine && (
          <p className="text-[11px] text-amber-300 flex items-start gap-1" data-testid="chat-anti-circumvention-warning"><ShieldAlert className="h-3.5 w-3.5 shrink-0 mt-px" />{m.status === "held" ? "Held for human review. " : ""}{m.flag.warning}</p>
        )}
        <div className={`flex gap-3 text-[10px] text-slate-500 ${mine ? "justify-end" : ""}`}>
          <span>{timeAgo(m.created_at)}</span>
          {m.status === "masked" && <span className="text-amber-400">contact hidden</span>}
          {!mine && <button onClick={translate} className="opacity-0 group-hover:opacity-100 hover:text-cyan-300 flex items-center gap-1" data-testid={`translate-btn-${m.id}`}><Languages className="h-3 w-3" />Translate</button>}
          {!mine && <button onClick={report} className="opacity-0 group-hover:opacity-100 hover:text-red-300 flex items-center gap-1" data-testid={`report-msg-btn-${m.id}`}><Flag className="h-3 w-3" />Report</button>}
        </div>
      </div>
    </div>
  );
}

function Thread({ id }) {
  const { user } = useAuth();
  const [conv, setConv] = useState(null);
  const [msgs, setMsgs] = useState([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [draftBusy, setDraftBusy] = useState(false);
  const [summary, setSummary] = useState(null);
  const end = useRef(null);
  const lastAt = useRef(null);

  const poll = useCallback(async (initial) => {
    const { data } = await api.get(`/conversations/${id}/messages`, { params: initial ? {} : { after: lastAt.current || undefined } });
    setConv(data.conversation);
    if (data.messages.length) {
      lastAt.current = data.messages[data.messages.length - 1].created_at;
      setMsgs((m) => (initial ? data.messages : [...m, ...data.messages.filter((x) => !m.some((y) => y.id === x.id))]));
    }
  }, [id]);

  useEffect(() => {
    lastAt.current = null;
    setMsgs([]);
    poll(true);
    const t = setInterval(() => poll(false).catch(() => null), 4000);
    return () => clearInterval(t);
  }, [poll]);
  useEffect(() => { end.current?.scrollIntoView({ block: "nearest" }); }, [msgs.length]);

  const send = async () => {
    if (!text.trim()) return;
    setBusy(true);
    try {
      const { data } = await api.post(`/conversations/${id}/messages`, { text });
      setText("");
      lastAt.current = data.created_at;
      setMsgs((m) => [...m, data]);
      if (data.flag?.warning) toast.warning(data.flag.warning);
    } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  };
  const draft = async () => {
    setDraftBusy(true);
    try { const { data } = await api.post("/ai/chat/draft", { conversation_id: id, intent: text }); setText(data.text); } catch (e) { toast.error(errMsg(e)); } finally { setDraftBusy(false); }
  };
  const summarize = async () => {
    setSummary("…");
    try { const { data } = await api.post("/ai/chat/summarize", { conversation_id: id }); setSummary(data.text); } catch (e) { toast.error(errMsg(e)); setSummary(null); }
  };
  if (!conv) return <Loader />;
  const others = conv.participants.filter((p) => p !== user.id).map((p) => conv.people[p]);
  return (
    <div className="surface flex flex-col h-[calc(100vh-12rem)] min-h-[480px]" data-testid="chat-thread">
      <div className="px-5 py-4 border-b border-white/5 flex flex-wrap items-center gap-3 justify-between">
        <div className="flex items-center gap-3 min-w-0">
          <Link to="/app/chat" className="lg:hidden"><ArrowLeft className="h-4 w-4" /></Link>
          <UserAvatar user={others[0]} size="sm" />
          <div className="min-w-0"><p className="font-medium truncate">{others.map((o) => o?.name).join(", ")}</p>{conv.title && <p className="text-xs text-slate-500 truncate">{conv.title}</p>}</div>
        </div>
        <div className="flex items-center gap-2">
          {conv.agreement_in_place ? <Tone tone="emerald" testid="chat-agreement-badge"><ShieldCheck className="h-3 w-3" />Agreement in place</Tone>
            : <Tone tone="amber" testid="chat-pre-agreement-badge"><ShieldAlert className="h-3 w-3" />Pre-agreement · contact details hidden</Tone>}
          <Button size="sm" variant="ghost" onClick={summarize} data-testid="chat-summarize-btn"><FileText className="h-4 w-4" />Summarize</Button>
        </div>
      </div>
      <div className="flex-1 overflow-y-auto p-5 space-y-4">
        {msgs.length === 0 && <p className="text-center text-sm text-slate-500 py-10">Say hello 👋 — keep all deal terms on RayCollab.</p>}
        {msgs.map((m) => <Message key={m.id} m={m} mine={m.sender_id === user.id} people={conv.people} />)}
        <div ref={end} />
      </div>
      <div className="p-4 border-t border-white/5 space-y-2">
        <Textarea rows={2} value={text} onChange={(e) => setText(e.target.value)} placeholder="Write a message… (or type a goal and let AI draft it)" data-testid="chat-input"
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }} />
        <div className="flex justify-between gap-2">
          <AIButton loading={draftBusy} onClick={draft} size="sm" data-testid="chat-ai-draft-btn">Draft reply</AIButton>
          <Button onClick={send} disabled={busy || !text.trim()} className="rounded-full btn-glow" data-testid="chat-send-btn"><Send className="h-4 w-4" />Send</Button>
        </div>
      </div>
      <Dialog open={!!summary} onOpenChange={(o) => !o && setSummary(null)}>
        <DialogContent data-testid="chat-summary-dialog"><DialogHeader><DialogTitle className="flex items-center gap-2"><Sparkles className="h-4 w-4 text-cyan-400" />Conversation summary</DialogTitle></DialogHeader>
          {summary === "…" ? <Loader label="Summarizing" /> : <Prose text={summary} />}</DialogContent>
      </Dialog>
    </div>
  );
}

export default function Chat() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [convs, setConvs] = useState(null);
  useEffect(() => {
    const load = () => api.get("/conversations").then((r) => setConvs(r.data)).catch(() => null);
    load();
    const t = setInterval(load, 15000);
    return () => clearInterval(t);
  }, [id]);
  useEffect(() => { if (!id && convs?.length && window.innerWidth >= 1024) navigate(`/app/chat/${convs[0].id}`, { replace: true }); }, [id, convs, navigate]);
  return (
    <div data-testid="chat-page">
      <PageHeader title="Chat" subtitle="Secure messaging. Before an agreement, contact details and external payment links are automatically hidden." />
      <div className="grid lg:grid-cols-12 gap-6">
        <div className={`lg:col-span-4 xl:col-span-3 ${id ? "hidden lg:block" : ""}`}>{!convs ? <Loader /> : <ConvList convs={convs} active={id} />}</div>
        <div className={`lg:col-span-8 xl:col-span-9 ${id ? "" : "hidden lg:block"}`}>{id ? <Thread id={id} /> : <EmptyState icon={MessagesSquare} title="Select a conversation" />}</div>
      </div>
    </div>
  );
}
