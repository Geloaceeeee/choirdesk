import { useEffect, useMemo, useState } from "react";
import { Download, BarChart3 } from "lucide-react";
import api from "../services/api";
import { useAuth } from "../context/AuthContext";
import DataTable from "../components/DataTable";
import StatusBadge from "../components/StatusBadge";
import PageHeader, { headerBtn } from "../components/PageHeader";
import { exportCsv } from "../utils/exportCsv";

const pad = (n) => String(n).padStart(2, "0");
const toISO = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseISO = (s) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
};
const fmt = (s, opts) => parseISO(s).toLocaleDateString(undefined, opts);
const shortDate = (s) => fmt(s, { month: "short", day: "numeric", year: "numeric" });
const longDate = (s) => fmt(s, { weekday: "short", month: "short", day: "numeric", year: "numeric" });
const formatTime = (t) => {
  if (!t) return "";
  const [h, m] = t.split(":").map(Number);
  return `${h % 12 || 12}:${pad(m)} ${h >= 12 ? "PM" : "AM"}`;
};
const pct = (v) => (v === null ? "—" : `${v}%`);

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

function computeRange(mode, { day, weekDate, month, year, customFrom, customTo }) {
  if (mode === "day") return day ? { from: day, to: day } : null;
  if (mode === "week") {
    if (!weekDate) return null;
    const d = parseISO(weekDate);
    const start = new Date(d);
    start.setDate(d.getDate() - ((d.getDay() + 6) % 7)); // Monday
    const end = new Date(start);
    end.setDate(start.getDate() + 6); // Sunday
    return { from: toISO(start), to: toISO(end) };
  }
  if (mode === "month") {
    const last = new Date(year, month, 0).getDate();
    return { from: `${year}-${pad(month)}-01`, to: `${year}-${pad(month)}-${pad(last)}` };
  }
  if (!customFrom || !customTo || customFrom > customTo) return null;
  return { from: customFrom, to: customTo };
}

const REPORTS = {
  log: {
    label: "Daily attendance",
    endpoint: "/reports/attendance-log",
    exportKey: "attendance-log",
    columns: [
      { key: "rehearsal_date", label: "Date", render: (r) => shortDate(r.rehearsal_date), csv: (r) => r.rehearsal_date },
      { key: "weekday", label: "Day" },
      { key: "start_time", label: "Time", render: (r) => formatTime(r.start_time), csv: (r) => r.start_time },
      { key: "title", label: "Rehearsal" },
      { key: "full_name", label: "Member" },
      { key: "voice_section", label: "Voice" },
      { key: "actual_status", label: "Status", render: (r) => <StatusBadge value={r.actual_status} />, csv: (r) => r.actual_status },
      { key: "remarks", label: "Remarks" },
    ],
  },
  summary: {
    label: "Attendance summary",
    endpoint: "/reports/attendance",
    exportKey: "attendance",
    file: "attendance-summary",
    columns: [
      { key: "full_name", label: "Member" },
      { key: "voice_section", label: "Voice" },
      { key: "recorded", label: "Rehearsals recorded" },
      { key: "present", label: "Present" },
      { key: "late", label: "Late" },
      { key: "absent", label: "Absent" },
      { key: "excused", label: "Excused" },
      { key: "rate", label: "Attendance rate", render: (r) => pct(r.rate), csv: (r) => (r.rate === null ? "" : `${r.rate}%`) },
    ],
  },
  repertoire: {
    label: "Repertoire",
    endpoint: "/reports/repertoire",
    exportKey: "repertoire",
    file: "repertoire-report",
    columns: [
      { key: "title", label: "Title" },
      { key: "composer", label: "Composer" },
      { key: "voicing", label: "Voicing" },
      { key: "language", label: "Language" },
      { key: "category", label: "Category" },
      { key: "times_rehearsed", label: "Times rehearsed" },
      { key: "last_rehearsed", label: "Last rehearsed" },
    ],
  },
  inventory: {
    label: "Inventory",
    endpoint: "/reports/inventory",
    exportKey: "inventory",
    file: "inventory-report",
    columns: [
      { key: "name", label: "Item" },
      { key: "item_type", label: "Type" },
      { key: "size", label: "Size" },
      { key: "quantity_total", label: "Total" },
      { key: "quantity_available", label: "Available" },
      { key: "item_condition", label: "Condition", render: (r) => <StatusBadge value={r.item_condition} />, csv: (r) => r.item_condition },
      { key: "notes", label: "Notes" },
    ],
  },
};

