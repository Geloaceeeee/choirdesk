import { useEffect, useState } from "react";
import { CalendarDays, MapPin, Music, Check, X, Clock, ExternalLink, CalendarCheck } from "lucide-react";
import api from "../services/api";
import FormModal, { Field, inputClass } from "../components/FormModal";
import PageHeader from "../components/PageHeader";

function formatDate(d) {
  return new Date(`${d}T00:00:00`).toLocaleDateString(undefined, {
    weekday: "long", month: "long", day: "numeric", year: "numeric",
  });
}
function formatTime(t) {
  if (!t) return "";
  const [h, m] = t.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h >= 12 ? "PM" : "AM"}`;
}

const slate = { fill: "bg-slate", border: "border-slate", text: "text-slate" };
const amber = { fill: "bg-[#8A5A12]", border: "border-[#8A5A12]", text: "text-[#8A5A12]" };
const brick = { fill: "bg-[#8B3A2B]", border: "border-[#8B3A2B]", text: "text-[#8B3A2B]" };

const choiceClass = (selected, c) =>
  `flex flex-1 items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold disabled:opacity-50 ${
    selected ? `${c.fill} text-white` : `border ${c.border} ${c.text} hover:bg-cream`
  }`;

export default function MySchedulePage() {
  const [rehearsals, setRehearsals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState(null);
  const [rowError, setRowError] = useState({});

  const [reasonFor, setReasonFor] = useState(null); // the rehearsal being declined
  const [reason, setReason] = useState("");
  const [modalError, setModalError] = useState("");

  function load() {
    return api.get("/schedule")
      .then((res) => setRehearsals(res.data))
      .catch(() => setError("Unable to load your schedule."))
      .finally(() => setLoading(false));
  }

  useEffect(() => { load(); }, []);

  async function sendRsvp(rehearsal, status, reasonText = "") {
    setBusyId(rehearsal.id);
    setRowError((e) => ({ ...e, [rehearsal.id]: "" }));
    setModalError("");
    try {
      await api.post("/dashboard/rsvp", {
        rehearsal_id: rehearsal.id,
        rsvp_status: status,
        reason: reasonText,
      });
      setReasonFor(null);
      setReason("");
      await load();
    } catch (err) {
      const message = err.response?.data?.message || "Unable to save your response";
      if (status === "Not Attending") setModalError(message);
      else setRowError((e) => ({ ...e, [rehearsal.id]: message }));
    } finally {
      setBusyId(null);
    }
  }

  function openDecline(r) {
    setReason(r.my_rsvp?.rsvp_status === "Not Attending" ? r.my_rsvp.rsvp_reason || "" : "");
    setModalError("");
    setReasonFor(r);
  }

  if (loading) return <p>Loading...</p>;

  return (
    <div>
      <PageHeader icon={CalendarCheck} title="My Schedule" subtitle="Upcoming rehearsals. You can change your response until a rehearsal starts." />

      {error && <p className="mt-4 text-sm text-red-700">{error}</p>}

      {!error && rehearsals.length === 0 && (
        <div className="mt-6 rounded-2xl border border-sand bg-white shadow-sm p-6">
          <p className="font-semibold text-ironside">No upcoming rehearsals</p>
          <p className="mt-1 text-sm">An officer has not scheduled any yet.</p>
        </div>
      )}

      <div className="mt-6 space-y-5">
        {rehearsals.map((r) => {
          const status = r.my_rsvp?.rsvp_status;
          const busy = busyId === r.id;
          return (
            <article key={r.id} className="rounded-2xl border border-sand bg-white shadow-sm p-5">
              <h2 className="text-xl font-bold text-ironside">{r.title}</h2>
              <div className="mt-2 flex flex-wrap gap-x-6 gap-y-1 text-sm">
                <span className="flex items-center gap-2">
                  <CalendarDays size={16} /> {formatDate(r.rehearsal_date)}, {formatTime(r.start_time)}
                  {r.end_time && ` – ${formatTime(r.end_time)}`}
                </span>
                <span className="flex items-center gap-2">
                  <MapPin size={16} /> {r.venue || "Venue to be announced"}
                </span>
              </div>
              {r.notes && <p className="mt-2 text-sm">{r.notes}</p>}

              <div className="mt-4 grid gap-5 lg:grid-cols-2">
                <div>
                  <h3 className="flex items-center gap-2 text-sm font-bold text-ironside">
                    <Music size={16} /> Repertoire
                  </h3>
                  {r.pieces.length === 0 ? (
                    <p className="mt-2 text-sm">No pieces assigned yet.</p>
                  ) : (
                    <ul className="mt-2 divide-y divide-sand">
                      {r.pieces.map((p) => (
                        <li key={p.id} className="flex items-center justify-between gap-3 py-2">
                          <div>
                            <p className="text-sm font-medium">{p.title}</p>
                            <p className="text-xs">{[p.composer, p.voicing].filter(Boolean).join(" · ") || "—"}</p>
                          </div>
                          {p.file_url && (
                            <a href={p.file_url} target="_blank" rel="noopener noreferrer"
                               className="inline-flex shrink-0 items-center gap-1 text-sm text-slate underline">
                              Open <ExternalLink size={13} />
                            </a>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div>
                  <h3 className="text-sm font-bold text-ironside">Your response</h3>
                  <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                    <button onClick={() => sendRsvp(r, "Attending")} disabled={busy} className={choiceClass(status === "Attending", slate)}>
                      <Check size={16} /> Can attend
                    </button>
                    <button onClick={() => sendRsvp(r, "Late")} disabled={busy} className={choiceClass(status === "Late", amber)}>
                      <Clock size={16} /> Will be late
                    </button>
                    <button onClick={() => openDecline(r)} disabled={busy} className={choiceClass(status === "Not Attending", brick)}>
                      <X size={16} /> Can't attend
                    </button>
                  </div>
                  {rowError[r.id] && <p className="mt-2 text-sm text-red-700">{rowError[r.id]}</p>}
                  {!status && <p className="mt-2 text-xs">No response yet.</p>}
                  {status === "Attending" && <p className="mt-2 text-xs">You are marked as attending.</p>}
                  {status === "Late" && <p className="mt-2 text-xs">You are marked as attending, but running late.</p>}
                  {status === "Not Attending" && (
                    <p className="mt-2 text-xs">Not attending. Reason: {r.my_rsvp.rsvp_reason}</p>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </div>

      <FormModal
        open={!!reasonFor}
        title={reasonFor ? `Can't attend: ${formatDate(reasonFor.rehearsal_date)}` : ""}
        onClose={() => setReasonFor(null)}
        onSubmit={() => sendRsvp(reasonFor, "Not Attending", reason)}
        submitting={busyId !== null}
        error={modalError}
      >
        <Field label="Please state your reason">
          <textarea rows={3} maxLength={255} className={inputClass} value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
      </FormModal>
    </div>
  );
}