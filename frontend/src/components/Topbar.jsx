import { Link } from "react-router-dom";
import { LogOut, Menu, Pencil } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { roleLabel } from "../utils/roles";

function initials(name) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join("");
}

export default function Topbar({ onMenuClick }) {
  const { user, logout } = useAuth();

  return (
    <header className="flex items-center justify-between gap-3 border-b border-sand bg-white px-4 py-3 sm:px-6">
      <div className="flex min-w-0 items-center gap-3">
        <button
          onClick={onMenuClick}
          aria-label="Open menu"
          className="rounded-lg border border-sand p-2 hover:bg-cream md:hidden"
        >
          <Menu size={20} />
        </button>

        <Link
          to="/profile"
          title="Edit your profile"
          className="group flex min-w-0 items-center gap-3 rounded-full border border-sand bg-cream/60 py-1.5 pl-1.5 pr-4 transition hover:border-slate hover:bg-white hover:shadow-md focus:outline-none focus:ring-2 focus:ring-slate/30"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-slate text-sm font-bold text-white">
            {initials(user.full_name)}
          </span>
          <span className="min-w-0 text-left leading-tight">
            <span className="block truncate font-semibold text-ironside group-hover:text-slate">
              {user.full_name}
            </span>
            <span className="flex items-center gap-1 text-xs text-ink">
               {roleLabel(user.role)}
              <span className="hidden items-center gap-1 text-slate sm:inline-flex">
                <span aria-hidden="true">·</span>
                <Pencil size={11} /> Edit profile
              </span>
            </span>
          </span>
        </Link>
      </div>

      <button
        onClick={logout}
        aria-label="Log out"
        className="flex shrink-0 items-center gap-2 rounded-lg border border-sand px-3 py-2 text-sm hover:bg-cream sm:px-4"
      >
        <LogOut size={17} />
        <span className="hidden sm:inline">Log out</span>
      </button>
    </header>
  );
}