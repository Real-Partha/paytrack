import { Link, useLocation } from "react-router-dom";
import {
  LayoutDashboard, CreditCard, Users, Wallet,
  BarChart3, Tag, ChevronRight, Zap, Plane,
} from "lucide-react";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard, gradient: "from-purple-500 to-violet-600" },
  { href: "/payments", label: "Payments", icon: CreditCard, gradient: "from-pink-500 to-rose-600" },
  { href: "/trips", label: "Trips", icon: Plane, gradient: "from-cyan-500 to-blue-600" },
  { href: "/people", label: "People", icon: Users, gradient: "from-teal-500 to-emerald-600" },
  { href: "/payment-methods", label: "Pay Methods", icon: Wallet, gradient: "from-emerald-500 to-teal-600" },
  { href: "/analytics", label: "Analytics", icon: BarChart3, gradient: "from-orange-500 to-amber-600" },
  { href: "/categories", label: "Categories", icon: Tag, gradient: "from-fuchsia-500 to-purple-600" },
];

export default function Sidebar() {
  const { pathname } = useLocation();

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

      {/* Footer */}
      <div className="px-6 py-4 border-t border-bg-border">
        <p className="text-xs text-gray-600">v1.0 · Local</p>
      </div>
    </aside>
  );
}
