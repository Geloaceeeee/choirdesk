import { useEffect, useState } from "react";
import api from "../services/api";
import { useAuth } from "../context/AuthContext";
import { Field, inputClass } from "../components/FormModal";
import { UserRound } from "lucide-react";
import PageHeader from "../components/PageHeader";
import { roleLabel } from "../utils/roles";

function Message({ msg }) {
  if (!msg.text) return null;
  return (
    <p className={`mt-3 text-sm ${msg.type === "error" ? "text-red-700" : "text-[#4F5D2F]"}`}>{msg.text}</p>
  );
}

export default function ProfilePage() {
  const { updateUser } = useAuth();
  const [profile, setProfile] = useState(null);
  const [form, setForm] = useState({ full_name: "", contact_number: "" });
  const [profileMsg, setProfileMsg] = useState({ type: "", text: "" });
  const [savingProfile, setSavingProfile] = useState(false);

  const [pw, setPw] = useState({ current: "", next: "", confirm: "" });
  const [pwMsg, setPwMsg] = useState({ type: "", text: "" });
  const [savingPw, setSavingPw] = useState(false);

  useEffect(() => {
    api.get("/auth/profile")
      .then((res) => {
        setProfile(res.data);
        setForm({ full_name: res.data.full_name, contact_number: res.data.contact_number || "" });
      })
      .catch(() => setProfileMsg({ type: "error", text: "Unable to load your profile" }));
  }, []);

  async function saveProfile() {
    setProfileMsg({ type: "", text: "" });
    setSavingProfile(true);
    try {
      const res = await api.put("/auth/profile", form);
      updateUser({ full_name: res.data.full_name });
      setProfileMsg({ type: "ok", text: "Profile updated." });
    } catch (err) {
      setProfileMsg({ type: "error", text: err.response?.data?.message || "Unable to save" });
    } finally {
      setSavingProfile(false);
    }
  }

  async function changePassword() {
    setPwMsg({ type: "", text: "" });
    if (pw.next !== pw.confirm) return setPwMsg({ type: "error", text: "The new passwords do not match" });
    setSavingPw(true);
    try {
      await api.post("/auth/change-password", { current_password: pw.current, new_password: pw.next });
      setPw({ current: "", next: "", confirm: "" });
      setPwMsg({ type: "ok", text: "Password changed." });
    } catch (err) {
      setPwMsg({ type: "error", text: err.response?.data?.message || "Unable to change password" });
    } finally {
      setSavingPw(false);
    }
  }

  if (!profile) return profileMsg.text ? <Message msg={profileMsg} /> : <p>Loading...</p>;

  return (
    <div className="mx-auto max-w-2xl">
            <PageHeader icon={UserRound} title="My Profile" subtitle="Update your details and change your password." />

      <section className="mt-6 rounded-2xl border border-sand bg-white shadow-sm p-6">
        <h2 className="text-lg font-bold text-ironside">Details</h2>
        <div className="mt-4 space-y-4">
          <Field label="Full name">
            <input className={inputClass} value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} />
          </Field>
          <Field label="Contact number">
            <input className={inputClass} value={form.contact_number} onChange={(e) => setForm({ ...form, contact_number: e.target.value })} />
          </Field>
          <Field label="Email">
            <input className={`${inputClass} bg-cream`} value={profile.email} disabled />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Role">
              <input className={`${inputClass} bg-cream`} value={roleLabel(profile.role)} disabled />
            </Field>
            <Field label="Voice section">
              <input className={`${inputClass} bg-cream`} value={profile.voice_section || "Not assigned"} disabled />
            </Field>
          </div>
          <p className="text-xs">To change your email, role, or voice section, ask an officer or admin.</p>
        </div>
        <button
          onClick={saveProfile}
          disabled={savingProfile}
          className="mt-5 rounded-lg bg-slate px-5 py-2.5 font-semibold text-white hover:opacity-90 disabled:opacity-50"
        >
          {savingProfile ? "Saving..." : "Save changes"}
        </button>
        <Message msg={profileMsg} />
      </section>

      <section className="mt-6 rounded-2xl border border-sand bg-white shadow-sm p-6">
        <h2 className="text-lg font-bold text-ironside">Change password</h2>
        <div className="mt-4 space-y-4">
          <Field label="Current password">
            <input type="password" className={inputClass} value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} />
          </Field>
          <Field label="New password (at least 8 characters)">
            <input type="password" className={inputClass} value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} />
          </Field>
          <Field label="Confirm new password">
            <input type="password" className={inputClass} value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} />
          </Field>
        </div>
        <button
          onClick={changePassword}
          disabled={savingPw || !pw.current || !pw.next}
          className="mt-5 rounded-lg bg-slate px-5 py-2.5 font-semibold text-white hover:opacity-90 disabled:opacity-50"
        >
          {savingPw ? "Changing..." : "Change password"}
        </button>
        <Message msg={pwMsg} />
      </section>
    </div>
  );
}