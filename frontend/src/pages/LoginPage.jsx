import { useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { CalendarDays, ClipboardCheck, Music, Package, Mail, Lock, Eye, EyeOff } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import logo from "../assets/choirdesk-logo.png";
import logoLight from "../assets/choirdesk-logo-light.png";

const features = [
  { icon: CalendarDays, text: "Rehearsal schedules and weekly announcements" },
  { icon: ClipboardCheck, text: "Attendance tracking, from RSVP to final record" },
  { icon: Music, text: "Music repertoire with sheet music links" },
  { icon: Package, text: "Costume and equipment inventory" },
];

export default function LoginPage() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (user) return <Navigate to={user.needs_terms ? "/terms" : "/dashboard"} replace />;

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const loggedIn = await login(email, password);
      navigate(loggedIn.needs_terms ? "/terms" : "/dashboard");
    } catch (err) {
      setError(err.response?.data?.message || "Unable to sign in");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-cream p-4 sm:p-8">
      {/* Soft background shapes */}
      <div className="pointer-events-none absolute -left-32 -top-32 h-96 w-96 rounded-full bg-sand opacity-70" />
      <div className="pointer-events-none absolute -bottom-40 -right-24 h-[28rem] w-[28rem] rounded-full bg-tan/25" />
      <div className="pointer-events-none absolute bottom-16 left-10 hidden h-24 w-24 rounded-full bg-slate/10 lg:block" />
      <div className="pointer-events-none absolute right-20 top-16 hidden h-16 w-16 rounded-full bg-ironside/10 lg:block" />

      <div className="relative z-10 w-full max-w-5xl">
        {/* Floating card */}
        <div className="grid overflow-hidden rounded-3xl bg-white shadow-[0_35px_90px_-20px_rgba(61,52,36,0.5)] ring-1 ring-sand lg:grid-cols-2">
          {/* Brand panel (desktop) */}
          <section className="relative hidden flex-col justify-between overflow-hidden bg-ironside p-10 text-cream lg:flex xl:p-12">
            <div className="pointer-events-none absolute -right-20 -top-20 h-64 w-64 rounded-full bg-white/5" />
            <div className="pointer-events-none absolute -bottom-24 -left-16 h-72 w-72 rounded-full bg-tan/20" />

            <div className="relative">
              <img src={logoLight} alt="ChoirDesk" className="h-auto w-full max-w-sm" />
              <h2 className="mt-6 text-3xl font-bold leading-tight xl:text-4xl">
                Everything your chorale needs, in one place.
              </h2>
              <p className="mt-4 text-base leading-7 text-cream/80">
                A web-based chorale organization and resource management system for rehearsals, attendance, repertoire, and inventory.
              </p>
            </div>

            <ul className="relative mt-8 space-y-3">
              {features.map(({ icon: Icon, text }) => (
                <li key={text} className="flex items-center gap-3 text-sm text-cream/90">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/10">
                    <Icon size={18} />
                  </span>
                  {text}
                </li>
              ))}
            </ul>
          </section>

          {/* Sign-in form */}
          <section className="flex flex-col justify-center p-8 sm:p-12">
            {/* Logo + bio (mobile and tablet) */}
            <div className="mb-8 text-center lg:hidden">
              <img src={logo} alt="ChoirDesk" className="mx-auto h-28 w-auto" />
              <p className="mt-3 text-base font-medium text-ironside">
                Chorale organization and resource management
              </p>
            </div>

            <h1 className="text-3xl font-bold text-ironside">Welcome back</h1>
            <p className="mt-2 text-sm">Sign in with the account your officers created for you.</p>

            <form onSubmit={handleSubmit} className="mt-8">
              <label htmlFor="email" className="block text-sm font-medium">Email</label>
              <div className="relative mt-1.5">
                <Mail size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink/50" />
                <input
                  id="email"
                  type="email"
                  autoComplete="username"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-xl border border-sand bg-cream/50 py-3 pl-11 pr-4 outline-none transition focus:border-slate focus:bg-white focus:ring-2 focus:ring-slate/20"
                />
              </div>

              <label htmlFor="password" className="mt-5 block text-sm font-medium">Password</label>
              <div className="relative mt-1.5">
                <Lock size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink/50" />
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-xl border border-sand bg-cream/50 py-3 pl-11 pr-12 outline-none transition focus:border-slate focus:bg-white focus:ring-2 focus:ring-slate/20"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded p-1 text-ink/60 hover:text-ink"
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>

              {error && (
                <p className="mt-4 rounded-lg bg-[#F0DAD3] px-4 py-2.5 text-sm text-[#8B3A2B]">{error}</p>
              )}

              <button
                type="submit"
                disabled={submitting || !email || !password}
                className="mt-7 w-full rounded-xl bg-slate px-5 py-3.5 text-base font-semibold text-white shadow-lg shadow-slate/30 transition hover:-translate-y-0.5 hover:opacity-95 disabled:translate-y-0 disabled:opacity-50 disabled:shadow-none"
              >
                {submitting ? "Signing in..." : "Sign In"}
              </button>
            </form>

            <p className="mt-6 text-center text-xs">
              Members only. Forgot your password? Ask an officer or admin to reset it.
            </p>
          </section>
        </div>
      </div>
    </main>
  );
}