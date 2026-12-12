import { useCallback, useEffect, useState, type FormEvent } from "react";
import { api } from "@shopmate/api-client";

type WishlistItem = { id: string; productId: string; product: { id: string; name: string; price: number; image?: string | null; stock: number } };
type Address = { id: string; label: string; fullName: string; phone: string; addressLine1: string; addressLine2?: string | null; city: string; region?: string | null; postalCode: string; country: string; isDefault: boolean };
const blank = { label: "Home", fullName: "", phone: "", addressLine1: "", addressLine2: "", city: "", region: "", postalCode: "", country: "Bangladesh", isDefault: false };

export default function CustomerAccountData({ section }: { section: "wishlist" | "addresses" }) {
  const [items, setItems] = useState<WishlistItem[]>([]);
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [form, setForm] = useState(blank);
  const [editing, setEditing] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const load = useCallback(async () => {
    setBusy(true); setMessage("");
    try {
      if (section === "wishlist") {
        const r = await api.get<{ data: { items: WishlistItem[] } }>("/customer-data/wishlist");
        setItems(r.data?.items ?? []);
      } else {
        const r = await api.get<{ data: Address[] }>("/customer-data/addresses");
        setAddresses(r.data ?? []);
      }
    } catch (e) { setMessage(e instanceof Error ? e.message : "Could not load account data."); }
    finally { setBusy(false); }
  }, [section]);
  useEffect(() => { void load(); }, [load]);

  async function removeWishlist(productId: string) {
    try { await api.delete(`/customer-data/wishlist/${productId}`); await load(); }
    catch (e) { setMessage(e instanceof Error ? e.message : "Could not remove item."); }
  }
  async function saveAddress(event: FormEvent) {
    event.preventDefault(); setBusy(true); setMessage("");
    try {
      if (editing) await api.patch(`/customer-data/addresses/${editing}`, form);
      else await api.post("/customer-data/addresses", form);
      setForm(blank); setEditing(null); await load(); setMessage("Address saved.");
    } catch (e) { setMessage(e instanceof Error ? e.message : "Could not save address."); }
    finally { setBusy(false); }
  }
  async function deleteAddress(id: string) {
    if (!window.confirm("Delete this address?")) return;
    try { await api.delete(`/customer-data/addresses/${id}`); await load(); }
    catch (e) { setMessage(e instanceof Error ? e.message : "Could not delete address."); }
  }
  const field = "w-full rounded-xl border border-gray-200 px-4 py-3 outline-none focus:border-blue-600";
  if (section === "wishlist") return <section>
    <div className="mb-7 flex items-center justify-between"><div><h2 className="text-3xl font-extrabold">My Wishlist</h2><p className="mt-2 text-gray-500">Products you have saved for later.</p></div><button onClick={() => void load()} className="rounded-xl bg-blue-600 px-5 py-3 font-semibold text-white">Refresh</button></div>
    {message && <p className="mb-4 rounded-xl bg-blue-50 p-3 text-sm text-blue-700">{message}</p>}
    {busy ? <p className="rounded-2xl bg-white p-10 text-center">Loading wishlist…</p> : items.length === 0 ? <div className="rounded-2xl bg-white p-12 text-center"><p className="text-5xl">♡</p><h3 className="mt-4 text-xl font-bold">Your wishlist is empty</h3><p className="mt-2 text-gray-500">Save products from the store to find them here.</p></div> :
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{items.map(({ product }) => <article key={product.id} className="rounded-2xl bg-white p-5 shadow-sm">
        {product.image && <img src={product.image} alt={product.name} className="mb-4 h-40 w-full rounded-xl object-contain" />}
        <h3 className="font-bold">{product.name}</h3><p className="mt-2 font-semibold text-blue-600">${Number(product.price).toFixed(2)}</p><p className="mt-1 text-xs text-gray-500">{product.stock > 0 ? "In stock" : "Currently unavailable"}</p>
        <button onClick={() => void removeWishlist(product.id)} className="mt-4 rounded-lg bg-red-50 px-4 py-2 text-sm font-semibold text-red-600">Remove</button>
      </article>)}</div>}
  </section>;
  return <section>
    <div className="mb-7"><h2 className="text-3xl font-extrabold">Address Book</h2><p className="mt-2 text-gray-500">Manage your delivery addresses.</p></div>
    {message && <p className="mb-4 rounded-xl bg-blue-50 p-3 text-sm text-blue-700">{message}</p>}
    <form onSubmit={saveAddress} className="mb-7 grid gap-4 rounded-2xl bg-white p-6 shadow-sm sm:grid-cols-2">
      <h3 className="text-lg font-bold sm:col-span-2">{editing ? "Edit address" : "Add a new address"}</h3>
      <input className={field} placeholder="Label (Home, Office)" value={form.label} onChange={e=>setForm({...form,label:e.target.value})} required />
      <input className={field} placeholder="Full name" value={form.fullName} onChange={e=>setForm({...form,fullName:e.target.value})} required minLength={2}/>
      <input className={field} placeholder="Phone number" value={form.phone} onChange={e=>setForm({...form,phone:e.target.value})} required/>
      <input className={field} placeholder="Address line 1" value={form.addressLine1} onChange={e=>setForm({...form,addressLine1:e.target.value})} required/>
      <input className={field} placeholder="Address line 2 (optional)" value={form.addressLine2} onChange={e=>setForm({...form,addressLine2:e.target.value})}/>
      <input className={field} placeholder="City" value={form.city} onChange={e=>setForm({...form,city:e.target.value})} required/>
      <input className={field} placeholder="Region / district" value={form.region} onChange={e=>setForm({...form,region:e.target.value})}/>
      <input className={field} placeholder="Postal code" value={form.postalCode} onChange={e=>setForm({...form,postalCode:e.target.value})} required/>
      <input className={field} placeholder="Country" value={form.country} onChange={e=>setForm({...form,country:e.target.value})} required/>
      <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" checked={form.isDefault} onChange={e=>setForm({...form,isDefault:e.target.checked})}/> Set as default address</label>
      <div className="flex gap-3 sm:col-span-2"><button disabled={busy} className="rounded-xl bg-blue-600 px-5 py-3 font-semibold text-white disabled:opacity-50">{busy ? "Saving…" : editing ? "Update address" : "Save address"}</button>{editing && <button type="button" onClick={()=>{setEditing(null);setForm(blank)}} className="rounded-xl border px-5 py-3">Cancel</button>}</div>
    </form>
    <div className="grid gap-4 md:grid-cols-2">{addresses.map(a=><article key={a.id} className="rounded-2xl bg-white p-6 shadow-sm">
      <div className="flex items-start justify-between gap-3"><div><h3 className="font-bold">{a.label} {a.isDefault && <span className="ml-2 rounded-full bg-green-50 px-2 py-1 text-xs text-green-700">Default</span>}</h3><p className="mt-2 font-semibold">{a.fullName}</p><p className="text-sm text-gray-600">{a.phone}</p><p className="mt-2 text-sm text-gray-600">{a.addressLine1}{a.addressLine2 ? `, ${a.addressLine2}` : ""}<br/>{a.city}{a.region ? `, ${a.region}` : ""} {a.postalCode}<br/>{a.country}</p></div></div>
      <div className="mt-4 flex gap-2"><button onClick={()=>{setEditing(a.id);setForm({label:a.label,fullName:a.fullName,phone:a.phone,addressLine1:a.addressLine1,addressLine2:a.addressLine2??"",city:a.city,region:a.region??"",postalCode:a.postalCode,country:a.country,isDefault:a.isDefault})}} className="rounded-lg bg-blue-50 px-4 py-2 text-sm font-semibold text-blue-700">Edit</button><button onClick={()=>void deleteAddress(a.id)} className="rounded-lg bg-red-50 px-4 py-2 text-sm font-semibold text-red-600">Delete</button></div>
    </article>)}</div>
  </section>;
}
