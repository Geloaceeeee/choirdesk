import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, ScrollText } from "lucide-react";
import api from "../services/api";
import DataTable from "../components/DataTable";
import PageHeader from "../components/PageHeader";

// Actions that deserve a second look get a red tag
const WARNING_ACTIONS = ["LOGIN_FAILED", "DELETE", "DEACTIVATE", "REOPEN_ATTENDANCE", "RESET_PASSWORD"];

function ActionTag({ action }) {
  const warn = WARNING_ACTIONS.includes(action);
  return (
    <span
      className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
        warn ? "bg-[#F0DAD3] text-[#8B3A2B]" : "bg-sand text-ink"
      }`}
    >
      {action}
    </span>
  );
}

export default function ActivityLogsPage() {
  const [data, setData] = useState({ rows: [], total: 0, page: 1, pages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filterOptions, setFilterOptions] = useState({ actions: [], users: [] });

  const [page, setPage] = useState(1);
  const [action, setAction] = useState("");
  const [userId, setUserId] = useState("");
  const [search, setSearch] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  useEffect(() => {
    api.get("/logs/filters").then((res) => setFilterOptions(res.data)).catch(console.error);
  }, []);

  useEffect(() => {
    setLoading(true);
    setError("");
    api.get("/logs", {
      params: {
        page,
        action: action || undefined,
        user_id: userId || undefined,
        search: search || undefined,
        from: from || undefined,
        to: to || undefined,
      },
    })
      .then((res) => setData(res.data))
      .catch((err) => setError(err.response?.data?.message || "Unable to load logs"))
      .finally(() => setLoading(false));
  }, [page, action, userId, search, from, to]);

  // Changing any filter sends you back to page 1
  const onFilter = (setter) => (e) => {
    setter(e.target.value);
    setPage(1);
  };

  function clearFilters() {
    setAction(""); setUserId(""); setSearch(""); setFrom(""); setTo(""); setPage(1);
  }

  const hasFilters = action || userId || search || from || to;

  const columns = [
    { key: "created_at", label: "Date and time", render: (r) => <span className="whitespace-nowrap">{r.created_at}</span> },
    { key: "user_name", label: "User", render: (r) => r.user_name || <span className="text-ink/50">Unknown / removed</span> },
    { key: "action", label: "Action", render: (r) => <ActionTag action={r.action} /> },
    {
      key: "entity_type",
      label: "Entity",
      render: (r) => (r.entity_type ? `${r.entity_type}${r.entity_id ? ` #${r.entity_id}` : ""}` : "—"),
    },
    { key: "details", label: "Details" },
    { key: "ip_address", label: "IP address" },
  ];

  return (
    <div>
      <PageHeader icon={ScrollText} title="Activity Logs" subtitle="A read-only record of who did what in ChoirDesk." />

      <div className="mt-5 flex flex-wrap items-end gap-3">
        <select value={action} onChange={onFilter(setAction)} className="rounded-xl border border-sand bg-white shadow-sm p-2">
          <option value="">All actions</option>
          {filterOptions.actions.map((a) => <option key={a}>{a}</option>)}
        </select>
        <select value={userId} onChange={onFilter(setUserId)} className="rounded-xl border border-sand bg-white shadow-sm p-2">
          <option value="">All users</option>
          {filterOptions.users.map((u) => <option key={u.id} value={u.id}>{u.full_name}</option>)}
        </select>
        <label className="text-xs">
          From
          <input type="date" value={from} onChange={onFilter(setFrom)} className="mt-1 block rounded-xl border border-sand bg-white shadow-sm p-2 text-sm" />
        </label>
        <label className="text-xs">
          To
          <input type="date" value={to} onChange={onFilter(setTo)} className="mt-1 block rounded-xl border border-sand bg-white shadow-sm p-2 text-sm" />
        </label>
        <input
          value={search}
          onChange={onFilter(setSearch)}
          placeholder="Search details..."
          className="rounded-xl border border-sand bg-white shadow-sm px-4 py-2"
        />
        {hasFilters && (
          <button onClick={clearFilters} className="rounded-lg border border-sand px-4 py-2 text-sm hover:bg-cream">
            Clear filters
          </button>
        )}
      </div>

      {error && <p className="mt-4 text-sm text-red-700">{error}</p>}

      <section className="mt-5 rounded-2xl border border-sand bg-white shadow-sm">
        <DataTable columns={columns} rows={data.rows} loading={loading} emptyText="No activity found." />
      </section>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm">
        <p>{data.total} {data.total === 1 ? "entry" : "entries"}</p>
        <div className="flex items-center gap-3">
          <button
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page <= 1 || loading}
            className="flex items-center gap-1 rounded-xl border border-sand bg-white shadow-sm px-3 py-1.5 hover:bg-cream disabled:opacity-50"
          >
            <ChevronLeft size={16} /> Previous
          </button>
          <span>Page {data.page} of {data.pages}</span>
          <button
            onClick={() => setPage((p) => Math.min(data.pages, p + 1))}
            disabled={page >= data.pages || loading}
            className="flex items-center gap-1 rounded-xl border border-sand bg-white shadow-sm px-3 py-1.5 hover:bg-cream disabled:opacity-50"
          >
            Next <ChevronRight size={16} />
          </button>
        </div>
      </div>
    </div>
  );
}