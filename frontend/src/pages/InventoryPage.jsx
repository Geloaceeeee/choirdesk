import { useEffect, useState } from "react";
import { Plus, Pencil, Trash2, X, Package } from "lucide-react";
import api from "../services/api";
import DataTable from "../components/DataTable";
import StatusBadge from "../components/StatusBadge";
import FormModal, { Field, inputClass } from "../components/FormModal";
import PageHeader, { headerBtn } from "../components/PageHeader";

const TYPES = ["Costume", "Equipment"];
const CONDITIONS = ["Good", "Fair", "Needs Repair", "Retired"];
const SIZE_SUGGESTIONS = ["XS", "S", "M", "L", "XL", "XXL", "Free size"];

const blankSize = () => ({ size: "", quantity_total: "0", quantity_available: "0" });

const emptyForm = {
  name: "", item_type: "Costume", item_condition: "Good", notes: "",
  quantity_total: "1", quantity_available: "1",
  bySize: false, sizes: [],
};

export default function InventoryPage() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [type, setType] = useState("");
  const [condition, setCondition] = useState("");

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  function load() {
    setLoading(true);
    api.get("/inventory", {
      params: { search: search || undefined, item_type: type || undefined, condition: condition || undefined },
    })
      .then((res) => setItems(res.data))
      .catch(console.error)
      .finally(() => setLoading(false));
  }

  useEffect(load, [search, type, condition]);

  const setField = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  function toggleBySize(on) {
    setForm((f) => ({ ...f, bySize: on, sizes: on && f.sizes.length === 0 ? [blankSize()] : f.sizes }));
  }
  const setSize = (index, key, value) =>
    setForm((f) => ({ ...f, sizes: f.sizes.map((s, i) => (i === index ? { ...s, [key]: value } : s)) }));
  const addSize = () => setForm((f) => ({ ...f, sizes: [...f.sizes, blankSize()] }));
  const removeSize = (index) =>
    setForm((f) => {
      const sizes = f.sizes.filter((_, i) => i !== index);
      return { ...f, sizes, bySize: sizes.length > 0 };
    });

  const sumTotal = form.sizes.reduce((n, s) => n + (Number(s.quantity_total) || 0), 0);
  const sumAvailable = form.sizes.reduce((n, s) => n + (Number(s.quantity_available) || 0), 0);

  function openAdd() {
    setEditingId(null);
    setForm(emptyForm);
    setError("");
    setModalOpen(true);
  }

  function openEdit(item) {
    setEditingId(item.id);
    setForm({
      name: item.name, item_type: item.item_type, item_condition: item.item_condition,
      notes: item.notes || "",
      quantity_total: String(item.quantity_total), quantity_available: String(item.quantity_available),
      bySize: item.sizes.length > 0,
      sizes: item.sizes.map((s) => ({
        size: s.size, quantity_total: String(s.quantity_total), quantity_available: String(s.quantity_available),
      })),
    });
    setError("");
    setModalOpen(true);
  }

  async function handleSave() {
    setError("");
    setSubmitting(true);
    try {
      const payload = {
        name: form.name, item_type: form.item_type, item_condition: form.item_condition, notes: form.notes,
        sizes: form.bySize ? form.sizes : [],
        quantity_total: form.quantity_total,
        quantity_available: form.quantity_available,
      };
      if (editingId) await api.put(`/inventory/${editingId}`, payload);
      else await api.post("/inventory", payload);
      setModalOpen(false);
      load();
    } catch (err) {
      setError(err.response?.data?.message || "Unable to save");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(item) {
    if (!window.confirm(`Delete "${item.name}" from the inventory?`)) return;
    try {
      await api.delete(`/inventory/${item.id}`);
      load();
    } catch (err) {
      alert(err.response?.data?.message || "Unable to delete");
    }
  }

  const columns = [
    { key: "name", label: "Item", render: (i) => <span className="font-medium">{i.name}</span> },
    { key: "item_type", label: "Type" },
    {
      key: "sizes",
      label: "Sizes (available / total)",
      render: (i) =>
        i.sizes.length ? (
          <div className="flex flex-wrap gap-1.5">
            {i.sizes.map((s) => (
              <span
                key={s.id}
                className={`rounded-md border border-sand bg-cream px-2 py-0.5 text-xs ${
                  s.quantity_available === 0 ? "text-[#8B3A2B]" : ""
                }`}
              >
                {s.size}: {s.quantity_available}/{s.quantity_total}
              </span>
            ))}
          </div>
        ) : "—",
    },
    {
      key: "quantity_available",
      label: "Available / Total",
      render: (i) => (
        <span className={i.quantity_available === 0 ? "font-semibold text-[#8B3A2B]" : ""}>
          {i.quantity_available} / {i.quantity_total}
        </span>
      ),
    },
    { key: "item_condition", label: "Condition", render: (i) => <StatusBadge value={i.item_condition} /> },
    { key: "notes", label: "Notes" },
    {
      key: "actions",
      label: "Actions",
      render: (i) => (
        <div className="flex gap-2">
          <button onClick={() => openEdit(i)} aria-label="Edit" className="rounded border border-sand p-1.5 hover:bg-cream">
            <Pencil size={16} />
          </button>
          <button onClick={() => handleDelete(i)} aria-label="Delete" className="rounded border border-sand p-1.5 text-red-700 hover:bg-cream">
            <Trash2 size={16} />
          </button>
        </div>
      ),
    },
  ];

  return (
    <div>
      <PageHeader icon={Package} title="Inventory" subtitle="Track costumes and equipment, including quantities by size.">
        <button onClick={openAdd} className={headerBtn}><Plus size={18} /> Add Item</button>
      </PageHeader>

      <div className="mt-5 flex flex-wrap gap-3">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search item or size..."
          className="rounded-xl border border-sand bg-white shadow-sm px-4 py-2"
        />
        <select value={type} onChange={(e) => setType(e.target.value)} className="rounded-xl border border-sand bg-white shadow-sm p-2">
          <option value="">All types</option>
          {TYPES.map((t) => <option key={t}>{t}</option>)}
        </select>
        <select value={condition} onChange={(e) => setCondition(e.target.value)} className="rounded-xl border border-sand bg-white shadow-sm p-2">
          <option value="">All conditions</option>
          {CONDITIONS.map((c) => <option key={c}>{c}</option>)}
        </select>
      </div>

      <section className="mt-5 rounded-2xl border border-sand bg-white shadow-sm">
        <DataTable columns={columns} rows={items} loading={loading} emptyText="No items found." />
      </section>

      <FormModal
        open={modalOpen}
        title={editingId ? "Edit Item" : "Add Item"}
        onClose={() => setModalOpen(false)}
        onSubmit={handleSave}
        submitting={submitting}
        error={error}
      >
        <Field label="Item name">
          <input className={inputClass} value={form.name} onChange={setField("name")} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Type">
            <select className={inputClass} value={form.item_type} onChange={setField("item_type")}>
              {TYPES.map((t) => <option key={t}>{t}</option>)}
            </select>
          </Field>
          <Field label="Condition">
            <select className={inputClass} value={form.item_condition} onChange={setField("item_condition")}>
              {CONDITIONS.map((c) => <option key={c}>{c}</option>)}
            </select>
          </Field>
        </div>

        <label className="flex cursor-pointer items-center gap-3 text-sm font-medium">
          <input type="checkbox" checked={form.bySize} onChange={(e) => toggleBySize(e.target.checked)} />
          Track quantities by size (optional)
        </label>

        {form.bySize ? (
          <div className="rounded-lg border border-sand p-3">
            <datalist id="size-options">
              {SIZE_SUGGESTIONS.map((s) => <option key={s} value={s} />)}
            </datalist>
            <div className="grid grid-cols-[1fr_80px_80px_32px] gap-2 text-xs font-medium">
              <span>Size</span><span>Total</span><span>Available</span><span />
            </div>
            <div className="mt-1 space-y-2">
              {form.sizes.map((s, index) => (
                <div key={index} className="grid grid-cols-[1fr_80px_80px_32px] items-center gap-2">
                  <input
                    list="size-options"
                    placeholder="e.g. M or Kids 8"
                    maxLength={30}
                    className="rounded-lg border border-sand p-2"
                    value={s.size}
                    onChange={(e) => setSize(index, "size", e.target.value)}
                  />
                  <input
                    type="number" min="0" className="rounded-lg border border-sand p-2"
                    value={s.quantity_total}
                    onChange={(e) => setSize(index, "quantity_total", e.target.value)}
                  />
                  <input
                    type="number" min="0" className="rounded-lg border border-sand p-2"
                    value={s.quantity_available}
                    onChange={(e) => setSize(index, "quantity_available", e.target.value)}
                  />
                  <button
                    onClick={() => removeSize(index)}
                    aria-label="Remove size"
                    className="rounded p-1 text-red-700 hover:bg-cream"
                  >
                    <X size={16} />
                  </button>
                </div>
              ))}
            </div>
            <button onClick={addSize} className="mt-3 flex items-center gap-1 text-sm text-slate underline">
              <Plus size={14} /> Add size
            </button>
            <p className="mt-3 text-sm">
              Item total: <strong>{sumTotal}</strong> · Available: <strong>{sumAvailable}</strong>
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            <Field label="Total quantity">
              <input type="number" min="0" className={inputClass} value={form.quantity_total} onChange={setField("quantity_total")} />
            </Field>
            <Field label="Available quantity">
              <input type="number" min="0" className={inputClass} value={form.quantity_available} onChange={setField("quantity_available")} />
            </Field>
          </div>
        )}

        <Field label="Notes">
          <textarea rows={2} className={inputClass} value={form.notes} onChange={setField("notes")} />
        </Field>
      </FormModal>
    </div>
  );
}