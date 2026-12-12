import { useCallback, useEffect, useState, type FormEvent } from "react";
import { api } from "@shopmate/api-client";

type StaffRole = "ADMIN" | "CATALOG_MANAGER" | "ORDER_MANAGER" | "INVENTORY_MANAGER" | "SUPPORT_AGENT";
type StaffMember = { id: string; name: string; email: string; role: StaffRole; createdAt: string };
const roles: StaffRole[] = ["ADMIN", "CATALOG_MANAGER", "ORDER_MANAGER", "INVENTORY_MANAGER", "SUPPORT_AGENT"];
const labels: Record<StaffRole, string> = {
  ADMIN: "Administrator",
  CATALOG_MANAGER: "Catalog manager",
  ORDER_MANAGER: "Order manager",
  INVENTORY_MANAGER: "Inventory manager",
  SUPPORT_AGENT: "Support agent",
};

export default function StaffManagement() {
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [form, setForm] = useState({ name: "", email: "", password: "", role: "CATALOG_MANAGER" as StaffRole });

  const loadStaff = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result = await api.get<{ success: boolean; staff: StaffMember[] }>("/admin/staff");
      setStaff(result.staff ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load staff accounts.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void loadStaff(); }, [loadStaff]);

  async function createStaff(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true); setError(""); setNotice("");
    try {
      await api.post("/admin/staff", form);
      setForm({ name: "", email: "", password: "", role: "CATALOG_MANAGER" });
      setNotice("Staff account created successfully.");
      await loadStaff();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not create staff account.");
    } finally { setSaving(false); }
  }

  async function changeRole(member: StaffMember, role: StaffRole) {
    setError(""); setNotice("");
    try {
      await api.patch(`/admin/staff/${member.id}/role`, { role });
      setNotice(`Updated ${member.name}'s role.`);
      await loadStaff();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update staff role.");
    }
  }

  return <section className="panel staff-management">
    <div className="panel-header">
      <div><h3>Staff & permissions</h3><p>Create staff accounts and assign least-privilege roles.</p></div>
      <button className="refresh-button" onClick={() => void loadStaff()} disabled={loading}>↻ Refresh</button>
    </div>
    {error && <div className="error-banner" role="alert">{error}</div>}
    {notice && <div className="success-banner" role="status">{notice}</div>}
    <form className="product-form" onSubmit={createStaff}>
      <h3>Create staff account</h3>
      <input aria-label="Full name" placeholder="Full name" required minLength={2} maxLength={100} value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} />
      <input aria-label="Email" type="email" placeholder="Work email" required value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} />
      <input aria-label="Temporary password" type="password" placeholder="Temporary password (12+ characters)" required minLength={12} maxLength={100} autoComplete="new-password" value={form.password} onChange={e => setForm({ ...form, password: e.target.value })} />
      <select aria-label="Staff role" className="search-input" value={form.role} onChange={e => setForm({ ...form, role: e.target.value as StaffRole })}>
        {roles.map(role => <option key={role} value={role}>{labels[role]}</option>)}
      </select>
      <div className="product-form-actions"><button type="submit" disabled={saving}>{saving ? "Creating..." : "Create staff account"}</button></div>
      <p className="staff-hint">Passwords must be at least 12 characters. Share temporary credentials securely and never by public message.</p>
    </form>
    <div className="table-wrapper">
      <table className="orders-table">
        <thead><tr><th>NAME</th><th>EMAIL</th><th>ROLE</th><th>CREATED</th><th>CHANGE ROLE</th></tr></thead>
        <tbody>
          {loading ? <tr><td colSpan={5}>Loading staff accounts…</td></tr> :
            staff.length === 0 ? <tr><td colSpan={5}>No staff accounts found.</td></tr> :
            staff.map(member => <tr key={member.id}>
              <td><strong>{member.name}</strong></td><td>{member.email}</td>
              <td>{labels[member.role]}</td><td>{new Date(member.createdAt).toLocaleDateString()}</td>
              <td><select className="status-select" aria-label={`Change role for ${member.name}`} value={member.role} onChange={e => void changeRole(member, e.target.value as StaffRole)}>
                {roles.map(role => <option key={role} value={role}>{labels[role]}</option>)}
              </select></td>
            </tr>)}
        </tbody>
      </table>
    </div>
  </section>;
}
