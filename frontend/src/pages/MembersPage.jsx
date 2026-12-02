import { useEffect, useState } from "react";
import { Plus, Pencil, UserX, Users } from "lucide-react";
import api from "../services/api";
import { useAuth } from "../context/AuthContext";
import DataTable from "../components/DataTable";
import StatusBadge from "../components/StatusBadge";
import FormModal, { Field, inputClass } from "../components/FormModal";
import PageHeader, { headerBtn } from "../components/PageHeader";
import { roleLabel } from "../utils/roles";

const emptyForm = {
  full_name: "", email: "", password: "", role: "member",
  voice_section: "", contact_number: "", status: "active",
};

export default function MembersPage() {
  const { user } = useAuth();
  const isAdmin = user.role === "admin";

  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [voice, setVoice] = useState("");
  const [status, setStatus] = useState("");

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  function load() {
    setLoading(true);
    api.get("/members", {
      params: {
        search: search || undefined,
        voice_section: voice || undefined,
        status: status || undefined,
      },
    })
      .then((res) => setMembers(res.data))
      .catch(console.error)
      .finally(() => setLoading(false));
  }

  useEffect(load, [search, voice, status]);

  const canManage = (m) => isAdmin || m.role === "member";
  const setField = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  function openAdd() {
    setEditingId(null);
    setForm(emptyForm);
    setError("");
    setModalOpen(true);
  }

  function openEdit(m) {
    setEditingId(m.id);
    setForm({
      full_name: m.full_name, email: m.email, password: "", role: m.role,
      voice_section: m.voice_section || "", contact_number: m.contact_number || "",
      status: m.status,
    });
    setError("");
    setModalOpen(true);
  }

  async function handleSave() {
    setError("");
    setSubmitting(true);
    try {
      const payload = { ...form };
      if (editingId && !payload.password) delete payload.password;
      if (editingId) await api.put(`/members/${editingId}`, payload);
      else await api.post("/members", payload);
      setModalOpen(false);
      load();
    } catch (err) {
      setError(err.response?.data?.message || "Unable to save");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeactivate(m) {
    if (!window.confirm(`Deactivate ${m.full_name}? They will no longer be able to log in.`)) return;
    try {
      await api.delete(`/members/${m.id}`);
      load();
    } catch (err) {
      alert(err.response?.data?.message || "Unable to deactivate");
    }
  }

  const columns = [
    { key: "full_name", label: "Name" },
    { key: "email", label: "Email" },
    { key: "voice_section", label: "Voice" },
    { key: "role", label: "Role", render: (m) => roleLabel(m.role) },
    { key: "contact_number", label: "Contact" },
    { key: "status", label: "Status", render: (m) => <StatusBadge value={m.status} /> },
    {
      key: "actions",
      label: "Actions",
      render: (m) =>
        canManage(m) ? (
          <div className="flex gap-2">
            <button onClick={() => openEdit(m)} aria-label="Edit" className="rounded border border-sand p-1.5 hover:bg-cream">
              <Pencil size={16} />
            </button>
            {m.status === "active" && m.id !== user.id && (
              <button onClick={() => handleDeactivate(m)} aria-label="Deactivate" className="rounded border border-sand p-1.5 text-red-700 hover:bg-cream">
                <UserX size={16} />
              </button>
            )}
          </div>
        ) : null,
    },
  ];

  return (
    <div>
      <PageHeader icon={Users} title="Members" subtitle="Manage member accounts, roles, and voice sections.">
        <button onClick={openAdd} className={headerBtn}><Plus size={18} /> Add Member</button>
      </PageHeader>

      <div className="mt-5 flex flex-wrap gap-3">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search name or email..."
          className="rounded-xl border border-sand bg-white shadow-sm px-4 py-2"
        />
        <select value={voice} onChange={(e) => setVoice(e.target.value)} className="rounded-xl border border-sand bg-white shadow-sm p-2">
          <option value="">All voices</option>
          {["Soprano", "Alto", "Tenor", "Bass"].map((v) => <option key={v}>{v}</option>)}
        </select>
        <select value={status} onChange={(e) => setStatus(e.target.value)} className="rounded-xl border border-sand bg-white shadow-sm p-2">
          <option value="">All statuses</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
        </select>
      </div>

      <section className="mt-5 rounded-2xl border border-sand bg-white shadow-sm">
        <DataTable columns={columns} rows={members} loading={loading} emptyText="No members found." />
      </section>

      <FormModal
        open={modalOpen}
        title={editingId ? "Edit Member" : "Add Member"}
        onClose={() => setModalOpen(false)}
        onSubmit={handleSave}
        submitting={submitting}
        error={error}
      >
        <Field label="Full name">
          <input className={inputClass} value={form.full_name} onChange={setField("full_name")} />
        </Field>
        <Field label="Email">
          <input type="email" className={inputClass} value={form.email} onChange={setField("email")} />
        </Field>
        <Field label={editingId ? "New password (leave blank to keep current)" : "Password"}>
          <input type="password" className={inputClass} value={form.password} onChange={setField("password")} />
        </Field>
        <Field label="Voice section">
          <select className={inputClass} value={form.voice_section} onChange={setField("voice_section")}>
            <option value="">Not assigned</option>
            {["Soprano", "Alto", "Tenor", "Bass"].map((v) => <option key={v}>{v}</option>)}
          </select>
        </Field>
        <Field label="Contact number">
          <input className={inputClass} value={form.contact_number} onChange={setField("contact_number")} />
        </Field>
        {isAdmin && (
          <Field label="Role">
            <select className={inputClass} value={form.role} onChange={setField("role")}>
              {["member", "librarian", "custodian", "secretary", "officer", "admin"].map((r) => (
                <option key={r} value={r}>{roleLabel(r)}</option>
              ))}
            </select>
          </Field>
        )}
        {editingId && (
          <Field label="Status">
            <select className={inputClass} value={form.status} onChange={setField("status")}>
              <option value="active">active</option>
              <option value="inactive">inactive</option>
            </select>
          </Field>
        )}
      </FormModal>
    </div>
  );
}