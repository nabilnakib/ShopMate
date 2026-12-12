import { useEffect, useState, type FormEvent } from "react";
import { api } from "@shopmate/api-client";

type Row = { id: string; title?: string; slug?: string; body?: string; question?: string; answer?: string; published?: boolean; active?: boolean; imageUrl?: string | null; linkUrl?: string | null };
type Kind = "pages" | "faqs" | "banners";

export default function ContentManager() {
  const [kind, setKind] = useState<Kind>("pages");
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [slug, setSlug] = useState("");
  const [editing, setEditing] = useState<string | null>(null);

  async function load() {
    setLoading(true); setMessage("");
    try {
      const result = await api.get<{ data: Row[] }>(`/content/admin/${kind}`);
      setRows(result.data);
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not load content."); }
    finally { setLoading(false); }
  }
  useEffect(() => { void load(); }, [kind]);

  function reset() { setTitle(""); setBody(""); setSlug(""); setEditing(null); }
  async function save(event: FormEvent) {
    event.preventDefault();
    const payload = kind === "pages"
      ? { title, slug: slug || title.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""), body, published: false }
      : kind === "faqs"
        ? { question: title, answer: body, published: false, sortOrder: 0 }
        : { title, imageUrl: body || null, active: false, position: "HOME" };
    try {
      if (editing) await api.patch(`/content/admin/${kind}/${editing}`, payload);
      else await api.post(`/content/admin/${kind}`, payload);
      reset(); setMessage("Saved successfully."); await load();
    } catch (error) { setMessage(error instanceof Error ? error.message : "Save failed."); }
  }
  async function remove(id: string) {
    if (!window.confirm("Delete this content item?")) return;
    try { await api.delete(`/content/admin/${kind}/${id}`); setMessage("Deleted."); await load(); }
    catch (error) { setMessage(error instanceof Error ? error.message : "Delete failed."); }
  }
  function edit(row: Row) {
    setEditing(row.id);
    setTitle(kind === "faqs" ? row.question ?? "" : row.title ?? "");
    setBody(kind === "faqs" ? row.answer ?? "" : kind === "pages" ? row.body ?? "" : row.imageUrl ?? "");
    setSlug(row.slug ?? "");
  }

  return <section className="panel" style={{ padding: 24 }}>
    <div className="panel-header"><div><h3>Storefront Content</h3><p>Manage published pages, FAQ entries and homepage banners.</p></div></div>
    <div style={{ display: "flex", gap: 8, margin: "16px 0" }}>
      {(["pages", "faqs", "banners"] as Kind[]).map((item) => <button key={item} className="refresh-button" onClick={() => { reset(); setKind(item); }}>{item.toUpperCase()}</button>)}
    </div>
    <form onSubmit={save} style={{ display: "grid", gap: 10, maxWidth: 680, marginBottom: 24 }}>
      <h4>{editing ? "Edit" : "Add"} {kind.slice(0, -1)}</h4>
      <input className="search-input" required value={title} onChange={e => setTitle(e.target.value)} placeholder={kind === "faqs" ? "Question" : "Title"} />
      {kind === "pages" && <input className="search-input" value={slug} onChange={e => setSlug(e.target.value)} placeholder="URL slug (e.g. shipping)" />}
      <textarea className="search-input" required value={body} onChange={e => setBody(e.target.value)} rows={5} placeholder={kind === "banners" ? "Image URL (optional)" : kind === "faqs" ? "Answer" : "Page content"} />
      <div style={{ display: "flex", gap: 8 }}>
        <button className="refresh-button" type="submit">{editing ? "Update" : "Create"}</button>
        {editing && <button className="refresh-button" type="button" onClick={reset}>Cancel</button>}
      </div>
    </form>
    {message && <p role="status">{message}</p>}
    {loading ? <p>Loading…</p> : <div className="table-wrapper"><table className="orders-table"><thead><tr><th>CONTENT</th><th>STATUS</th><th>ACTIONS</th></tr></thead><tbody>
      {rows.map(row => <tr key={row.id}><td><strong>{kind === "faqs" ? row.question : row.title}</strong><small>{row.slug ?? (kind === "banners" ? row.imageUrl : "")}</small></td><td>{(row.published ?? row.active) ? "Published / Active" : "Draft / Inactive"}</td><td><button className="refresh-button" onClick={() => edit(row)}>Edit</button> <button className="refresh-button" onClick={() => void remove(row.id)}>Delete</button></td></tr>)}
      {rows.length === 0 && <tr><td colSpan={3}>No content created yet.</td></tr>}
    </tbody></table></div>}
  </section>;
}
