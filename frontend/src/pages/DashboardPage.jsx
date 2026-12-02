import { useEffect, useState } from "react";
import {
  CalendarDays, Clock, MapPin, Users, Music, Check, X, Hourglass, UserCheck,
} from "lucide-react";
import api from "../services/api";
import { useAuth } from "../context/AuthContext";
import FormModal, { Field, inputClass } from "../components/FormModal";

const TINTS = {
  olive: "bg-[#E3E6D3] text-[#4F5D2F]",
  amber: "bg-[#F3E3C3] text-[#8A5A12]",
  slate: "bg-[#DCE4EC] text-slate",
  sand: "bg-sand text-ironside",
};

function formatDate(d) {
  return new Date(`${d}T00:00:00`).toLocaleDateString(undefined, {
    weekday: "long", year: "numeric", month: "long", day: "numeric",
  });
}

function formatTime(t) {
  if (!t) return "";
  const [h, m] = t.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h >= 12 ? "PM" : "AM"}`;
}

function countdown(dateStr) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const days = Math.round((new Date(`${dateStr}T00:00:00`) - today) / 86400000);
  if (days <= 0) return "Today";
  if (days === 1) return "Tomorrow";
  return `In ${days} days`;
}

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

function StatCard({ icon: Icon, label, value, hint, tint }) {
  return (
    <div className="flex items-center gap-4 rounded-2xl border border-sand bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
      <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${tint}`}>
        <Icon size={22} />
      </span>
      <div className="min-w-0">
        <p className="text-sm">{label}</p>
        <p className="text-3xl font-bold leading-tight text-ironside">{value}</p>
        {hint && <p className="text-xs">{hint}</p>}
      </div>
    </div>
  );
}

