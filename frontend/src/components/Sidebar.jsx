import { NavLink } from "react-router-dom";
import logo from "../assets/choirdesk-logo-light.png";
import {
  LayoutDashboard, Users, CalendarDays, Music, ClipboardCheck,
  Package, ScrollText, CalendarCheck, BarChart3,
} from "lucide-react";

const links = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard, roles: ["admin", "officer", "secretary", "librarian", "custodian", "member"] },
  { to: "/my-schedule", label: "My Schedule", icon: CalendarCheck, roles: ["admin", "officer", "secretary", "librarian", "custodian", "member"] },
  { to: "/rehearsals", label: "Rehearsals", icon: CalendarDays, roles: ["admin", "officer", "secretary"] },
  { to: "/attendance", label: "Attendance", icon: ClipboardCheck, roles: ["admin", "secretary"] },
  { to: "/repertoire", label: "Repertoire", icon: Music, roles: ["admin", "officer", "secretary", "librarian", "custodian", "member"] },
  { to: "/members", label: "Members", icon: Users, roles: ["admin", "officer"] },
  { to: "/inventory", label: "Inventory", icon: Package, roles: ["admin", "officer", "custodian"] },
  { to: "/reports", label: "Reports", icon: BarChart3, roles: ["admin", "officer", "secretary"] },
  { to: "/logs", label: "Activity Logs", icon: ScrollText, roles: ["admin"] },
];

export function NavLinks({ role, onNavigate }) {
  return (
    <nav className="flex flex-1 flex-col gap-1 overflow-y-auto px-3">
      {links
        .filter((link) => link.roles.includes(role))
        .map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            onClick={onNavigate}
            className={({ isActive }) =>
              `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition ${
                isActive ? "bg-gold font-semibold text-bark" : "hover:bg-white/10"
              }`
            }
          >
            <Icon size={19} />
            {label}
          </NavLink>
        ))}
    </nav>
  );
}

// Desktop sidebar (hidden on phones; the drawer in AppLayout replaces it there)
export default function Sidebar({ role }) {
  return (
    <aside className="hidden w-60 shrink-0 flex-col bg-ironside text-cream md:flex">
      <div className="px-4 py-5">
      <div className="px-5 py-6">
        <img src={logo} alt="ChoirDesk" className="h-auto w-full" />
      </div>
    </div>
      <NavLinks role={role} />
    </aside>
  );
}