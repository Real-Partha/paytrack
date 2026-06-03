import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import {
  LayoutDashboard, CreditCard, Users, Wallet,
  BarChart3, Tag, ChevronRight, Zap, Plane, LogOut,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useAuth } from "@/lib/auth";

const NAV = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard, gradient: "from-purple-500 to-violet-600" },
  { href: "/payments", label: "Payments", icon: CreditCard, gradient: "from-pink-500 to-rose-600" },
  { href: "/trips", label: "Trips", icon: Plane, gradient: "from-cyan-500 to-blue-600" },
  { href: "/people", label: "People", icon: Users, gradient: "from-teal-500 to-emerald-600" },
  { href: "/payment-methods", label: "Pay Methods", icon: Wallet, gradient: "from-emerald-500 to-teal-600" },
  { href: "/analytics", label: "Analytics", icon: BarChart3, gradient: "from-orange-500 to-amber-600" },
  { href: "/categories", label: "Categories", icon: Tag, gradient: "from-fuchsia-500 to-purple-600" },
];

function UserAvatar({ user }: { user: { display_name: string; avatar_url: string | null; avatar_color: string } }) {
  if (user.avatar_url) {
    return (
      <img
        src={user.avatar_url}
        alt={user.display_name}
        className="w-8 h-8 rounded-full object-cover"
        referrerPolicy="no-referrer"
      />
    );
  }
  const initials = user.display_name.split(" ").map((w) => w[0]).join("").slice(0, 2).toUpperCase();
  return (
    <div
      className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold text-white"
      style={{ backgroundColor: user.avatar_color }}
    >
      {initials}
    </div>
  );
}

export default function Sidebar() {
  const { pathname } = useLocation();
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  function handleLogout() {
    logout();
    navigate("/login", { replace: true });
  }

  return (
    <aside className="hidden lg:flex flex-col w-64 min-h-screen bg-bg-secondary border-r border-bg-border fixed left-0 top-0 z-40">
      {/* Logo */}
      <div className="px-6 py-6 border-b border-bg-border">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-purple-500 to-pink-600 flex items-center justify-center shadow-glow-sm">
            <Zap size={18} className="text-white" />
          </div>
          <div>
            <p className="font-bold text-white text-sm leading-tight">PayTrack</p>
            <p className="text-[10px] text-purple-400 font-medium tracking-wider uppercase">Assistant</p>
          </div>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        {NAV.map(({ href, label, icon: Icon, gradient }) => {
          const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
          return (
            <Link
              key={href}
              to={href}
              className={cn(
                "group flex items-center gap-3 px-3 py-2.5 rounded-xl transition-all duration-200",
                active
                  ? "nav-active text-white"
                  : "text-gray-400 hover:text-white hover:bg-bg-hover"
              )}
            >
              <div
                className={cn(
                  "w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 transition-all duration-200",
                  active
                    ? `bg-gradient-to-br ${gradient} shadow-glow-sm`
                    : "bg-bg-hover group-hover:bg-bg-card"
                )}
              >
                <Icon size={16} className={active ? "text-white" : "text-gray-400 group-hover:text-white"} />
              </div>
              <span className="text-sm font-medium flex-1">{label}</span>
              {active && <ChevronRight size={14} className="text-purple-400" />}
            </Link>
          );
        })}
      </nav>

      {/* User footer */}
      {user && (
        <div className="px-4 py-4 border-t border-bg-border">
          <div className="flex items-center gap-2 group">
            <NavLink
              to="/profile"
              className="flex items-center gap-3 flex-1 min-w-0 px-2 py-2 rounded-xl hover:bg-bg-hover transition-colors"
            >
              <UserAvatar user={user} />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-white truncate leading-tight">{user.display_name}</p>
                <p className="text-[11px] text-gray-500 truncate">@{user.username}</p>
              </div>
            </NavLink>
            <button
              onClick={handleLogout}
              title="Sign out"
              className="opacity-0 group-hover:opacity-100 transition-opacity p-1.5 rounded-lg hover:bg-red-500/20 text-gray-500 hover:text-red-400 flex-shrink-0"
            >
              <LogOut size={14} />
            </button>
          </div>
        </div>
      )}
    </aside>
  );
}
