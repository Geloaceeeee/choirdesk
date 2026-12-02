import { useEffect, useState } from "react";
import { Plus, Pencil, Trash2, ExternalLink, Music } from "lucide-react";
import api from "../services/api";
import { useAuth } from "../context/AuthContext";
import DataTable from "../components/DataTable";
import FormModal, { Field, inputClass } from "../components/FormModal";
import PageHeader, { headerBtn } from "../components/PageHeader";

const emptyForm = { title: "", composer: "", voicing: "", language: "", category: "", file_url: "" };

export default function RepertoirePage() {
  const { user } = useAuth();
  const canEdit = ["admin", "officer", "librarian"].includes(user.role);

  const [pieces, setPieces] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [language, setLanguage] = useState("");
  const [filters, setFilters] = useState({ categories: [], languages: [] });

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  function loadFilters() {
    api.get("/repertoire/filters").then((res) => setFilters(res.data)).catch(console.error);
  }

  function load() {
    setLoading(true);
    api.get("/repertoire", {
      params: { search: search || undefined, category: category || undefined, language: language || undefined },
    })
      .then((res) => setPieces(res.data))
      .catch(console.error)
      .finally(() => setLoading(false));
  }

  useEffect(loadFilters, []);
  useEffect(load, [search, category, language]);

  const setField = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  function openAdd() {
    setEditingId(null);
    setForm(emptyForm);
    setError("");
    setModalOpen(true);
  }

  function openEdit(p) {
    setEditingId(p.id);
    setForm({
      title: p.title, composer: p.composer || "", voicing: p.voicing || "",
      language: p.language || "", category: p.category || "", file_url: p.file_url || "",
    });
    setError("");
    setModalOpen(true);
  }

  async function handleSave() {
    setError("");
    setSubmitting(true);
    try {
      if (editingId) await api.put(`/repertoire/${editingId}`, form);
      else await api.post("/repertoire", form);
      setModalOpen(false);
      load();
      loadFilters();
    } catch (err) {
      setError(err.response?.data?.message || "Unable to save");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(p) {
    if (!window.confirm(`Delete "${p.title}"? It will also be removed from any rehearsal it is assigned to.`)) return;
    try {
      await api.delete(`/repertoire/${p.id}`);
      load();
      loadFilters();
    } catch (err) {
      alert(err.response?.data?.message || "Unable to delete");
    }
  }

  const columns = [
    { key: "title", label: "Title", render: (p) => <span className="font-medium">{p.title}</span> },
    { key: "composer", label: "Composer" },
    { key: "voicing", label: "Voicing" },
    { key: "language", label: "Language" },
    { key: "category", label: "Category" },
    {
      key: "file_url",
      label: "Sheet music",
      render: (p) =>
        p.file_url ? (
          <a href={p.file_url} target="_blank" rel="noopener noreferrer"
             className="inline-flex items-center gap-1 text-slate underline">
            Open <ExternalLink size={14} />
          </a>
        ) : "—",
    },
  ];

  if (canEdit) {
    columns.push({
      key: "actions",
      label: "Actions",
      render: (p) => (
        <div className="flex gap-2">
          <button onClick={() => openEdit(p)} aria-label="Edit" className="rounded border border-sand p-1.5 hover:bg-cream">
            <Pencil size={16} />
          </button>
          <button onClick={() => handleDelete(p)} aria-label="Delete" className="rounded border border-sand p-1.5 text-red-700 hover:bg-cream">
            <Trash2 size={16} />
          </button>
        </div>
      ),
    });
  }

  return (
    <div>
      <PageHeader icon={Music} title="Repertoire" subtitle="Browse the choir's music pieces and sheet music links.">
        {canEdit && (
          <button onClick={openAdd} className={headerBtn}><Plus size={18} /> Add Piece</button>
        )}
      </PageHeader>

      <div className="mt-5 flex flex-wrap gap-3">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search title or composer..."
          className="rounded-xl border border-sand bg-white shadow-sm px-4 py-2"
        />
        <select value={category} onChange={(e) => setCategory(e.target.value)} className="rounded-xl border border-sand bg-white shadow-sm p-2">
          <option value="">All categories</option>
          {filters.categories.map((c) => <option key={c}>{c}</option>)}
        </select>
        <select value={language} onChange={(e) => setLanguage(e.target.value)} className="rounded-xl border border-sand bg-white shadow-sm p-2">
          <option value="">All languages</option>
          {filters.languages.map((l) => <option key={l}>{l}</option>)}
        </select>
      </div>

      <section className="mt-5 rounded-2xl border border-sand bg-white shadow-sm">
        <DataTable columns={columns} rows={pieces} loading={loading} emptyText="No pieces found." />
      </section>

      <FormModal
        open={modalOpen}
        title={editingId ? "Edit Piece" : "Add Piece"}
        onClose={() => setModalOpen(false)}
        onSubmit={handleSave}
        submitting={submitting}
        error={error}
      >
        <Field label="Title">
          <input className={inputClass} value={form.title} onChange={setField("title")} />
        </Field>
        <Field label="Composer / Arranger">
          <input className={inputClass} value={form.composer} onChange={setField("composer")} />
        </Field>
        <Field label="Voicing (e.g. SATB, SSA)">
          <input className={inputClass} value={form.voicing} onChange={setField("voicing")} />
        </Field>
        <Field label="Language">
          <input className={inputClass} value={form.language} onChange={setField("language")} />
        </Field>
        <Field label="Category (e.g. Mass, Christmas, Marian)">
          <input className={inputClass} value={form.category} onChange={setField("category")} />
        </Field>
        <Field label="Sheet music or audio link">
          <input className={inputClass} placeholder="https://..." value={form.file_url} onChange={setField("file_url")} />
        </Field>
      </FormModal>
    </div>
  );
}