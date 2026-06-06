import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  LayoutDashboard, CreditCard, Users, BarChart3, UserCircle,
  MoreHorizontal, Wallet, Tag, X, LogOut, Plane,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useAuth } from "@/lib/auth";

const PRIMARY_NAV = [
  { href: "/", label: "Home", icon: LayoutDashboard },
  { href: "/payments", label: "Payments", icon: CreditCard },
  { href: "/people", label: "People", icon: Users },
  { href: "/trips", label: "Trips", icon: Plane },
  { href: "/profile", label: "Profile", icon: UserCircle, isProfile: true },
];

const MORE_NAV = [
  { href: "/analytics", label: "Analytics", icon: BarChart3 },
  { href: "/payment-methods", label: "Pay Methods", icon: Wallet },
  { href: "/categories", label: "Categories", icon: Tag },
];

function UserAvatarSmall({
  user,
  size = 20,
}: {
  user: { display_name: string; avatar_url: string | null; avatar_color: string };
  size?: number;
}) {
  if (user.avatar_url) {
    return (
      <img
        src={user.avatar_url}
        alt={user.display_name}
        className="rounded-full object-cover"
        style={{ width: size, height: size }}
        referrerPolicy="no-referrer"
      />
    );
  }
  const initials = user.display_name
    .split(" ")
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  return (
    <div
      className="rounded-full flex items-center justify-center font-bold text-white flex-shrink-0"
      style={{ width: size, height: size, backgroundColor: user.avatar_color, fontSize: size * 0.38 }}
    >
      {initials}
    </div>
  );
}

export default function MobileNav() {
  const { pathname } = useLocation();
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [moreOpen, setMoreOpen] = useState(false);

  const moreActive = MORE_NAV.some(({ href }) => pathname.startsWith(href));

  function handleLogout() {
    logout();
    setMoreOpen(false);
    navigate("/login", { replace: true });
  }

  return (
    <>
      {/* Backdrop */}
      {moreOpen && (
        <div
          className="lg:hidden fixed inset-0 z-40 bg-black/50 backdrop-blur-sm"
          onClick={() => setMoreOpen(false)}
        />
      )}

      {/* More drawer */}
      <div
        className={cn(
          "lg:hidden fixed bottom-16 left-0 right-0 z-50 bg-bg-secondary border-t border-bg-border rounded-t-2xl transition-transform duration-300",
          moreOpen ? "translate-y-0" : "translate-y-full"
        )}
      >
        <div className="flex items-center justify-between px-5 pt-4 pb-2">
          <span className="text-xs font-semibold text-gray-400 uppercase tracking-widest">More</span>
          <button onClick={() => setMoreOpen(false)} className="text-gray-400 hover:text-white p-1">
            <X size={18} />
          </button>
        </div>
        <div className="grid grid-cols-2 gap-3 px-4 pb-4 pt-2">
          {MORE_NAV.map(({ href, label, icon: Icon }) => {
            const active = pathname.startsWith(href);
            return (
              <Link
                key={href}
                to={href}
                onClick={() => setMoreOpen(false)}
                className={cn(
                  "flex items-center gap-3 px-4 py-3 rounded-xl border transition-colors",
                  active
                    ? "bg-purple-500/20 border-purple-500/30 text-purple-400"
                    : "bg-bg-card border-bg-border text-gray-400 hover:text-white hover:border-gray-600"
                )}
              >
                <Icon size={20} />
                <span className="text-sm font-medium">{label}</span>
              </Link>
            );
          })}
        </div>

        {/* User + logout row in drawer */}
        {user && (
          <div className="px-4 pb-5 border-t border-bg-border pt-3">
            <div className="flex items-center gap-3 px-4 py-3 rounded-xl bg-bg-card border border-bg-border">
              <UserAvatarSmall user={user} size={36} />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-white truncate">{user.display_name}</p>
                <p className="text-[11px] text-gray-500 truncate">@{user.username}</p>
              </div>
              <button
                onClick={handleLogout}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-gray-400 hover:text-red-400 hover:bg-red-500/10 transition-colors text-xs font-medium flex-shrink-0"
              >
                <LogOut size={13} />
                Sign out
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Bottom bar */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-50 bg-bg-secondary border-t border-bg-border">
        <div className="flex">
          {PRIMARY_NAV.map(({ href, label, icon: Icon, isProfile }) => {
            const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
            return (
              <Link
                key={href}
                to={href}
                className={cn(
                  "flex-1 flex flex-col items-center gap-1 py-3 transition-colors",
                  active ? "text-purple-400" : "text-gray-500"
                )}
              >
                {isProfile && user ? (
                  <div className={cn(
                    "rounded-full overflow-hidden transition-all",
                    active ? "ring-2 ring-purple-400 ring-offset-1 ring-offset-bg-secondary" : ""
                  )}>
                    <UserAvatarSmall user={user} size={22} />
                  </div>
                ) : (
                  <Icon size={20} />
                )}
                <span className="text-[10px] font-medium">{label}</span>
              </Link>
            );
          })}

          {/* More button */}
          <button
            onClick={() => setMoreOpen((o) => !o)}
            className={cn(
              "flex-1 flex flex-col items-center gap-1 py-3 transition-colors",
              moreActive || moreOpen ? "text-purple-400" : "text-gray-500"
            )}
          >
            <MoreHorizontal size={20} />
            <span className="text-[10px] font-medium">More</span>
          </button>
        </div>
      </nav>
    </>
  );
}
