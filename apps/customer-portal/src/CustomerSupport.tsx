import { useCallback, useEffect, useState } from "react";
import { api } from "@shopmate/api-client";

type Row = Record<string, any>;
export default function CustomerSupport({ page }: { page: "returns" | "support" }) {
  const [orders, setOrders] = useState<Row[]>([]);
  const [rows, setRows] = useState<Row[]>([]);
  const [orderId, setOrderId] = useState("");
  const [reason, setReason] = useState("Damaged item");
  const [details, setDetails] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setError("");
    try {
      if (page === "returns") {
        const [r, o] = await Promise.all([
          api.get<{returns: Row[]}>("/returns/mine"),
          api.get<{orders: Row[]}>("/orders/my-orders"),
        ]);
        setRows(r.returns ?? []); setOrders(o.orders ?? []);
      } else {
        const r = await api.get<{tickets: Row[]}>("/tickets/mine");
        setRows(r.tickets ?? []);
      }
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to load account requests."); }
  }, [page]);

  useEffect(() => { void load(); }, [load]);

  const submit = async () => {
    setBusy(true); setError(""); setSuccess("");
    try {
      if (page === "returns") {
        await api.post("/returns", { orderId, reason, details });
        setSuccess("Return request submitted. You can follow its status below.");
        setOrderId(""); setDetails("");
      } else {
        await api.post("/tickets", { subject, message });
        setSuccess("Support ticket created.");
        setSubject(""); setMessage("");
      }
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to submit request."); }
    finally { setBusy(false); }
  };

  return <section className="space-y-6">
    <div><h2 className="text-3xl font-extrabold">{page === "returns" ? "Returns & refunds" : "Support tickets"}</h2>
      <p className="mt-2 text-gray-500">{page === "returns" ? "Request a return for an eligible delivered order." : "Contact the ShopMate support team and follow replies."}</p></div>
    {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-red-700">{error}</p>}
    {success && <p role="status" className="rounded-xl bg-green-50 p-3 text-green-700">{success}</p>}
    <div className="max-w-2xl space-y-4 rounded-2xl bg-white p-6 shadow-sm">
      <h3 className="text-xl font-bold">{page === "returns" ? "Start a return" : "Create a support ticket"}</h3>
      {page === "returns" ? <>
        <label className="block text-sm font-semibold">Delivered order
          <select className="mt-2 w-full rounded-lg border p-3" value={orderId} onChange={e=>setOrderId(e.target.value)}>
            <option value="">Choose an order</option>
            {orders.filter(o=>o.status==="DELIVERED").map(o=><option key={o.id} value={o.id}>{o.orderNumber ?? o.id.slice(0,8)} · {new Date(o.createdAt).toLocaleDateString()}</option>)}
          </select>
        </label>
        <label className="block text-sm font-semibold">Reason
          <select className="mt-2 w-full rounded-lg border p-3" value={reason} onChange={e=>setReason(e.target.value)}>
            {["Damaged item","Wrong item","Not as described","No longer needed","Other"].map(x=><option key={x}>{x}</option>)}
          </select>
        </label>
        <textarea className="w-full rounded-lg border p-3" rows={3} placeholder="Additional details (optional)" value={details} onChange={e=>setDetails(e.target.value)}/>
      </> : <>
        <input className="w-full rounded-lg border p-3" placeholder="Subject" value={subject} onChange={e=>setSubject(e.target.value)}/>
        <textarea className="w-full rounded-lg border p-3" rows={4} placeholder="Describe how we can help…" value={message} onChange={e=>setMessage(e.target.value)}/>
      </>}
      <button disabled={busy || (page==="returns" ? !orderId : !subject.trim() || !message.trim())} onClick={()=>void submit()} className="rounded-xl bg-blue-600 px-5 py-3 font-bold text-white disabled:opacity-50">{busy ? "Submitting…" : page==="returns" ? "Submit return request" : "Send support ticket"}</button>
    </div>
    <div className="rounded-2xl bg-white p-6 shadow-sm">
      <h3 className="mb-4 text-xl font-bold">{page === "returns" ? "Your return requests" : "Your support tickets"}</h3>
      {rows.length===0 ? <p className="text-gray-500">No requests yet.</p> : <div className="space-y-3">
        {rows.map(row=><article key={row.id} className="rounded-xl border p-4">
          <div className="flex flex-wrap justify-between gap-2"><strong>{page==="returns" ? row.order?.orderNumber ?? "Return request" : row.subject}</strong><span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-blue-700">{row.status}</span></div>
          <p className="mt-2 text-sm text-gray-600">{page==="returns" ? `${row.reason} · ${row.details ?? ""}` : row.message}</p>
          {row.adminReply && <p className="mt-3 rounded-lg bg-green-50 p-3 text-sm text-green-800"><strong>ShopMate reply:</strong> {row.adminReply}</p>}
        </article>)}
      </div>}
    </div>
  </section>;
}
