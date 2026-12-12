import { useCallback, useEffect, useState } from "react";
import { api } from "@shopmate/api-client";

type Row = Record<string, any>;
type Props = { page: "returns" | "shipping" | "support" | "reviews" | "reports" };

export default function Operations({ page }: Props) {
  const [rows, setRows] = useState<Row[]>([]);
  const [orders, setOrders] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [orderId, setOrderId] = useState("");
  const [carrier, setCarrier] = useState("DHL");
  const [reply, setReply] = useState<Record<string, string>>({});
  const [report, setReport] = useState<Row | null>(null);

  const load = useCallback(async () => {
    setLoading(true); setError(""); setMessage("");
    try {
      if (page === "returns") {
        const r = await api.get<{ returns: Row[] }>("/admin/returns");
        setRows(r.returns ?? []);
      } else if (page === "support") {
        const r = await api.get<{ tickets: Row[] }>("/tickets/mine");
        setRows(r.tickets ?? []);
      } else if (page === "reviews") {
        const r = await api.get<{ reviews: Row[] }>("/admin/reviews");
        setRows(r.reviews ?? []);
      } else if (page === "reports") {
        const r = await api.get<{ report: Row }>("/admin/reports/summary");
        setReport(r.report);
      } else {
        const r = await api.get<{ orders: Row[] }>("/orders");
        setOrders(r.orders ?? []);
      }
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to load this module."); }
    finally { setLoading(false); }
  }, [page]);

  useEffect(() => { void load(); }, [load]);

  const act = async (id: string, _action: string, body: Row) => {
    setBusy(id); setError(""); setMessage("");
    try {
      const path = page === "returns" ? `/admin/returns/${id}` :
        page === "support" ? `/admin/tickets/${id}/reply` :
        `/admin/reviews/${id}`;
      await api.patch(path, body);
      setMessage("Update saved.");
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Update failed."); }
    finally { setBusy(""); }
  };

  const createShipment = async () => {
    setBusy("new-shipment"); setError(""); setMessage("");
    try {
      await api.post("/admin/shipments", { orderId, carrier });
      setMessage("Shipment created. Tracking number is now available in order tracking.");
      setOrderId(""); await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to create shipment."); }
    finally { setBusy(""); }
  };

  const updateShipment = async (shipmentId: string, status: string) => {
    setBusy(shipmentId); setError(""); setMessage("");
    try {
      await api.patch(`/admin/shipments/${shipmentId}/status`, {
        status, description: `Shipment status updated to ${status.replaceAll("_", " ").toLowerCase()}.`,
      });
      setMessage("Shipment tracking updated."); await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to update shipment."); }
    finally { setBusy(""); }
  };

  return <section className="panel orders-panel">
    <div className="panel-header">
      <div><h3>{page === "returns" ? "Return requests" : page === "shipping" ? "Shipping & tracking" : page === "support" ? "Support tickets" : page === "reports" ? "Store reports" : "Review moderation"}</h3>
        <p>Manage this workflow using the ShopMate API.</p></div>
      <button className="refresh-button" onClick={() => void load()}>↻ Refresh</button>
    </div>
    {error && <p role="alert" className="error-message">{error}</p>}
    {message && <p role="status" className="success-message">{message}</p>}
    {page === "shipping" && <div className="quick-actions" style={{marginBottom: 20}}>
      <select value={orderId} onChange={e => setOrderId(e.target.value)} aria-label="Select order">
        <option value="">Select an order…</option>
        {orders.map(o => <option key={o.id} value={o.id}>{o.orderNumber ?? o.id.slice(0,8)} — {o.customerName ?? o.user?.name ?? "Customer"}</option>)}
      </select>
      <select value={carrier} onChange={e => setCarrier(e.target.value)} aria-label="Carrier">
        {["DHL","UPS","FedEx","USPS","Pathao","Sundarban"].map(c => <option key={c}>{c}</option>)}
      </select>
      <button disabled={!orderId || !!busy} onClick={() => void createShipment()}>{busy === "new-shipment" ? "Creating…" : "Create shipment"}</button>
    </div>}
    {loading ? <div className="empty-state">Loading…</div> :
      page === "reports" ? <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
        {Object.entries(report ?? {}).map(([key,value])=><div key={key} className="stat-card"><span className="text-sm text-gray-500">{key.replace(/[A-Z]/g," $&")}</span><h2 className="mt-2 text-2xl font-bold">{key==="grossOrderValue" ? `$${Number(value).toFixed(2)}` : value}</h2></div>)}
      </div> :
      page === "shipping" ? <div className="table-wrapper"><table className="orders-table"><thead><tr><th>ORDER</th><th>CUSTOMER</th><th>SHIPMENT</th><th>TRACKING</th><th>STATUS</th></tr></thead><tbody>
        {orders.flatMap(o => (o.shipments ?? []).map((s: Row) => <tr key={s.id}><td>{o.orderNumber ?? o.id.slice(0,8)}</td><td>{o.customerName ?? o.user?.name ?? "Customer"}</td><td>{s.carrier}</td><td>{s.trackingNumber}</td><td><select value={s.status} disabled={!!busy} onChange={e => void updateShipment(s.id,e.target.value)}>{["LABEL_CREATED","PICKED_UP","IN_TRANSIT","OUT_FOR_DELIVERY","DELIVERED","EXCEPTION","RETURNED_TO_SENDER"].map(x=><option key={x}>{x}</option>)}</select></td></tr>))}
      </tbody></table>{orders.every(o => !(o.shipments?.length)) && <p className="empty-state">No shipments yet. Select an order above to create one.</p>}</div> :
      rows.length === 0 ? <div className="empty-state">No {page} items to display.</div> :
      <div className="table-wrapper"><table className="orders-table"><thead><tr><th>DETAILS</th><th>STATUS</th><th>ACTION</th></tr></thead><tbody>
        {rows.map(row => <tr key={row.id}>
          <td><strong>{page === "returns" ? row.order?.orderNumber ?? row.id : page === "support" ? row.subject : row.product?.name ?? "Product review"}</strong>
            <small>{page === "returns" ? `${row.reason} · ${row.details ?? ""}` : page === "support" ? row.message : `${row.rating}/5 · ${row.comment ?? row.title ?? ""}`}</small>
            {page === "support" && <input aria-label="Reply to ticket" placeholder="Write a reply…" value={reply[row.id] ?? ""} onChange={e=>setReply(v=>({...v,[row.id]:e.target.value}))}/>}
          </td><td>{row.status ?? (row.approved ? "APPROVED" : "PENDING")}</td>
          <td>{page === "returns" ? <div className="quick-actions">
            {row.status === "REQUESTED" && <><button disabled={!!busy} onClick={()=>void act(row.id,"approve",{action:"approve"})}>Approve</button><button disabled={!!busy} onClick={()=>void act(row.id,"reject",{action:"reject"})}>Reject</button></>}
            {row.status === "APPROVED" && <button disabled={!!busy} onClick={()=>void act(row.id,"receive",{action:"receive"})}>Mark received</button>}
            {row.status === "RECEIVED" && <><button disabled={!!busy} onClick={()=>void act(row.id,"inspect",{action:"inspect",condition:"RESELLABLE"})}>Inspect: resellable</button><button disabled={!!busy} onClick={()=>void act(row.id,"inspect",{action:"inspect",condition:"DAMAGED"})}>Inspect: damaged</button></>}
            {row.status === "INSPECTED" && row.inspectedCondition === "RESELLABLE" && <button disabled={!!busy} onClick={()=>void act(row.id,"refund",{action:"refund"})}>Record refund</button>}
            {row.status === "INSPECTED" && row.inspectedCondition !== "RESELLABLE" && <button disabled={!!busy} onClick={()=>void act(row.id,"close",{action:"close"})}>Close return</button>}
            {(row.status === "REFUNDED" || row.status === "REJECTED") && <button disabled={!!busy} onClick={()=>void act(row.id,"close",{action:"close"})}>Close return</button>}
          </div> : page === "support" ? <div className="quick-actions"><button disabled={!!busy || !(reply[row.id] ?? "").trim()} onClick={()=>void act(row.id,"reply",{reply:reply[row.id],status:"IN_PROGRESS"})}>Send reply</button><button disabled={!!busy} onClick={()=>void act(row.id,"resolve",{reply:row.adminReply || "Ticket resolved.",status:"RESOLVED"})}>Resolve</button></div> :
          <div className="quick-actions"><button disabled={!!busy} onClick={()=>void act(row.id,"approve",{approved:true})}>Approve</button><button disabled={!!busy} onClick={()=>void act(row.id,"reject",{approved:false})}>Reject</button></div>}</td>
        </tr>)}
      </tbody></table></div>}
  </section>;
}