const MODES = [["day", "Day"], ["week", "Week"], ["month", "Month"], ["custom", "Custom range"]];
const inputCls = "mt-1 block rounded-xl border border-sand bg-white p-2 text-sm shadow-sm";

export default function ReportsPage() {
  const { user } = useAuth();
  const tabs = ["log", "summary", "repertoire", ...(["admin", "officer"].includes(user.role) ? ["inventory"] : [])];

  const now = new Date();
  const today = toISO(now);

  const [tab, setTab] = useState("log");
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Daily attendance controls
  const [mode, setMode] = useState("day");
  const [day, setDay] = useState(today);
  const [weekDate, setWeekDate] = useState(today);
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");
  const [status, setStatus] = useState("attendees");

  // Attendance summary controls
  const [sumFrom, setSumFrom] = useState("");
  const [sumTo, setSumTo] = useState("");

  const range = useMemo(
    () => computeRange(mode, { day, weekDate, month, year, customFrom, customTo }),
    [mode, day, weekDate, month, year, customFrom, customTo]
  );

  const report = REPORTS[tab];

  useEffect(() => {
    setError("");
    if (tab === "log" && !range) {
      setRows([]);
      setLoading(false);
      return;
    }
    setRows([]);
    setLoading(true);

    let params = {};
    if (tab === "log") params = { from: range.from, to: range.to, status };
    if (tab === "summary") params = { from: sumFrom || undefined, to: sumTo || undefined };

    api.get(report.endpoint, { params })
      .then((res) => setRows(res.data))
      .catch((err) => setError(err.response?.data?.message || "Unable to load the report"))
      .finally(() => setLoading(false));
  }, [tab, range?.from, range?.to, status, sumFrom, sumTo]);

  function handleExport() {
    let filename;
    if (tab === "log") {
      filename = range.from === range.to
        ? `attendance-log_${range.from}.csv`
        : `attendance-log_${range.from}_to_${range.to}.csv`;
    } else {
      filename = `${report.file}-${today}.csv`;
    }
    exportCsv(filename, report.columns, rows);
    api.post("/reports/export-log", { report: report.exportKey }).catch(() => {});
  }

  const rangeLabel = range
    ? range.from === range.to
      ? parseISO(range.from).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric", year: "numeric" })
      : `${longDate(range.from)} – ${longDate(range.to)}`
    : null;

  const dateCount = new Set(rows.map((r) => r.rehearsal_date)).size;
  const byStatus = (s) => rows.filter((r) => r.actual_status === s).length;
  const years = Array.from({ length: 5 }, (_, i) => now.getFullYear() - 3 + i);

  return (
    <div>
      <PageHeader icon={BarChart3} title="Reports" subtitle="Attendance lists, summaries, repertoire, and inventory you can export to CSV.">
        <button onClick={handleExport} disabled={loading || rows.length === 0} className={headerBtn}>
          <Download size={18} /> Export CSV
        </button>
      </PageHeader>

      <div className="mt-5 flex overflow-x-auto">
        <div className="flex overflow-hidden rounded-xl border border-sand bg-white text-sm shadow-sm">
          {tabs.map((key) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              className={`whitespace-nowrap px-4 py-2 ${tab === key ? "bg-slate text-white" : "hover:bg-cream"}`}
            >
              {REPORTS[key].label}
            </button>
          ))}
        </div>
      </div>

      {tab === "log" && (
        <section className="mt-4 rounded-2xl border border-sand bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-end gap-4">
            <div>
              <p className="text-xs">Period</p>
              <div className="mt-1 flex overflow-hidden rounded-xl border border-sand text-sm">
                {MODES.map(([value, label]) => (
                  <button
                    key={value}
                    onClick={() => setMode(value)}
                    className={`px-4 py-2 ${mode === value ? "bg-ironside text-white" : "hover:bg-cream"}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {mode === "day" && (
              <label className="text-xs">
                Date
                <input type="date" value={day} onChange={(e) => setDay(e.target.value)} className={inputCls} />
              </label>
            )}

            {mode === "week" && (
              <label className="text-xs">
                Any date in the week
                <input type="date" value={weekDate} onChange={(e) => setWeekDate(e.target.value)} className={inputCls} />
              </label>
            )}

            {mode === "month" && (
              <>
                <label className="text-xs">
                  Month
                  <select value={month} onChange={(e) => setMonth(Number(e.target.value))} className={inputCls}>
                    {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
                  </select>
                </label>
                <label className="text-xs">
                  Year
                  <select value={year} onChange={(e) => setYear(Number(e.target.value))} className={inputCls}>
                    {years.map((y) => <option key={y}>{y}</option>)}
                  </select>
                </label>
              </>
            )}

            {mode === "custom" && (
              <>
                <label className="text-xs">
                  From
                  <input type="date" value={customFrom} onChange={(e) => setCustomFrom(e.target.value)} className={inputCls} />
                </label>
                <label className="text-xs">
                  To
                  <input type="date" value={customTo} onChange={(e) => setCustomTo(e.target.value)} className={inputCls} />
                </label>
              </>
            )}

            <label className="text-xs">
              Show
              <select value={status} onChange={(e) => setStatus(e.target.value)} className={inputCls}>
                <option value="attendees">Attendees only (Present + Late)</option>
                <option value="all">All statuses</option>
                <option value="Present">Present only</option>
                <option value="Late">Late only</option>
                <option value="Absent">Absent only</option>
                <option value="Excused">Excused only</option>
              </select>
            </label>
          </div>

          <p className="mt-4 text-sm">
            {rangeLabel ? (
              <>Showing: <strong className="text-ironside">{rangeLabel}</strong></>
            ) : (
              "Choose a valid date range to see the list."
            )}
          </p>
          {range && !loading && !error && (
            <p className="mt-1 text-sm">
              {rows.length} record{rows.length === 1 ? "" : "s"} across {dateCount} rehearsal date{dateCount === 1 ? "" : "s"}
              {status === "all" && rows.length > 0 &&
                ` · Present ${byStatus("Present")}, Late ${byStatus("Late")}, Absent ${byStatus("Absent")}, Excused ${byStatus("Excused")}`}
            </p>
          )}
          <p className="mt-1 text-xs">Only finalized attendance is listed. Weeks run Monday to Sunday.</p>
          {rows.length >= 5000 && (
            <p className="mt-2 text-sm text-[#8B3A2B]">Showing the first 5,000 records. Choose a shorter period to see the rest.</p>
          )}
        </section>
      )}

      {tab === "summary" && (
        <>
          <div className="mt-4 flex flex-wrap items-end gap-3">
            <label className="text-xs">
              From
              <input type="date" value={sumFrom} onChange={(e) => setSumFrom(e.target.value)} className={inputCls} />
            </label>
            <label className="text-xs">
              To
              <input type="date" value={sumTo} onChange={(e) => setSumTo(e.target.value)} className={inputCls} />
            </label>
            {(sumFrom || sumTo) && (
              <button onClick={() => { setSumFrom(""); setSumTo(""); }} className="rounded-xl border border-sand bg-white px-4 py-2 text-sm shadow-sm hover:bg-cream">
                Clear dates
              </button>
            )}
          </div>
          <p className="mt-3 text-sm">
            Counts finalized attendance only. Rate = (Present + Late) ÷ (Present + Late + Absent); excused absences are not counted against a member.
          </p>
        </>
      )}

      {error && <p className="mt-4 text-sm text-red-700">{error}</p>}

      <section className="mt-4 rounded-2xl border border-sand bg-white shadow-sm">
        <DataTable
          columns={report.columns}
          rows={rows}
          loading={loading}
          emptyText={
            tab === "log"
              ? range
                ? "No finalized attendance for this period. Attendance appears here after the secretary finalizes it."
                : "Choose a valid date range."
              : "No data for this report."
          }
        />
      </section>
    </div>
  );
}