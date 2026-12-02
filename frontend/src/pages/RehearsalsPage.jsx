import { useEffect, useState } from "react";
import { Plus, Pencil, Trash2, CalendarX, Repeat, CalendarDays } from "lucide-react";
import api from "../services/api";
import { useAuth } from "../context/AuthContext";
import DataTable from "../components/DataTable";
import FormModal, { Field, inputClass } from "../components/FormModal";
import PageHeader, { headerBtn } from "../components/PageHeader";

const DAYS = [[1, "Mon"], [2, "Tue"], [3, "Wed"], [4, "Thu"], [5, "Fri"], [6, "Sat"], [0, "Sun"]];

const emptyForm = {
  title: "", rehearsal_date: "", start_time: "", end_time: "", venue: "", notes: "", piece_ids: [],
  repeat: false, repeat_days: [], repeat_until: "",
};

function formatDate(d) {
  return new Date(`${d}T00:00:00`).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric", year: "numeric" });
}
function formatTime(t) {
  if (!t) return "";
  const [h, m] = t.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h >= 12 ? "PM" : "AM"}`;
}
const todayString = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

// Same date math as the server, so the preview count matches what gets created
function countDates(start, until, days) {
  if (!start || !until || !days.length || until < start) return 0;
  let n = 0;
  const d = new Date(`${start}T00:00:00Z`);
  const end = new Date(`${until}T00:00:00Z`);
  while (d <= end) {
    if (days.includes(d.getUTCDay())) n++;
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return n;
}

export default function RehearsalsPage() {
  const { user } = useAuth();
  const canEdit = ["admin", "officer"].includes(user.role);

  const [rehearsals, setRehearsals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [when, setWhen] = useState("upcoming");
  const [search, setSearch] = useState("");
  const [allPieces, setAllPieces] = useState([]);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  function load() {
    setLoading(true);
    api.get("/rehearsals", { params: { when, search: search || undefined } })
      .then((res) => setRehearsals(res.data))
      .catch(console.error)
      .finally(() => setLoading(false));
  }

  useEffect(load, [when, search]);
  useEffect(() => {
    api.get("/repertoire").then((res) => setAllPieces(res.data)).catch(console.error);
  }, []);

  const setField = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  function togglePiece(id) {
    setForm((f) => ({
      ...f,
      piece_ids: f.piece_ids.includes(id) ? f.piece_ids.filter((p) => p !== id) : [...f.piece_ids, id],
    }));
  }

  function toggleDay(day) {
    setForm((f) => ({
      ...f,
      repeat_days: f.repeat_days.includes(day) ? f.repeat_days.filter((d) => d !== day) : [...f.repeat_days, day],
    }));
  }

  function openAdd() {
    setEditingId(null);
    setForm(emptyForm);
    setError("");
    setModalOpen(true);
  }

  async function openEdit(r) {
    try {
      const res = await api.get(`/rehearsals/${r.id}`);
      const d = res.data;
      setEditingId(d.id);
      setForm({
        ...emptyForm,
        title: d.title, rehearsal_date: d.rehearsal_date, start_time: d.start_time,
        end_time: d.end_time || "", venue: d.venue || "", notes: d.notes || "", piece_ids: d.piece_ids,
      });
      setError("");
      setModalOpen(true);
    } catch {
      alert("Unable to load this rehearsal");
    }
  }

  async function handleSave() {
    setError("");
    setSubmitting(true);
    try {
      const payload = {
        title: form.title, rehearsal_date: form.rehearsal_date, start_time: form.start_time,
        end_time: form.end_time, venue: form.venue, notes: form.notes, piece_ids: form.piece_ids,
      };
      if (editingId) {
        await api.put(`/rehearsals/${editingId}`, payload);
      } else {
        if (form.repeat) payload.repeat = { days: form.repeat_days, until: form.repeat_until };
        await api.post("/rehearsals", payload);
      }
      setModalOpen(false);
      load();
    } catch (err) {
      setError(err.response?.data?.message || "Unable to save");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(r) {
    if (!window.confirm(`Delete "${r.title}" on ${formatDate(r.rehearsal_date)}? Members' RSVPs for it will also be removed.`)) return;
    try {
      await api.delete(`/rehearsals/${r.id}`);
      load();
    } catch (err) {
      alert(err.response?.data?.message || "Unable to delete");
    }
  }

  async function handleDeleteSeries(r) {
    if (!window.confirm("Delete ALL upcoming rehearsals in this weekly series? Past and finalized ones are kept.")) return;
    try {
      const res = await api.delete(`/rehearsals/series/${r.series_id}`);
      alert(res.data.message);
      load();
    } catch (err) {
      alert(err.response?.data?.message || "Unable to delete the series");
    }
  }

  const preview = countDates(form.rehearsal_date, form.repeat_until, form.repeat_days);

  const columns = [
    {
      key: "title",
      label: "Title",
      render: (r) => (
        <span className="font-medium">
          {r.title}
          {r.series_id && (
            <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-sand px-2 py-0.5 text-xs font-normal">
              <Repeat size={11} /> Weekly
            </span>
          )}
        </span>
      ),
    },
    { key: "rehearsal_date", label: "Date", render: (r) => formatDate(r.rehearsal_date) },
    {
      key: "start_time",
      label: "Time",
      render: (r) => `${formatTime(r.start_time)}${r.end_time ? ` – ${formatTime(r.end_time)}` : ""}`,
    },
    { key: "venue", label: "Venue" },
    { key: "piece_count", label: "Pieces" },
    { key: "attending", label: "RSVP'd attending" },
  ];

  if (canEdit) {
    columns.push({
      key: "actions",
      label: "Actions",
      render: (r) => (
        <div className="flex gap-2">
          <button onClick={() => openEdit(r)} aria-label="Edit" className="rounded border border-sand p-1.5 hover:bg-cream">
            <Pencil size={16} />
          </button>
          {Number(r.finalized_count) === 0 && (
            <button onClick={() => handleDelete(r)} aria-label="Delete" className="rounded border border-sand p-1.5 text-red-700 hover:bg-cream">
              <Trash2 size={16} />
            </button>
          )}
          {r.series_id && when !== "past" && (
            <button
              onClick={() => handleDeleteSeries(r)}
              aria-label="Delete all upcoming in this series"
              title="Delete all upcoming in this series"
              className="rounded border border-sand p-1.5 text-red-700 hover:bg-cream"
            >
              <CalendarX size={16} />
            </button>
          )}
        </div>
      ),
    });
  }

  return (
    <div>
      <PageHeader icon={CalendarDays} title="Rehearsals" subtitle="Schedule rehearsals, including weekly series, and assign pieces.">
        {canEdit && (
          <button onClick={openAdd} className={headerBtn}><Plus size={18} /> Add Rehearsal</button>
        )}
      </PageHeader>

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <div className="flex overflow-hidden rounded-xl border border-sand bg-white shadow-sm text-sm">
          {[["upcoming", "Upcoming"], ["past", "Past"], ["all", "All"]].map(([value, label]) => (
            <button
              key={value}
              onClick={() => setWhen(value)}
              className={`px-4 py-2 ${when === value ? "bg-slate text-white" : "hover:bg-cream"}`}
            >
              {label}
            </button>
          ))}
        </div>
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search title or venue..."
          className="rounded-xl border border-sand bg-white shadow-sm px-4 py-2"
        />
      </div>

      <section className="mt-5 rounded-2xl border border-sand bg-white shadow-sm">
        <DataTable columns={columns} rows={rehearsals} loading={loading} emptyText="No rehearsals found." />
      </section>

      <FormModal
        open={modalOpen}
        title={editingId ? "Edit Rehearsal" : "Add Rehearsal"}
        onClose={() => setModalOpen(false)}
        onSubmit={handleSave}
        submitting={submitting}
        error={error}
      >
        <Field label="Title">
          <input className={inputClass} value={form.title} onChange={setField("title")} />
        </Field>
        <Field label={form.repeat ? "First date" : "Date"}>
          <input
            type="date"
            className={inputClass}
            min={editingId ? undefined : todayString()}
            value={form.rehearsal_date}
            onChange={setField("rehearsal_date")}
          />
        </Field>

        {!editingId && (
          <div className="rounded-lg border border-sand p-3">
            <label className="flex cursor-pointer items-center gap-3 text-sm font-medium">
              <input
                type="checkbox"
                checked={form.repeat}
                onChange={(e) => setForm({ ...form, repeat: e.target.checked })}
              />
              Repeat weekly (optional)
            </label>

            {form.repeat && (
              <div className="mt-3 space-y-3">
                <div>
                  <p className="mb-1 text-sm">Repeat on</p>
                  <div className="flex flex-wrap gap-2">
                    {DAYS.map(([value, label]) => (
                      <button
                        key={value}
                        type="button"
                        onClick={() => toggleDay(value)}
                        className={`rounded-lg border px-3 py-1.5 text-sm ${
                          form.repeat_days.includes(value) ? "border-slate bg-slate text-white" : "border-sand hover:bg-cream"
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
                <Field label="Repeat until">
                  <input
                    type="date"
                    className={inputClass}
                    min={form.rehearsal_date || todayString()}
                    value={form.repeat_until}
                    onChange={setField("repeat_until")}
                  />
                </Field>
                <p className="text-sm">
                  {preview > 0
                    ? `This will create ${preview} rehearsal${preview === 1 ? "" : "s"}. You can edit or delete each one later.`
                    : "Pick the days and an end date to see how many rehearsals this creates."}
                </p>
              </div>
            )}
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <Field label="Start time">
            <input type="time" className={inputClass} value={form.start_time} onChange={setField("start_time")} />
          </Field>
          <Field label="End time (optional)">
            <input type="time" className={inputClass} value={form.end_time} onChange={setField("end_time")} />
          </Field>
        </div>
        <Field label="Venue">
          <input className={inputClass} value={form.venue} onChange={setField("venue")} />
        </Field>
        <Field label="Notes">
          <textarea rows={2} className={inputClass} value={form.notes} onChange={setField("notes")} />
        </Field>
        <Field label={`Assigned pieces (${form.piece_ids.length} selected)${form.repeat && !editingId ? " — applied to every date" : ""}`}>
          <div className="max-h-44 overflow-y-auto rounded-lg border border-sand p-2">
            {allPieces.length === 0 && <p className="p-2 text-sm">No pieces in the repertoire yet.</p>}
            {allPieces.map((p) => (
              <label key={p.id} className="flex cursor-pointer items-center gap-3 rounded px-2 py-1.5 text-sm hover:bg-cream">
                <input type="checkbox" checked={form.piece_ids.includes(p.id)} onChange={() => togglePiece(p.id)} />
                <span>{p.title}{p.composer ? ` — ${p.composer}` : ""}</span>
              </label>
            ))}
          </div>
        </Field>
      </FormModal>
    </div>
  );
}