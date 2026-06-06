import { useEffect, useState, useMemo } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import {
  ArrowLeft, Plane, MapPin, Calendar, IndianRupee, Users,
  Plus, Trash2, CreditCard, Pencil, Check, X, Crown,
  Clock, UserCheck, UserX, Share2, ArrowRight,
  BarChart3, Receipt, Wallet, Shuffle, LogOut, Info, ChevronDown,
  AtSign, Loader2, ShieldCheck,
} from "lucide-react";
import GlassCard from "@/components/ui/GlassCard";
import Loader from "@/components/ui/Loader";
import Avatar from "@/components/ui/Avatar";
import Button from "@/components/ui/Button";
import Modal from "@/components/ui/Modal";
import Input from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Input";
import { tripsApi, paymentsApi, usersApi } from "@/lib/api";
import type { Trip, Payment, TripSettlements, MySpendBreakdown, MemberSpend, LinkedUser } from "@/lib/types";
import { formatCurrency, formatDate } from "@/lib/utils";
import toast from "react-hot-toast";
import { useForm } from "react-hook-form";

type Tab = "overview" | "members" | "expenses" | "settlements";

function formatDateRange(start?: string, end?: string) {
  if (!start && !end) return null;
  const fmt = (d: string) =>
    new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
  if (start && end) return `${fmt(start)} – ${fmt(end)}`;
  if (start) return `From ${fmt(start)}`;
  return `Until ${fmt(end!)}`;
}

interface EditForm {
  name: string;
  destination: string;
  description: string;
  start_date: string;
  end_date: string;
}

// ── Member status badge ────────────────────────────────────────────────────────
function InviteStatusBadge({ status }: { status: string }) {
  if (status === "pending")
    return (
      <span className="flex items-center gap-1 text-[10px] font-medium text-amber-400 bg-amber-500/10 border border-amber-500/20 px-1.5 py-0.5 rounded-full">
        <Clock size={9} /> Pending
      </span>
    );
  if (status === "rejected")
    return (
      <span className="flex items-center gap-1 text-[10px] font-medium text-red-400 bg-red-500/10 border border-red-500/20 px-1.5 py-0.5 rounded-full">
        <UserX size={9} /> Not accepted
      </span>
    );
  if (status === "accepted")
    return (
      <span className="flex items-center gap-1 text-[10px] font-medium text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-1.5 py-0.5 rounded-full">
        <UserCheck size={9} /> Accepted
      </span>
    );
  return null;
}

// ── Settlement arrow card ──────────────────────────────────────────────────────
function TransactionRow({ from, to, amount }: { from: string; to: string; amount: number }) {
  return (
    <div className="flex items-center gap-2 p-3 rounded-xl bg-bg-hover border border-bg-border">
      <div className="flex-1 min-w-0">
        <p className="text-xs font-semibold text-red-400 truncate">{from}</p>
        <p className="text-[10px] text-gray-600">pays</p>
      </div>
      <ArrowRight size={14} className="text-gray-600 flex-shrink-0" />
      <div className="flex-1 min-w-0 text-right">
        <p className="text-xs font-semibold text-emerald-400 truncate">{to}</p>
        <p className="text-sm font-bold text-white">{formatCurrency(amount)}</p>
      </div>
    </div>
  );
}

