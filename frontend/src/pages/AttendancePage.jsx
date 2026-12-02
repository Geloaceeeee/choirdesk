import { useEffect, useState } from "react";
import { Save, Lock, Unlock, ClipboardCheck } from "lucide-react";
import api from "../services/api";
import { useAuth } from "../context/AuthContext";
import DataTable from "../components/DataTable";
import StatusBadge from "../components/StatusBadge";
import PageHeader from "../components/PageHeader";

const STATUSES = ["Present", "Absent", "Late", "Excused"];

function formatDate(d) {
  return new Date(`${d}T00:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}
function formatTime(t) {
  if (!t) return "";
  const [h, m] = t.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h >= 12 ? "PM" : "AM"}`;
}

export default function AttendancePage() {
  const { user } = useAuth();
  const isAdmin = user.role === "admin";

  const [rehearsals, setRehearsals] = useState([]);
  const [selectedId, setSelectedId] = useState("");
  const [detail, setDetail] = useState(null);
  const [rows, setRows] = useState([]);
  const [listLoading, setListLoading] = useState(true);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  function loadList() {
    return api.get("/attendance/rehearsals")
      .then((res) => {
        setRehearsals(res.data);
        setSelectedId((current) => current || (res.data[0] ? String(res.data[0].id) : ""));
      })
      .catch(() => setError("Unable to load rehearsals"))
      .finally(() => setListLoading(false));
  }

  function loadDetail(id) {
    if (!id) return;
    setLoading(true);
    api.get(`/attendance/rehearsal/${id}`)
      .then((res) => {
        setDetail(res.data);
        setRows(res.data.roster.map((r) => ({ ...r, id: r.user_id, remarks: r.remarks || "" })));
      })
      .catch((err) => setError(err.response?.data?.message || "Unable to load attendance"))
      .finally(() => setLoading(false));
  }

  useEffect(() => { loadList(); }, []);
  useEffect(() => {
    setError("");
    setNotice("");
    setDetail(null);
    loadDetail(selectedId);
  }, [selectedId]);

  const locked = detail?.finalized;
  const setRow = (id, patch) => setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  const unmarked = rows.filter((r) => !r.actual_status).length;
  const count = (s) => rows.filter((r) => r.actual_status === s).length;

  const payload = () => ({
    records: rows.map((r) => ({ user_id: r.user_id, actual_status: r.actual_status || null, remarks: r.remarks })),
  });

  async function run(action, successMessage) {
    setError("");
    setNotice("");
    setBusy(true);
    try {
      await action();
      setNotice(successMessage);
      await loadList();
      loadDetail(selectedId);
    } catch (err) {
      setError(err.response?.data?.message || "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  const saveDraft = () => run(() => api.put(`/attendance/rehearsal/${selectedId}`, payload()), "Draft saved.");

  function finalize() {
    if (!window.confirm("Finalize attendance? It will be locked and only an admin can reopen it.")) return;
    run(() => api.post(`/attendance/rehearsal/${selectedId}/finalize`, payload()), "Attendance finalized.");
  }

  function reopen() {
    const reason = window.prompt("Reason for reopening this attendance record:");
    if (!reason) return;
    run(() => api.post(`/attendance/rehearsal/${selectedId}/reopen`, { reason }), "Attendance reopened.");
  }

  const markAttendingPresent = () =>
    setRows((rs) => rs.map((r) => (r.rsvp_status === "Attending" && !r.actual_status ? { ...r, actual_status: "Present" } : r)));
  const markRestAbsent = () =>
    setRows((rs) => rs.map((r) => (!r.actual_status ? { ...r, actual_status: "Absent" } : r)));

  const columns = [
    { key: "full_name", label: "Member", render: (r) => <span className="font-medium">{r.full_name}</span> },
    { key: "voice_section", label: "Voice" },
    {
      key: "rsvp_status",
      label: "RSVP",
      render: (r) =>
        r.rsvp_status === "Attending" ? (
          <span className="text-[#4F5D2F]">Attending</span>
        ) : r.rsvp_status === "Not Attending" ? (
          <div>
            <span className="text-[#8B3A2B]">Not attending</span>
            {r.rsvp_reason && <p className="text-xs">{r.rsvp_reason}</p>}
          </div>
        ) : (
          <span className="text-xs text-ink/50">No response</span>
        ),
    },
    {
      key: "actual_status",
      label: "Actual attendance",
      render: (r) =>
        locked ? (
          <StatusBadge value={r.actual_status} />
        ) : (
          <select
            value={r.actual_status || ""}
            onChange={(e) => setRow(r.id, { actual_status: e.target.value })}
            className="rounded-xl border border-sand bg-white shadow-sm p-1.5"
          >
            <option value="">Select...</option>
            {STATUSES.map((s) => <option key={s}>{s}</option>)}
          </select>
        ),
    },
    {
      key: "remarks",
      label: "Remarks",
      render: (r) =>
        locked ? (
          r.remarks || "—"
        ) : (
          <input
            value={r.remarks}
            maxLength={255}
            onChange={(e) => setRow(r.id, { remarks: e.target.value })}
            className="w-full min-w-40 rounded-xl border border-sand bg-white shadow-sm p-1.5"
          />
        ),
    },
  ];

  if (listLoading) return <p>Loading...</p>;

  return (
    <div>
            <PageHeader icon={ClipboardCheck} title="Attendance" subtitle="Record and finalize who attended each rehearsal." />

      {rehearsals.length === 0 ? (
        <div className="mt-6 rounded-2xl border border-sand bg-white shadow-sm p-6">
          <p className="font-semibold text-ironside">No rehearsals to record yet</p>
          <p className="mt-1 text-sm">Attendance can be recorded once a rehearsal has started.</p>
        </div>
      ) : (
        <>
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <select
              value={selectedId}
              onChange={(e) => setSelectedId(e.target.value)}
              className="rounded-xl border border-sand bg-white shadow-sm p-2.5"
            >
              {rehearsals.map((r) => (
                <option key={r.id} value={r.id}>
                  {formatDate(r.rehearsal_date)} — {r.title} {Number(r.finalized_count) > 0 ? "(Finalized)" : "(Draft)"}
                </option>
              ))}
            </select>
            {detail && (
              <span
                className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ${
                  locked ? "bg-[#E3E6D3] text-[#4F5D2F]" : "bg-[#F3E3C3] text-[#8A5A12]"
                }`}
              >
                {locked ? <Lock size={13} /> : null}
                {locked ? "Finalized" : "Draft"}
              </span>
            )}
          </div>

          {detail && (
            <p className="mt-3 text-sm">
              {formatTime(detail.rehearsal.start_time)}
              {detail.rehearsal.end_time && ` – ${formatTime(detail.rehearsal.end_time)}`}
              {detail.rehearsal.venue && ` · ${detail.rehearsal.venue}`}
              {locked && detail.finalized_by && ` · Finalized by ${detail.finalized_by} on ${detail.finalized_at}`}
            </p>
          )}

          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
            {STATUSES.map((s) => (
              <div key={s} className="rounded-2xl border border-sand bg-white shadow-sm p-4">
                <p className="text-sm">{s}</p>
                <p className="mt-1 text-2xl font-bold text-slate">{count(s)}</p>
              </div>
            ))}
            <div className="rounded-2xl border border-sand bg-white shadow-sm p-4">
              <p className="text-sm">Unmarked</p>
              <p className="mt-1 text-2xl font-bold text-slate">{unmarked}</p>
            </div>
          </div>

          {!locked && detail && (
            <div className="mt-4 flex flex-wrap gap-3">
              <button onClick={markAttendingPresent} className="rounded-lg border border-slate px-4 py-2 text-sm text-slate hover:bg-cream">
                Mark RSVP'd attending as Present
              </button>
              <button onClick={markRestAbsent} className="rounded-lg border border-sand px-4 py-2 text-sm hover:bg-cream">
                Mark unmarked as Absent
              </button>
            </div>
          )}

          <section className="mt-4 rounded-2xl border border-sand bg-white shadow-sm">
            <DataTable columns={columns} rows={rows} loading={loading} emptyText="No members found." />
          </section>

          {error && <p className="mt-4 text-sm text-red-700">{error}</p>}
          {notice && <p className="mt-4 text-sm text-[#4F5D2F]">{notice}</p>}

          {detail && (
            <div className="mt-5 flex flex-wrap gap-3">
              {!locked ? (
                <>
                  <button
                    onClick={saveDraft}
                    disabled={busy}
                    className="flex items-center gap-2 rounded-lg border border-slate px-5 py-2.5 font-semibold text-slate hover:bg-cream disabled:opacity-50"
                  >
                    <Save size={18} /> Save draft
                  </button>
                  <button
                    onClick={finalize}
                    disabled={busy || unmarked > 0}
                    title={unmarked > 0 ? "Mark every member first" : ""}
                    className="flex items-center gap-2 rounded-lg bg-slate px-5 py-2.5 font-semibold text-white hover:opacity-90 disabled:opacity-50"
                  >
                    <Lock size={18} /> Finalize attendance
                  </button>
                </>
              ) : (
                isAdmin && (
                  <button
                    onClick={reopen}
                    disabled={busy}
                    className="flex items-center gap-2 rounded-lg border border-[#8B3A2B] px-5 py-2.5 font-semibold text-[#8B3A2B] hover:bg-cream disabled:opacity-50"
                  >
                    <Unlock size={18} /> Reopen (admin)
                  </button>
                )
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}