function InfoTile({ icon: Icon, label, value, sub }) {
  return (
    <div className="flex items-start gap-3 rounded-2xl bg-white/10 p-4 backdrop-blur-sm">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15">
        <Icon size={20} />
      </span>
      <div className="min-w-0">
        <p className="text-xs uppercase tracking-wide text-cream/70">{label}</p>
        <p className="font-semibold leading-snug">{value}</p>
        {sub && <p className="text-sm text-cream/80">{sub}</p>}
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const [modalOpen, setModalOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [modalError, setModalError] = useState("");
  const [actionError, setActionError] = useState("");

  function load() {
    api.get("/dashboard/next-rehearsal")
      .then((res) => setData(res.data))
      .catch(() => setLoadError("Unable to load the next rehearsal."))
      .finally(() => setLoading(false));
  }

  useEffect(load, []);

  async function sendRsvp(status, reasonText = "") {
    setActionError("");
    setModalError("");
    setSubmitting(true);
    try {
      await api.post("/dashboard/rsvp", {
        rehearsal_id: data.rehearsal.id,
        rsvp_status: status,
        reason: reasonText,
      });
      setModalOpen(false);
      setReason("");
      load();
    } catch (err) {
      const message = err.response?.data?.message || "Unable to save your response";
      if (status === "Not Attending") setModalError(message);
      else setActionError(message);
    } finally {
      setSubmitting(false);
    }
  }

  function openCantAttend() {
    setReason(data.my_rsvp?.rsvp_status === "Not Attending" ? data.my_rsvp.rsvp_reason || "" : "");
    setModalError("");
    setModalOpen(true);
  }

  if (loading) return <p>Loading...</p>;
  if (loadError) return <p className="text-red-700">{loadError}</p>;

  const isStaff = ["admin", "officer", "secretary"].includes(user.role);
  const firstName = user.full_name.split(" ")[0];

  const hero = (children) => (
    <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-ironside to-[#463f33] p-6 text-cream shadow-lg sm:p-8">
      <div className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-white/5" />
      <div className="pointer-events-none absolute -bottom-24 right-24 h-56 w-56 rounded-full bg-tan/20" />
      <div className="relative">
        <p className="text-sm text-cream/80">{greeting()},</p>
        <h1 className="text-3xl font-bold sm:text-4xl">{firstName}</h1>
        {children}
      </div>
    </section>
  );

  // No upcoming rehearsal
  if (!data.rehearsal) {
    return (
      <div className="space-y-6">
        {hero(
          <div className="mt-6 rounded-2xl bg-white/10 p-5">
            <p className="text-lg font-semibold">No upcoming rehearsal</p>
            <p className="mt-1 text-sm text-cream/80">An officer has not scheduled the next rehearsal yet.</p>
          </div>
        )}
        {isStaff && (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard icon={Users} label="Active members" value={data.total_members} tint={TINTS.sand} />
          </div>
        )}
      </div>
    );
  }

  const { rehearsal, pieces, attending, late, not_attending, pending, total_members, my_rsvp } = data;
  const status = my_rsvp?.rsvp_status;

  // Stacked response bar
  const onTime = Math.max(0, attending - late);
  const pct = (n) => (total_members ? (n / total_members) * 100 : 0);
  const segments = [
    { label: "On time", value: onTime, color: "bg-[#6F7F3E]" },
    { label: "Late", value: late, color: "bg-[#C98A1E]" },
    { label: "Not attending", value: not_attending, color: "bg-[#8B3A2B]" },
    { label: "Pending", value: pending, color: "bg-sand" },
  ];

  const statusPill = {
    Attending: { text: "You are attending", cls: "bg-[#E3E6D3] text-[#4F5D2F]" },
    Late: { text: "You will be late", cls: "bg-[#F3E3C3] text-[#8A5A12]" },
    "Not Attending": { text: "You can't attend", cls: "bg-[#F0DAD3] text-[#8B3A2B]" },
  }[status] || { text: "Awaiting your response", cls: "bg-white/20 text-cream" };

  const choiceClass = (selected, c) =>
    `flex flex-1 flex-col items-center justify-center gap-1.5 rounded-xl px-3 py-4 text-sm font-semibold transition disabled:opacity-50 ${
      selected ? `${c.fill} text-white shadow-md` : `border ${c.border} ${c.text} hover:bg-cream`
    }`;
  const slate = { fill: "bg-slate", border: "border-slate", text: "text-slate" };
  const amber = { fill: "bg-[#8A5A12]", border: "border-[#8A5A12]", text: "text-[#8A5A12]" };
  const brick = { fill: "bg-[#8B3A2B]", border: "border-[#8B3A2B]", text: "text-[#8B3A2B]" };

  return (
    <div className="space-y-6">
      {hero(
        <>
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <span className="rounded-full bg-gold px-3 py-1 text-xs font-bold uppercase tracking-wide text-bark">
            </span>
            <span className="rounded-full bg-white/15 px-3 py-1 text-sm font-medium">
              {countdown(rehearsal.rehearsal_date)}
            </span>
            <span className={`rounded-full px-3 py-1 text-sm font-medium ${statusPill.cls}`}>
              {statusPill.text}
            </span>
          </div>

          <h2 className="mt-3 text-2xl font-bold sm:text-3xl">{rehearsal.title}</h2>

          <div className="mt-5 grid gap-3 md:grid-cols-3">
            <InfoTile icon={CalendarDays} label="Date" value={formatDate(rehearsal.rehearsal_date)} />
            <InfoTile
              icon={Clock}
              label="Time"
              value={formatTime(rehearsal.start_time)}
              sub={rehearsal.end_time ? `until ${formatTime(rehearsal.end_time)}` : null}
            />
            <InfoTile icon={MapPin} label="Venue" value={rehearsal.venue || "To be announced"} />
          </div>

          {rehearsal.notes && (
            <p className="mt-4 text-sm text-cream/85">Note: {rehearsal.notes}</p>
          )}
        </>
      )}

      <div className={`grid gap-4 sm:grid-cols-2 ${isStaff ? "xl:grid-cols-4" : "xl:grid-cols-2"}`}>
        {isStaff && (
          <StatCard icon={Users} label="Active members" value={total_members} tint={TINTS.sand} />
        )}
        <StatCard
          icon={UserCheck}
          label="Members attending"
          value={attending}
          hint={`of ${total_members} (includes late)`}
          tint={TINTS.olive}
        />
        {isStaff && (
          <>
            <StatCard icon={Hourglass} label="Pending response" value={pending} hint="have not responded yet" tint={TINTS.slate} />
            <StatCard icon={Clock} label="Going to be late" value={late} hint="for this rehearsal" tint={TINTS.amber} />
          </>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        <section className="rounded-2xl border border-sand bg-white p-6 shadow-sm lg:col-span-3">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-lg font-bold text-ironside">
              <Music size={20} /> Repertoire for this rehearsal
            </h2>
            <span className="rounded-full bg-sand px-3 py-1 text-xs font-medium">
              {pieces.length} {pieces.length === 1 ? "piece" : "pieces"}
            </span>
          </div>

          {pieces.length === 0 ? (
            <p className="mt-4 text-sm">No pieces assigned yet.</p>
          ) : (
            <ol className="mt-4 space-y-2">
              {pieces.map((p, i) => (
                <li key={p.id} className="flex items-center gap-4 rounded-xl bg-cream/60 px-4 py-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-ironside text-sm font-bold text-cream">
                    {i + 1}
                  </span>
                  <div className="min-w-0">
                    <p className="font-semibold text-ironside">{p.title}</p>
                    <p className="text-xs">{[p.composer, p.voicing].filter(Boolean).join(" · ") || "—"}</p>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>

        <div className="space-y-6 lg:col-span-2">
          <section className="rounded-2xl border border-sand bg-white p-6 shadow-sm">
            <h2 className="text-lg font-bold text-ironside">Your response</h2>
            <p className="mt-1 text-sm">
              {status ? "You can change your answer until the rehearsal starts." : "Let the secretary know if you can come."}
            </p>

            <div className="mt-4 flex gap-3">
              <button onClick={() => sendRsvp("Attending")} disabled={submitting} className={choiceClass(status === "Attending", slate)}>
                <Check size={20} /> Can attend
              </button>
              <button onClick={() => sendRsvp("Late")} disabled={submitting} className={choiceClass(status === "Late", amber)}>
                <Clock size={20} /> Will be late
              </button>
              <button onClick={openCantAttend} disabled={submitting} className={choiceClass(status === "Not Attending", brick)}>
                <X size={20} /> Can't attend
              </button>
            </div>

            {actionError && <p className="mt-3 text-sm text-red-700">{actionError}</p>}
            {status === "Late" && <p className="mt-3 rounded-lg bg-cream px-3 py-2 text-sm">You are marked as attending, but running late.</p>}
            {status === "Attending" && <p className="mt-3 rounded-lg bg-cream px-3 py-2 text-sm">You are marked as attending.</p>}
            {status === "Not Attending" && (
              <p className="mt-3 rounded-lg bg-cream px-3 py-2 text-sm">Not attending. Reason: {my_rsvp.rsvp_reason}</p>
            )}
          </section>

          <section className="rounded-2xl border border-sand bg-white p-6 shadow-sm">
            <h2 className="text-lg font-bold text-ironside">Rehearsal responses</h2>
            <div className="mt-4 flex h-4 overflow-hidden rounded-full bg-sand">
              {segments.map((s) =>
                s.value > 0 ? (
                  <div key={s.label} className={s.color} style={{ width: `${pct(s.value)}%` }} title={`${s.label}: ${s.value}`} />
                ) : null
              )}
            </div>
            <ul className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
              {segments.map((s) => (
                <li key={s.label} className="flex items-center gap-2">
                  <span className={`h-3 w-3 rounded-full ${s.color} ${s.label === "Pending" ? "ring-1 ring-ink/20" : ""}`} />
                  {s.label}: <strong>{s.value}</strong>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>

      <FormModal
        open={modalOpen}
        title="Can't attend"
        onClose={() => setModalOpen(false)}
        onSubmit={() => sendRsvp("Not Attending", reason)}
        submitting={submitting}
        error={modalError}
      >
        <Field label="Please state your reason">
          <textarea rows={3} maxLength={255} className={inputClass} value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
      </FormModal>
    </div>
  );
}