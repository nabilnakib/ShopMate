import { useState } from "react";

type Message = { role: "user" | "assistant"; content: string };
export function AssistantPanel({ surface }: { surface: "storefront" | "account" | "admin" }) {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<Message[]>([
    { role: "assistant", content: "Hi! I'm ShopMate Assistant. How can I help?" },
  ]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const send = async () => {
    const content = input.trim();
    if (!content || busy) return;
    const next = [...messages, { role: "user" as const, content }];
    setMessages(next); setInput(""); setBusy(true); setError("");
    try {
      const base = (import.meta as any).env?.VITE_API_URL ?? "http://localhost:8000/api";
      const token = typeof localStorage !== "undefined" ? localStorage.getItem("shopmate-token") : null;
      const response = await fetch(`${String(base).replace(/\/$/, "")}/ai/${surface}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ messages: next.slice(-10) }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message ?? "Assistant unavailable.");
      setMessages([...next, { role: "assistant", content: result.answer }]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Assistant unavailable.");
    } finally { setBusy(false); }
  };

  return <div className="fixed bottom-5 right-5 z-[100]">
    {open && <section className="mb-3 flex h-[430px] w-[min(360px,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border bg-white shadow-2xl">
      <header className="flex items-center justify-between bg-blue-700 px-4 py-3 text-white">
        <div><strong>ShopMate Assistant</strong><p className="text-xs text-blue-100">{surface === "admin" ? "Operations copilot" : surface === "account" ? "Customer support" : "Shopping help"}</p></div>
        <button onClick={()=>setOpen(false)} aria-label="Close assistant">✕</button>
      </header>
      <div className="flex-1 space-y-3 overflow-y-auto p-3" aria-live="polite">
        {messages.map((m,i)=><div key={i} className={`max-w-[90%] whitespace-pre-wrap rounded-xl p-3 text-sm ${m.role==="user"?"ml-auto bg-blue-600 text-white":"bg-gray-100 text-gray-800"}`}>{m.content}</div>)}
        {busy && <p className="text-xs text-gray-500">Thinking…</p>}
        {error && <p className="rounded-lg bg-red-50 p-2 text-xs text-red-700">{error}</p>}
      </div>
      <form className="flex gap-2 border-t p-3" onSubmit={e=>{e.preventDefault();void send();}}>
        <input className="min-w-0 flex-1 rounded-lg border px-3 py-2 text-sm" value={input} onChange={e=>setInput(e.target.value)} placeholder="Ask ShopMate…" maxLength={4000}/>
        <button disabled={busy || !input.trim()} className="rounded-lg bg-blue-700 px-3 py-2 text-sm font-bold text-white disabled:opacity-50">Send</button>
      </form>
    </section>}
    <button onClick={()=>setOpen(v=>!v)} className="rounded-full bg-blue-700 px-5 py-3 font-bold text-white shadow-lg hover:bg-blue-800">{open ? "Close chat" : "💬 Ask ShopMate"}</button>
  </div>;
}