export default function TripDetail() {
  const { id } = useParams() as { id: string };
  const navigate = useNavigate();
  const [trip, setTrip] = useState<Trip | null>(null);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [settlements, setSettlements] = useState<TripSettlements | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<Tab>("expenses");
  const [editOpen, setEditOpen] = useState(false);
  const [membersOpen, setMembersOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [addingMember, setAddingMember] = useState(false);
  const [addMemberUsername, setAddMemberUsername] = useState("");
  const [addMemberSearchState, setAddMemberSearchState] = useState<"idle" | "searching" | "found" | "notfound">("idle");
  const [addMemberFoundUser, setAddMemberFoundUser] = useState<LinkedUser | null>(null);
  const addMemberDebounce = useState<ReturnType<typeof setTimeout> | null>(null);
  const [togglingSimplify, setTogglingSimplify] = useState(false);
  const [calcExpanded, setCalcExpanded] = useState(false);
  const [spendBreakdownOpen, setSpendBreakdownOpen] = useState(false);
  const [spendBreakdown, setSpendBreakdown] = useState<MySpendBreakdown | null>(null);
  const [loadingBreakdown, setLoadingBreakdown] = useState(false);
  const [memberSpend, setMemberSpend] = useState<MemberSpend | null>(null);
  const [loadingMemberSpend, setLoadingMemberSpend] = useState(false);
  const [collapsedDays, setCollapsedDays] = useState<Set<string>>(new Set());

  const { register, handleSubmit, reset, formState: { errors } } = useForm<EditForm>();

  const load = async () => {
    const tripId = Number(id);
    const [t, p, settle] = await Promise.all([
      tripsApi.get(tripId),
      paymentsApi.list({ trip_id: tripId, limit: 200 }),
      tripsApi.getSettlements(tripId).catch(() => null),
    ]);
    setTrip(t);
    setPayments(p);
    setSettlements(settle);
    setLoading(false);
  };

  useEffect(() => { load(); }, [id]);

  useEffect(() => {
    if (activeTab === "overview" && !memberSpend && !loadingMemberSpend) {
      setLoadingMemberSpend(true);
      tripsApi.getMemberSpend(Number(id))
        .then(setMemberSpend)
        .catch(() => {})
        .finally(() => setLoadingMemberSpend(false));
    }
  }, [activeTab]);

  function openEdit() {
    if (!trip) return;
    reset({
      name: trip.name,
      destination: trip.destination || "",
      description: trip.description || "",
      start_date: trip.start_date ? trip.start_date.slice(0, 10) : "",
      end_date: trip.end_date ? trip.end_date.slice(0, 10) : "",
    });
    setEditOpen(true);
  }

  async function onSaveEdit(data: EditForm) {
    setSaving(true);
    try {
      await tripsApi.update(Number(id), {
        name: data.name,
        destination: data.destination || undefined,
        description: data.description || undefined,
        start_date: data.start_date ? new Date(data.start_date).toISOString() : undefined,
        end_date: data.end_date ? new Date(data.end_date).toISOString() : undefined,
      });
      toast.success("Trip updated!");
      setEditOpen(false);
      load();
    } catch {
      toast.error("Failed to update trip");
    } finally {
      setSaving(false);
    }
  }

  async function deleteTrip() {
    if (!confirm(`Delete trip "${trip?.name}"? Payments will be kept but unlinked from this trip.`)) return;
    await tripsApi.delete(Number(id));
    toast.success("Trip deleted");
    navigate("/trips");
  }

  async function leaveTrip() {
    if (!confirm("Leave this trip? You will no longer see it.")) return;
    try {
      await tripsApi.leave(Number(id));
      toast.success("Left trip");
      navigate("/trips");
    } catch {
      toast.error("Failed to leave trip");
    }
  }

  function searchAddMemberUsername(val: string) {
    setAddMemberUsername(val);
    const clean = val.toLowerCase().replace(/^@/, "").trim();
    if (!clean || clean.length < 3) {
      setAddMemberSearchState("idle");
      setAddMemberFoundUser(null);
      return;
    }
    setAddMemberSearchState("searching");
    setAddMemberFoundUser(null);
    if (addMemberDebounce[0]) clearTimeout(addMemberDebounce[0]);
    const t = setTimeout(async () => {
      try {
        const user = await usersApi.lookupByUsername(clean);
        setAddMemberFoundUser(user);
        setAddMemberSearchState("found");
      } catch {
        setAddMemberSearchState("notfound");
        setAddMemberFoundUser(null);
      }
    }, 700);
    addMemberDebounce[0] = t;
  }

  async function addMember() {
    if (!addMemberFoundUser) return;
    setAddingMember(true);
    try {
      await tripsApi.addMember(Number(id), addMemberFoundUser.username);
      toast.success(`${addMemberFoundUser.display_name} added!`);
      setMembersOpen(false);
      setAddMemberUsername("");
      setAddMemberSearchState("idle");
      setAddMemberFoundUser(null);
      load();
    } catch (e: unknown) {
      const msg = (e as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      toast.error(msg || "Failed to add member");
    } finally {
      setAddingMember(false);
    }
  }

  async function removeMember(personId: number) {
    if (!confirm("Remove this member from the trip?")) return;
    await tripsApi.removeMember(Number(id), personId);
    toast.success("Member removed");
    load();
  }

  async function openSpendBreakdown() {
    setSpendBreakdownOpen(true);
    if (!spendBreakdown) {
      setLoadingBreakdown(true);
      try {
        const data = await tripsApi.getMySpendBreakdown(Number(id));
        setSpendBreakdown(data);
      } catch {
        toast.error("Failed to load spend breakdown");
      } finally {
        setLoadingBreakdown(false);
      }
    }
  }

  async function toggleSimplify() {
    if (!trip) return;
    setTogglingSimplify(true);
    try {
      const updated = await tripsApi.toggleSimplify(Number(id), !trip.simplify_splits);
      setTrip(updated);
      toast.success(updated.simplify_splits ? "Simplified splits enabled" : "Showing basic splits");
    } catch {
      toast.error("Failed to update split mode");
    } finally {
      setTogglingSimplify(false);
    }
  }

  // Must be above early returns — Rules of Hooks
  const paymentsByDay = useMemo(() => {
    const groups = new Map<string, { dateStr: string; dayNum: number | null; total: number; items: Payment[] }>();
    const sorted = [...payments].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
    for (const p of sorted) {
      const d = new Date(p.date);
      const dateKey = d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
      let dayNum: number | null = null;
      const startDate = trip?.start_date;
      if (startDate) {
        const start = new Date(startDate);
        start.setHours(0, 0, 0, 0);
        const pDay = new Date(d);
        pDay.setHours(0, 0, 0, 0);
        dayNum = Math.round((pDay.getTime() - start.getTime()) / 86400000) + 1;
      }
      if (!groups.has(dateKey)) groups.set(dateKey, { dateStr: dateKey, dayNum, total: 0, items: [] });
      const g = groups.get(dateKey)!;
      g.total += p.amount;
      g.items.push(p);
    }
    return Array.from(groups.values());
  }, [payments, trip?.start_date]);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <Loader />
      </div>
    );
  }
  if (!trip) return null;

  const dateRange = formatDateRange(trip.start_date, trip.end_date);

  // Category breakdown
  const categoryMap = new Map<string, { name: string; icon: string; color: string; total: number; count: number }>();
  for (const p of payments) {
    const key = p.category_name || "Uncategorized";
    const existing = categoryMap.get(key);
    if (existing) {
      existing.total += p.amount;
      existing.count += 1;
    } else {
      categoryMap.set(key, { name: key, icon: p.category_icon || "💰", color: p.category_color || "#6b7280", total: p.amount, count: 1 });
    }
  }
  const categoryBreakdown = Array.from(categoryMap.values()).sort((a, b) => b.total - a.total);


  const tabs: { key: Tab; label: string; icon: React.ReactNode }[] = [
    { key: "expenses", label: "Expenses", icon: <Receipt size={14} /> },
    { key: "settlements", label: "Settlements", icon: <Wallet size={14} /> },
    { key: "overview", label: "Analytics", icon: <BarChart3 size={14} /> },
    { key: "members", label: "People", icon: <Users size={14} /> },
  ];

  const showTransactions = trip.simplify_splits
    ? settlements?.simplified ?? []
    : settlements?.basic ?? [];

  return (
    <div className="p-4 lg:p-8 max-w-3xl mx-auto">
      {/* Header */}
      <div className="flex items-center gap-3 mb-6">
        <Link to="/trips">
          <button className="w-9 h-9 rounded-xl bg-bg-hover hover:bg-bg-card border border-bg-border flex items-center justify-center text-gray-400 hover:text-white transition-colors">
            <ArrowLeft size={16} />
          </button>
        </Link>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold text-white truncate">{trip.name}</h1>
            {trip.is_owner && <Crown size={15} className="text-amber-400 flex-shrink-0" />}
            {!trip.is_owner && <Share2 size={14} className="text-cyan-400 flex-shrink-0" />}
          </div>
          {trip.destination && (
            <p className="text-sm text-gray-400 flex items-center gap-1 mt-0.5">
              <MapPin size={11} /> {trip.destination}
              {!trip.is_owner && <span className="text-gray-600 ml-2">· by {trip.owner_name}</span>}
            </p>
          )}
        </div>
        <div className="flex gap-2">
          {trip.is_owner ? (
            <>
              <button onClick={openEdit} className="w-9 h-9 rounded-xl bg-bg-hover hover:bg-purple-500/20 border border-bg-border flex items-center justify-center text-gray-400 hover:text-purple-400 transition-all">
                <Pencil size={15} />
              </button>
              <button onClick={deleteTrip} className="w-9 h-9 rounded-xl bg-bg-hover hover:bg-red-500/20 border border-bg-border flex items-center justify-center text-gray-400 hover:text-red-400 transition-all">
                <Trash2 size={15} />
              </button>
            </>
          ) : (
            <button onClick={leaveTrip} className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-bg-hover hover:bg-red-500/10 border border-bg-border text-gray-400 hover:text-red-400 text-xs transition-all">
              <LogOut size={13} /> Leave
            </button>
          )}
        </div>
      </div>

      {/* Stats strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
        <div className="bg-bg-secondary rounded-xl p-3 border border-bg-border text-center">
          <p className="text-[10px] text-gray-500 mb-0.5">Trip Total</p>
          <p className="text-base font-bold text-cyan-400">{formatCurrency(trip.total_spent)}</p>
        </div>
        <button
          onClick={openSpendBreakdown}
          className="bg-bg-secondary rounded-xl p-3 border border-purple-500/20 text-center relative hover:border-purple-500/50 hover:bg-purple-500/5 transition-all cursor-pointer"
        >
          <p className="text-[10px] text-purple-400/70 mb-0.5">My Spend</p>
          <p className="text-base font-bold text-purple-300">{formatCurrency(trip.my_spend)}</p>
          <p className="text-[9px] text-purple-400/40 mt-0.5">tap for details</p>
          <div className="absolute inset-0 rounded-xl bg-purple-500/5 pointer-events-none" />
        </button>
        <div className="bg-bg-secondary rounded-xl p-3 border border-bg-border text-center">
          <p className="text-[10px] text-gray-500 mb-0.5">Expenses</p>
          <p className="text-base font-bold text-white">{trip.payment_count}</p>
        </div>
        <div className="bg-bg-secondary rounded-xl p-3 border border-bg-border text-center">
          <p className="text-[10px] text-gray-500 mb-0.5">Members</p>
          <p className="text-base font-bold text-emerald-400">{trip.members.length + 1}</p>
        </div>
      </div>

      {/* Tab bar */}
      <div className="flex gap-1 p-1 bg-bg-secondary rounded-xl border border-bg-border mb-5">
        {tabs.map((tab) => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key)}
            className={`flex-1 flex items-center justify-center gap-1 sm:gap-1.5 px-1 sm:px-3 py-2 rounded-lg text-[10px] sm:text-xs font-medium transition-all ${
              activeTab === tab.key
                ? "bg-purple-600 text-white shadow-sm"
                : "text-gray-400 hover:text-white hover:bg-bg-hover"
            }`}
          >
            {tab.icon}
            <span>{tab.label}</span>
          </button>
        ))}
      </div>

      {/* ── OVERVIEW TAB ────────────────────────────────────────────────────────── */}
      {activeTab === "overview" && (
        <div className="space-y-4">
          {/* Trip info */}
          {(dateRange || trip.description) && (
            <GlassCard>
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-cyan-500/20 to-blue-600/20 border border-cyan-500/20 flex items-center justify-center flex-shrink-0">
                  <Plane size={18} className="text-cyan-400" />
                </div>
                <div>
                  {dateRange && (
                    <p className="text-sm text-gray-300 flex items-center gap-1.5">
                      <Calendar size={12} className="text-gray-500" /> {dateRange}
                    </p>
                  )}
                  {trip.description && (
                    <p className="text-sm text-gray-400 mt-1">{trip.description}</p>
                  )}
                </div>
              </div>
            </GlassCard>
          )}

          {/* Category breakdown */}
          {/* Member spend summary */}
          <GlassCard>
            <h2 className="font-semibold text-white mb-4 text-sm flex items-center gap-2">
              <Users size={14} className="text-purple-400" /> Member Spend
            </h2>
            {loadingMemberSpend ? (
              <div className="flex justify-center py-6"><Loader size="sm" /></div>
            ) : memberSpend && memberSpend.items.length > 0 ? (
              <div className="space-y-2">
                {memberSpend.items.map((item) => (
                  <div key={item.name} className="flex items-center gap-3 p-2.5 rounded-xl bg-bg-hover border border-bg-border">
                    <div className="w-7 h-7 rounded-full bg-purple-500/20 flex items-center justify-center flex-shrink-0">
                      <span className="text-[10px] font-bold text-purple-300">{item.name.charAt(0).toUpperCase()}</span>
                    </div>
                    <p className="flex-1 text-sm font-medium text-white truncate">{item.name}</p>
                    <div className="text-right flex-shrink-0">
                      <p className="text-sm font-bold text-cyan-400">{formatCurrency(item.total_paid)}</p>
                      {Math.abs(item.net_position) > 0.5 && (
                        <p className={`text-[10px] font-medium ${item.net_position > 0 ? "text-emerald-400" : "text-red-400"}`}>
                          {item.net_position > 0 ? `+${formatCurrency(item.net_position)} owed back` : `owes ${formatCurrency(-item.net_position)}`}
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-gray-500 text-center py-4">No expenses recorded yet</p>
            )}
          </GlassCard>

          {categoryBreakdown.length > 0 ? (
            <GlassCard>
              <h2 className="font-semibold text-white mb-4 text-sm">Spending by Category</h2>
              <div className="space-y-2.5">
                {categoryBreakdown.map((cat) => {
                  const pct = trip.total_spent > 0 ? (cat.total / trip.total_spent) * 100 : 0;
                  return (
                    <div key={cat.name}>
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-sm text-gray-300">{cat.icon} {cat.name}</span>
                        <div className="flex items-center gap-2">
                          <span className="text-xs text-gray-500">{cat.count} exp</span>
                          <span className="text-sm font-medium text-white">{formatCurrency(cat.total)}</span>
                        </div>
                      </div>
                      <div className="h-1.5 bg-bg-hover rounded-full overflow-hidden">
                        <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, backgroundColor: cat.color }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </GlassCard>
          ) : (
            <GlassCard>
              <div className="text-center py-8">
                <BarChart3 size={36} className="mx-auto text-gray-700 mb-2" />
                <p className="text-sm text-gray-500">No expenses added yet</p>
              </div>
            </GlassCard>
          )}
        </div>
      )}

      {/* ── MEMBERS TAB ─────────────────────────────────────────────────────────── */}
      {activeTab === "members" && (
        <GlassCard>
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold text-white flex items-center gap-2 text-sm">
              <Users size={14} className="text-emerald-400" /> Members ({trip.members.length + 1})
            </h2>
            {trip.is_owner && (
              <button
                onClick={() => setMembersOpen(true)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 text-xs font-medium transition-all"
              >
                <Plus size={12} /> Add
              </button>
            )}
          </div>

          {/* Trip master row */}
          <div className="flex items-center gap-3 p-3 rounded-xl bg-amber-500/5 border border-amber-500/15 mb-3">
            <div className="w-9 h-9 rounded-full bg-gradient-to-br from-amber-400 to-orange-500 flex items-center justify-center text-sm font-bold text-white flex-shrink-0">
              {trip.owner_name.charAt(0).toUpperCase()}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-white truncate">{trip.owner_name}</p>
              <p className="text-[10px] text-gray-500">PayTrack user</p>
            </div>
            <div className="flex items-center gap-1.5 text-[10px] font-semibold text-amber-400 bg-amber-500/10 border border-amber-500/20 px-2 py-1 rounded-full flex-shrink-0">
              <Crown size={10} /> Trip Master
            </div>
          </div>

          {trip.members.length === 0 ? (
            <p className="text-sm text-gray-500 py-4 text-center">No members added yet.</p>
          ) : (
            <div className="space-y-2">
              {trip.members.map((m) => (
                <div
                  key={m.id}
                  className="flex items-center gap-3 p-3 rounded-xl bg-bg-hover border border-bg-border group"
                >
                  <Avatar name={m.person_name} color={m.person_avatar_color} size="sm" />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-sm font-medium text-white truncate">{m.person_name}</p>
                      {m.invitation_status !== "none" && <InviteStatusBadge status={m.invitation_status} />}
                    </div>
                    {m.invitation_status === "none" && m.added_by_user_name && (
                      <p className="text-[10px] text-gray-500 mt-0.5">
                        Added by {m.added_by_user_name}
                      </p>
                    )}
                    {m.invitation_status === "none" && !m.added_by_user_name && (
                      <p className="text-[10px] text-gray-600 mt-0.5">Not on PayTrack</p>
                    )}
                    {m.invitation_status === "rejected" && (
                      <p className="text-[10px] text-red-500/70 mt-0.5">(not accepted)</p>
                    )}
                  </div>
                  {trip.is_owner && (
                    <button
                      onClick={() => removeMember(m.person_id)}
                      className="w-7 h-7 rounded-lg opacity-0 group-hover:opacity-100 flex items-center justify-center text-gray-500 hover:text-red-400 hover:bg-red-500/10 transition-all"
                    >
                      <X size={12} />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </GlassCard>
      )}

      {/* ── EXPENSES TAB ────────────────────────────────────────────────────────── */}
      {activeTab === "expenses" && (
        <GlassCard>
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold text-white text-sm">Trip Expenses</h2>
            <Link to="/payments/new">
              <button className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-purple-500/10 hover:bg-purple-500/20 text-purple-400 text-xs font-medium transition-all">
                <Plus size={12} /> Add expense
              </button>
            </Link>
          </div>

          {payments.length === 0 ? (
            <div className="text-center py-12">
              <CreditCard size={36} className="mx-auto text-gray-700 mb-3" />
              <p className="text-gray-500 text-sm mb-1">No expenses yet for this trip</p>
              <p className="text-gray-600 text-xs">When adding a payment, select this trip to track it here</p>
            </div>
          ) : paymentsByDay.length <= 1 ? (
            // Single day — flat list, no grouping needed
            <div className="space-y-2.5">
              {payments.map((p) => (
                <Link key={p.id} to={`/payments/${p.id}`} state={{ from: `/trips/${id}`, fromLabel: "Trip" }} className="block">
                  <div className="flex items-center gap-3 p-3 rounded-xl bg-bg-hover/40 border border-bg-border hover:bg-bg-hover transition-colors">
                    <div className="w-10 h-10 rounded-xl flex items-center justify-center text-xl flex-shrink-0" style={{ backgroundColor: `${p.category_color || "#6b7280"}20` }}>
                      {p.category_icon || "💰"}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-white truncate">{p.description}</p>
                      <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                        <p className="text-xs text-gray-500">{formatDate(p.date)}</p>
                        {p.merchant && <p className="text-xs text-gray-600">· {p.merchant}</p>}
                      </div>
                    </div>
                    <div className="flex-shrink-0 text-right">
                      <p className="text-sm font-bold text-white">{formatCurrency(p.amount)}</p>
                      {p.is_split && <span className="text-[10px] text-cyan-400 bg-cyan-500/10 px-1.5 py-0.5 rounded-full">Split</span>}
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            // Multi-day — collapsible day groups
            <div className="space-y-3">
              {paymentsByDay.map(({ dateStr, dayNum, total, items: dayPayments }) => {
                const isCollapsed = collapsedDays.has(dateStr);
                return (
                  <div key={dateStr}>
                    <button
                      onClick={() => setCollapsedDays((prev) => {
                        const next = new Set(prev);
                        next.has(dateStr) ? next.delete(dateStr) : next.add(dateStr);
                        return next;
                      })}
                      className="w-full flex items-center gap-2 px-3 py-2 rounded-xl bg-bg-secondary border border-bg-border hover:bg-bg-hover transition-colors"
                    >
                      <div className="flex-1 flex items-center gap-2 text-left min-w-0">
                        {dayNum !== null && dayNum > 0 && (
                          <span className="text-[10px] font-bold text-purple-400 bg-purple-500/10 border border-purple-500/20 px-1.5 py-0.5 rounded-full flex-shrink-0">
                            Day {dayNum}
                          </span>
                        )}
                        <span className="text-xs font-medium text-gray-300 truncate">{dateStr}</span>
                        <span className="text-[10px] text-gray-600 flex-shrink-0">{dayPayments.length} expense{dayPayments.length !== 1 ? "s" : ""}</span>
                      </div>
                      <span className="text-sm font-bold text-white flex-shrink-0">{formatCurrency(total)}</span>
                      <ChevronDown size={14} className={`text-gray-500 flex-shrink-0 transition-transform ${isCollapsed ? "" : "rotate-180"}`} />
                    </button>
                    {!isCollapsed && (
                      <div className="space-y-2 mt-1.5 ml-1">
                        {dayPayments.map((p) => (
                          <Link key={p.id} to={`/payments/${p.id}`} state={{ from: `/trips/${id}`, fromLabel: "Trip" }} className="block">
                            <div className="flex items-center gap-3 p-3 rounded-xl bg-bg-hover/40 border border-bg-border hover:bg-bg-hover transition-colors">
                              <div className="w-9 h-9 rounded-xl flex items-center justify-center text-lg flex-shrink-0" style={{ backgroundColor: `${p.category_color || "#6b7280"}20` }}>
                                {p.category_icon || "💰"}
                              </div>
                              <div className="flex-1 min-w-0">
                                <p className="text-sm font-medium text-white truncate">{p.description}</p>
                                {p.merchant && <p className="text-xs text-gray-600 truncate">· {p.merchant}</p>}
                              </div>
                              <div className="flex-shrink-0 text-right">
                                <p className="text-sm font-bold text-white">{formatCurrency(p.amount)}</p>
                                {p.is_split && <span className="text-[10px] text-cyan-400 bg-cyan-500/10 px-1.5 py-0.5 rounded-full">Split</span>}
                              </div>
                            </div>
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </GlassCard>
      )}

      {/* ── SETTLEMENTS TAB ─────────────────────────────────────────────────────── */}
      {activeTab === "settlements" && (
        <div className="space-y-4">
          {!settlements?.has_splits ? (
            <GlassCard>
              <div className="text-center py-10">
                <Wallet size={36} className="mx-auto text-gray-700 mb-3" />
                <p className="text-gray-400 text-sm font-medium mb-1">No split expenses in this trip</p>
                <p className="text-gray-600 text-xs">Add expenses with splits to see who owes what</p>
              </div>
            </GlassCard>
          ) : (
            <>
              {/* Net balances */}
              <GlassCard>
                <h2 className="font-semibold text-white text-sm mb-3">Net Balances</h2>
                <p className="text-[11px] text-gray-500 mb-3">Each person's overall position across all split expenses</p>
                <div className="space-y-2">
                  {settlements.net_balances.map((b) => (
                    <div key={b.name} className="flex items-center justify-between p-2.5 rounded-xl bg-bg-hover border border-bg-border">
                      <span className="text-sm text-gray-200 font-medium">{b.name}</span>
                      <div className="flex items-center gap-2">
                        {b.amount > 0 ? (
                          <>
                            <span className="text-[10px] text-emerald-500 bg-emerald-500/10 px-1.5 py-0.5 rounded-full">is owed</span>
                            <span className="text-sm font-bold text-emerald-400">{formatCurrency(b.amount)}</span>
                          </>
                        ) : (
                          <>
                            <span className="text-[10px] text-red-500 bg-red-500/10 px-1.5 py-0.5 rounded-full">owes</span>
                            <span className="text-sm font-bold text-red-400">{formatCurrency(-b.amount)}</span>
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </GlassCard>

              {/* Simplify toggle (only trip master can change) */}
              <GlassCard>
                <div className="flex items-start justify-between gap-3 mb-4">
                  <div>
                    <h2 className="font-semibold text-white text-sm flex items-center gap-2">
                      {trip.simplify_splits ? (
                        <><Shuffle size={14} className="text-purple-400" /> Simplified Settlements</>
                      ) : (
                        <><Receipt size={14} className="text-gray-400" /> Basic Settlements</>
                      )}
                    </h2>
                    <p className="text-[11px] text-gray-500 mt-0.5">
                      {trip.simplify_splits
                        ? `${showTransactions.length} transaction${showTransactions.length !== 1 ? "s" : ""} (minimized from ${settlements.basic.length})`
                        : `${showTransactions.length} transaction${showTransactions.length !== 1 ? "s" : ""} (direct splits)`}
                    </p>
                  </div>
                  {trip.is_owner && (
                    <button
                      onClick={toggleSimplify}
                      disabled={togglingSimplify}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all flex-shrink-0 ${
                        trip.simplify_splits
                          ? "bg-purple-500/20 text-purple-300 hover:bg-purple-500/30 border border-purple-500/30"
                          : "bg-bg-hover text-gray-400 hover:text-purple-400 hover:bg-purple-500/10 border border-bg-border"
                      }`}
                    >
                      {togglingSimplify ? (
                        <Loader size="xs" />
                      ) : (
                        <Shuffle size={12} />
                      )}
                      {trip.simplify_splits ? "Simplified" : "Simplify"}
                    </button>
                  )}
                </div>

                {/* Simplified explanation */}
                {trip.simplify_splits && settlements.basic.length > settlements.simplified.length && (
                  <div className="flex items-start gap-2 p-3 rounded-xl bg-purple-500/5 border border-purple-500/15 mb-3">
                    <Info size={13} className="text-purple-400 flex-shrink-0 mt-0.5" />
                    <p className="text-[11px] text-gray-400">
                      Reduced from <span className="text-white font-medium">{settlements.basic.length} transactions</span> to{" "}
                      <span className="text-purple-300 font-medium">{settlements.simplified.length} transactions</span> by
                      chaining debts. Each person pays who they ultimately owe, eliminating middlemen.
                    </p>
                  </div>
                )}

                {!trip.is_owner && (
                  <div className="flex items-center gap-1.5 text-[11px] text-gray-500 mb-3">
                    <Crown size={11} className="text-amber-400" />
                    Only <span className="text-amber-300 mx-0.5">{trip.owner_name}</span> (trip master) can toggle split simplification
                  </div>
                )}

                {showTransactions.length === 0 ? (
                  <p className="text-sm text-gray-500 text-center py-4">All splits are settled!</p>
                ) : (
                  <div className="space-y-2">
                    {showTransactions.map((tx, i) => (
                      <TransactionRow key={i} from={tx.from_name} to={tx.to_name} amount={tx.amount} />
                    ))}
                  </div>
                )}

                {/* Calculation breakdown — only visible in simplified mode when it actually helped */}
                {trip.simplify_splits && settlements && settlements.basic.length > settlements.simplified.length && (
                  <div className="mt-3 border-t border-bg-border pt-3">
                    <button
                      onClick={() => setCalcExpanded(!calcExpanded)}
                      className="flex items-center gap-2 w-full text-left text-xs text-gray-500 hover:text-gray-300 transition-colors"
                    >
                      <ChevronDown
                        size={14}
                        className={`transition-transform flex-shrink-0 ${calcExpanded ? "rotate-180" : ""}`}
                      />
                      How were {settlements.basic.length} transactions simplified to {settlements.simplified.length}?
                    </button>

                    {calcExpanded && (
                      <div className="mt-3 space-y-3">
                        {/* Step 1: Original transactions */}
                        <div>
                          <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider mb-2">
                            Step 1 — Original {settlements.basic.length} transactions
                          </p>
                          <div className="space-y-1.5">
                            {settlements.basic.map((tx, i) => (
                              <div key={i} className="flex items-center gap-2 px-3 py-2 rounded-lg bg-bg-primary/60 border border-bg-border">
                                <span className="text-xs text-red-400 font-medium">{tx.from_name}</span>
                                <ArrowRight size={10} className="text-gray-600 flex-shrink-0" />
                                <span className="text-xs text-emerald-400 font-medium">{tx.to_name}</span>
                                <span className="ml-auto text-xs font-semibold text-white">{formatCurrency(tx.amount)}</span>
                              </div>
                            ))}
                          </div>
                        </div>

                        {/* Step 2: Net positions */}
                        <div>
                          <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider mb-2">
                            Step 2 — Calculate net positions
                          </p>
                          <div className="space-y-1.5">
                            {settlements.net_balances.map((b) => (
                              <div key={b.name} className="flex items-center justify-between px-3 py-2 rounded-lg bg-bg-primary/60 border border-bg-border">
                                <span className="text-xs text-gray-300 font-medium">{b.name}</span>
                                <div className="flex items-center gap-1.5">
                                  {b.amount > 0 ? (
                                    <span className="text-xs text-emerald-400">is owed {formatCurrency(b.amount)}</span>
                                  ) : (
                                    <span className="text-xs text-red-400">owes {formatCurrency(-b.amount)}</span>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>

                        {/* Step 3: Result */}
                        <div className="flex items-center gap-2 px-3 py-2.5 rounded-lg bg-purple-500/8 border border-purple-500/20">
                          <Shuffle size={12} className="text-purple-400 flex-shrink-0" />
                          <p className="text-[11px] text-gray-400">
                            Greedy settlement: largest debtor pays largest creditor first, repeat until clear.
                            Reduced from <span className="text-white font-semibold">{settlements.basic.length}</span> to{" "}
                            <span className="text-purple-300 font-semibold">{settlements.simplified.length}</span> transactions.
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </GlassCard>
            </>
          )}
        </div>
      )}

      {/* Edit Modal */}
      <Modal open={editOpen} onClose={() => setEditOpen(false)} title="Edit Trip">
        <form onSubmit={handleSubmit(onSaveEdit)} className="p-6 space-y-4">
          <Input label="Trip Name *" error={errors.name?.message} {...register("name", { required: "Name is required" })} />
          <Input label="Destination" {...register("destination")} />
          <Textarea label="Description" rows={2} {...register("description")} />
          <div className="grid grid-cols-2 gap-3">
            <Input label="Start Date" type="date" {...register("start_date")} />
            <Input label="End Date" type="date" {...register("end_date")} />
          </div>
          <div className="flex gap-3 pt-2">
            <Button type="button" variant="secondary" className="flex-1" onClick={() => setEditOpen(false)}>Cancel</Button>
            <Button type="submit" loading={saving} className="flex-1">Save Changes</Button>
          </div>
        </form>
      </Modal>

      {/* My Spend Breakdown Modal */}
      <Modal open={spendBreakdownOpen} onClose={() => setSpendBreakdownOpen(false)} title="My Spend Breakdown">
        <div className="p-4 max-h-[80vh] overflow-y-auto">
          {loadingBreakdown ? (
            <div className="flex justify-center py-10">
              <Loader size="sm" />
            </div>
          ) : spendBreakdown ? (
            <div className="space-y-4">
              {/* Summary */}
              <div className="flex items-center justify-between p-4 rounded-xl bg-purple-500/10 border border-purple-500/25">
                <div>
                  <p className="text-xs text-purple-400/70 mb-0.5">My net spend in this trip</p>
                  <p className="text-2xl font-bold text-purple-300">{formatCurrency(spendBreakdown.total_my_spend)}</p>
                </div>
                <div className="text-right">
                  <p className="text-xs text-gray-500">{spendBreakdown.items.length} payment{spendBreakdown.items.length !== 1 ? "s" : ""}</p>
                </div>
              </div>

              {spendBreakdown.items.length === 0 ? (
                <p className="text-sm text-gray-500 text-center py-6">No payments involve you yet.</p>
              ) : (
                <div className="space-y-3">
                  {spendBreakdown.items.map((item) => (
                    <Link key={item.payment_id} to={`/payments/${item.payment_id}`} state={{ from: `/trips/${id}`, fromLabel: "Trip" }} onClick={() => setSpendBreakdownOpen(false)} className="block">
                      <div className="p-4 rounded-xl bg-bg-hover border border-bg-border hover:border-purple-500/30 transition-colors">
                        <div className="flex items-start justify-between gap-2 mb-2">
                          <p className="text-sm font-medium text-white truncate flex-1">{item.description}</p>
                          <p className="text-xl font-bold text-purple-300 flex-shrink-0">
                            {formatCurrency(item.my_share)}
                          </p>
                        </div>
                        <div className="flex items-center justify-between pt-2 border-t border-bg-border/60">
                          <div className="flex items-center gap-2 flex-wrap">
                            {item.paid_by_me ? (
                              <span className="text-[10px] font-medium text-emerald-400 bg-emerald-500/10 px-1.5 py-0.5 rounded-full">I paid</span>
                            ) : (
                              <span className="text-[10px] text-gray-500">Paid by <span className="text-gray-300">{item.payer_name}</span></span>
                            )}
                            <span className="text-[10px] text-gray-600">total {formatCurrency(item.total_amount)}</span>
                          </div>
                          <p className="text-[10px] text-gray-600">{formatDate(item.date)}</p>
                        </div>
                      </div>
                    </Link>
                  ))}
                </div>
              )}
              <p className="text-[11px] text-gray-600 text-center pt-1">
                My share = what I paid − what others owe me + what I owe others
              </p>
            </div>
          ) : (
            <p className="text-gray-500 text-center py-8">No breakdown available</p>
          )}
        </div>
      </Modal>

      {/* Add Members Modal — username search */}
      <Modal open={membersOpen} onClose={() => { setMembersOpen(false); setAddMemberUsername(""); setAddMemberSearchState("idle"); setAddMemberFoundUser(null); }} title="Add Member">
        <div className="p-6 space-y-4">
          <p className="text-sm text-gray-300">
            Enter the <span className="text-purple-400 font-medium">@username</span> of the PayTrack user to add.
          </p>
          <div className="relative">
            <span className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-500"><AtSign size={15} /></span>
            <input
              autoFocus
              value={addMemberUsername}
              onChange={(e) => searchAddMemberUsername(e.target.value)}
              placeholder="username"
              maxLength={30}
              className={`w-full bg-bg-hover border rounded-xl pl-10 pr-10 py-3 text-white text-sm placeholder:text-gray-600 outline-none transition-colors ${
                addMemberSearchState === "found" ? "border-emerald-500/50" : addMemberSearchState === "notfound" ? "border-red-500/30" : "border-bg-border focus:border-purple-500/50"
              }`}
            />
            <div className="absolute right-3 top-1/2 -translate-y-1/2">
              {addMemberSearchState === "searching" && <Loader2 size={15} className="text-gray-400 animate-spin" />}
              {addMemberSearchState === "found" && <Check size={15} className="text-emerald-400" />}
              {addMemberSearchState === "notfound" && <X size={15} className="text-red-400" />}
            </div>
          </div>
          {addMemberSearchState === "notfound" && <p className="text-xs text-red-400">No PayTrack user found with that username.</p>}
          {addMemberFoundUser && addMemberSearchState === "found" && (
            <div className="bg-bg-card border border-emerald-500/20 rounded-2xl p-4 space-y-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full flex items-center justify-center text-sm font-bold text-white ring-2 ring-emerald-500/30"
                  style={{ backgroundColor: addMemberFoundUser.avatar_color }}>
                  {addMemberFoundUser.display_name.slice(0, 2).toUpperCase()}
                </div>
                <div>
                  <div className="flex items-center gap-1.5">
                    <p className="font-semibold text-white">{addMemberFoundUser.display_name}</p>
                    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/25 text-emerald-400 text-[9px] font-semibold">
                      <ShieldCheck size={8} /> PayTrack
                    </span>
                  </div>
                  <p className="text-sm text-gray-400">@{addMemberFoundUser.username}</p>
                </div>
              </div>
              <button
                onClick={addMember}
                disabled={addingMember}
                className="w-full py-2.5 rounded-xl bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-500 hover:to-pink-500 text-white text-sm font-semibold transition-all flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {addingMember ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
                {addingMember ? "Adding…" : "Add to Trip"}
              </button>
            </div>
          )}
          <Button variant="secondary" className="w-full" onClick={() => { setMembersOpen(false); setAddMemberUsername(""); setAddMemberSearchState("idle"); setAddMemberFoundUser(null); }}>
            Cancel
          </Button>
        </div>
      </Modal>
    </div>
  );
}
