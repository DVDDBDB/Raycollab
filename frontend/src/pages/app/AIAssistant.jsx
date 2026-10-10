import { useCallback, useEffect, useRef, useState } from "react";
import { Bot, Loader2, MessageSquarePlus, SendHorizontal, Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { api, errMsg, streamSSE, timeAgo } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { AINote, PageHeader, Prose, UserAvatar } from "@/components/common";

const SUGGESTIONS = {
  creator: ["Write a pitch for a café brand in my city", "How should I price 1 Reel + 3 Stories?", "Ideas for a fitness collaboration proposal"],
  brand: ["Draft a campaign brief for a product launch", "What deliverables suit a local café campaign?", "Tips for negotiating with micro-creators"],
  agency: ["How do I structure a multi-creator campaign?", "Draft a client report outline", "Best practices for creator rosters"],
};

function History({ convs, active, onOpen, onNew, onDelete }) {
  return (
    <div className="surface p-3 flex flex-col gap-2 lg:h-full min-h-0" data-testid="ai-history">
      <Button className="rounded-full btn-glow w-full" onClick={onNew} data-testid="ai-new-chat-btn"><MessageSquarePlus className="h-4 w-4" />New chat</Button>
      <div className="overflow-y-auto max-h-40 lg:max-h-none lg:flex-1 space-y-1">
        {convs.length === 0 && <p className="text-xs text-slate-500 p-2">No conversations yet.</p>}
        {convs.map((c) => (
          <div key={c.id} className={`group flex items-center gap-1 rounded-lg px-2 py-2 text-sm cursor-pointer transition-colors ${c.id === active ? "bg-blue-600/20 text-white" : "hover:bg-white/5 text-slate-300"}`}
            onClick={() => onOpen(c.id)} data-testid={`ai-conv-${c.id}`}>
            <div className="flex-1 min-w-0"><p className="truncate">{c.title}</p><p className="text-[10px] text-slate-500">{timeAgo(c.updated_at || c.created_at)}</p></div>
            <button type="button" onClick={(e) => { e.stopPropagation(); onDelete(c.id); }} className="text-slate-500 hover:text-red-400 p-1" data-testid={`ai-conv-delete-${c.id}`}><Trash2 className="h-3.5 w-3.5" /></button>
          </div>
        ))}
      </div>
    </div>
  );
}

function Bubble({ m, user }) {
  if (m.role === "user") return (
    <div className="flex justify-end gap-3"><div className="max-w-[85%] rounded-2xl rounded-tr-sm bg-blue-600 px-4 py-2.5 text-sm whitespace-pre-line">{m.content}</div><UserAvatar user={user} size="sm" /></div>
  );
  return (
    <div className="flex gap-3">
      <span className="h-8 w-8 shrink-0 rounded-full bg-cyan-500/15 grid place-items-center"><Bot className="h-4 w-4 text-cyan-300" /></span>
      <div className="max-w-[85%] rounded-2xl rounded-tl-sm bg-white/[0.04] border border-white/5 px-4 py-3">
        {m.content ? <Prose text={m.content} testid="ai-assistant-message" /> : <Loader2 className="h-4 w-4 animate-spin text-cyan-300" />}
      </div>
    </div>
  );
}

export default function AIAssistant() {
  const { user } = useAuth();
  const [convs, setConvs] = useState([]);
  const [cid, setCid] = useState(null);
  const [msgs, setMsgs] = useState([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const endRef = useRef(null);
  const loadConvs = useCallback(() => api.get("/ai/assistant/conversations").then((r) => setConvs(r.data)).catch(() => null), []);
  useEffect(() => { loadConvs(); }, [loadConvs]);
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }); }, [msgs]);

  const open = async (id) => {
    try { const { data } = await api.get(`/ai/assistant/conversations/${id}`); setCid(id); setMsgs(data.messages); } catch (e) { toast.error(errMsg(e)); }
  };
  const fresh = () => { setCid(null); setMsgs([]); };
  const remove = async (id) => { await api.delete(`/ai/assistant/conversations/${id}`); if (id === cid) fresh(); loadConvs(); };
  const append = (delta) => setMsgs((m) => { const c = [...m]; const last = c[c.length - 1]; c[c.length - 1] = { ...last, content: last.content + delta }; return c; });

  const send = async (text) => {
    const message = (text ?? input).trim();
    if (!message || busy) return;
    setInput("");
    setBusy(true);
    setMsgs((m) => [...m, { role: "user", content: message }, { role: "assistant", content: "" }]);
    try {
      await streamSSE("/ai/assistant/stream", { message, conversation_id: cid }, (ev) => {
        if (ev.delta) append(ev.delta);
        if (ev.error) toast.error(ev.error);
        if (ev.done) setCid(ev.conversation_id);
      });
      loadConvs();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setMsgs((m) => (m.length && m[m.length - 1].role === "assistant" && !m[m.length - 1].content ? m.slice(0, -1) : m));
      setBusy(false);
    }
  };

  return (
    <div data-testid="ai-assistant-page">
      <PageHeader eyebrow="AI copilot" title="AI Assistant" subtitle="Campaign ideas, pitch drafts, pricing questions and marketplace tips — with your RayCollab context." />
      <div className="grid lg:grid-cols-[260px_1fr] gap-4 lg:h-[calc(100vh-260px)] lg:min-h-[480px]">
        <History convs={convs} active={cid} onOpen={open} onNew={fresh} onDelete={remove} />
        <div className="surface flex flex-col min-h-[420px] lg:min-h-0">
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4" data-testid="ai-messages">
            {msgs.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center gap-4 py-10">
                <span className="h-12 w-12 rounded-2xl bg-cyan-500/15 grid place-items-center"><Sparkles className="h-5 w-5 text-cyan-300" /></span>
                <p className="font-display text-lg font-semibold">How can I help today?</p>
                <div className="flex flex-wrap justify-center gap-2 max-w-xl">
                  {(SUGGESTIONS[user.role] || SUGGESTIONS.brand).map((s, i) => (
                    <button key={s} type="button" onClick={() => send(s)} className="rounded-full border border-white/10 px-3 py-1.5 text-xs text-slate-300 hover:border-cyan-500/50 hover:text-white transition-colors" data-testid={`ai-suggestion-${i}`}>{s}</button>
                  ))}
                </div>
              </div>
            ) : msgs.map((m, i) => <Bubble key={i} m={m} user={user} />)}
            <div ref={endRef} />
          </div>
          <div className="border-t border-white/5 p-3 sm:p-4 space-y-2">
            <div className="flex gap-2 items-end">
              <Textarea rows={2} value={input} onChange={(e) => setInput(e.target.value)} placeholder="Ask anything about your campaigns…" className="resize-none" data-testid="ai-input"
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }} />
              <Button size="icon" className="rounded-full btn-glow h-11 w-11 shrink-0" onClick={() => send()} disabled={busy || !input.trim()} data-testid="ai-send-btn">
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <SendHorizontal className="h-4 w-4" />}
              </Button>
            </div>
            <AINote />
          </div>
        </div>
      </div>
    </div>
  );
}
