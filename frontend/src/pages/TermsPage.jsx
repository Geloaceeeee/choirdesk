import { useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

export default function TermsPage() {
  const { user, loading, acceptTerms, logout } = useAuth();
  const navigate = useNavigate();
  const [agreed, setAgreed] = useState(false);
  const [error, setError] = useState("");

  if (loading) return <p className="p-8">Loading...</p>;
  if (!user) return <Navigate to="/login" replace />;
  if (!user.needs_terms) return <Navigate to="/dashboard" replace />;

  async function handleAccept() {
    try {
      await acceptTerms();
      navigate("/dashboard");
    } catch {
      setError("Unable to save your agreement. Please try again.");
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-cream p-6">
      <div className="w-full max-w-2xl rounded-2xl border border-sand bg-white p-8 shadow-sm">
        <h1 className="text-2xl font-bold text-ironside">Terms and Conditions</h1>

        <div className="mt-5 h-64 space-y-3 overflow-y-auto rounded-lg border border-sand bg-cream p-4 text-sm leading-6">
          <p>1. Use ChoirDesk only for official chorale activities.</p>
          <p>2. Keep your login credentials private and do not share your account.</p>
          <p>3. Member information, attendance records and inventory data are confidential.</p>
          <p>4. System activities are logged for accountability and security.</p>
          <p>5. Report any misuse or unauthorized access to an administrator.</p>
        </div>

        <label className="mt-5 flex items-center gap-3 text-sm">
          <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
          I have read and agree to the Terms and Conditions.
        </label>

        {error && <p className="mt-3 text-sm text-red-700">{error}</p>}

        <div className="mt-6 flex gap-3">
          <button
            onClick={handleAccept}
            disabled={!agreed}
            className="rounded-lg bg-slate px-6 py-2.5 font-semibold text-white hover:opacity-90 disabled:opacity-50"
          >
            Accept and Continue
          </button>
          <button onClick={logout} className="rounded-lg border border-sand px-6 py-2.5">
            Decline
          </button>
        </div>
      </div>
    </main>
  );
}