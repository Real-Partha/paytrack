import { useEffect, useState } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import {
  ArrowLeft, Plane, MapPin, Calendar, IndianRupee, Users,
  Plus, Trash2, CreditCard, Pencil, Check, X,
} from "lucide-react";
import GlassCard from "@/components/ui/GlassCard";
import Avatar from "@/components/ui/Avatar";
import Button from "@/components/ui/Button";
import Badge from "@/components/ui/Badge";
import Modal from "@/components/ui/Modal";
import Input from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Input";
import { tripsApi, paymentsApi, peopleApi } from "@/lib/api";
import type { Trip, Payment, Person } from "@/lib/types";
import { formatCurrency, formatDate } from "@/lib/utils";
import toast from "react-hot-toast";
import { useForm } from "react-hook-form";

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

export default function TripDetail() {
  const { id } = useParams() as { id: string };
  const navigate = useNavigate();
  const [trip, setTrip] = useState<Trip | null>(null);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [allPeople, setAllPeople] = useState<Person[]>([]);
  const [loading, setLoading] = useState(true);
  const [editOpen, setEditOpen] = useState(false);
  const [membersOpen, setMembersOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [addingMember, setAddingMember] = useState<number | null>(null);

  const { register, handleSubmit, reset, formState: { errors } } = useForm<EditForm>();

  const load = async () => {
    const [t, p, people] = await Promise.all([
      tripsApi.get(Number(id)),
      paymentsApi.list({ trip_id: Number(id), limit: 200 }),
      peopleApi.list(),
    ]);
    setTrip(t);
    setPayments(p);
    setAllPeople(people);
    setLoading(false);
  };

  useEffect(() => { load(); }, [id]);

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

  async function addMember(personId: number) {
    setAddingMember(personId);
    try {
      await tripsApi.addMember(Number(id), personId);
      toast.success("Member added!");
      load();
    } catch {
      toast.error("Failed to add member");
    } finally {
      setAddingMember(null);
    }
  }

  async function removeMember(personId: number) {
    if (!confirm("Remove this member from the trip?")) return;
    await tripsApi.removeMember(Number(id), personId);
    toast.success("Member removed");
    load();
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="w-8 h-8 border-2 border-purple-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!trip) return null;

  const dateRange = formatDateRange(trip.start_date, trip.end_date);

  // Category breakdown from payments
  const categoryMap = new Map<string, { name: string; icon: string; color: string; total: number; count: number }>();
  for (const p of payments) {
    const key = p.category_name || "Uncategorized";
    const existing = categoryMap.get(key);
    if (existing) {
      existing.total += p.amount;
      existing.count += 1;
    } else {
      categoryMap.set(key, {
        name: key,
        icon: p.category_icon || "💰",
        color: p.category_color || "#6b7280",
        total: p.amount,
        count: 1,
      });
    }
  }
  const categoryBreakdown = Array.from(categoryMap.values()).sort((a, b) => b.total - a.total);

  // Members not yet on the trip
  const memberIds = new Set(trip.members.map((m) => m.person_id));
  const nonMembers = allPeople.filter((p) => !memberIds.has(p.id));

  return (
    <div className="p-6 lg:p-8 max-w-3xl mx-auto">
      {/* Header */}
      <div className="flex items-center gap-4 mb-8">
        <Link to="/trips">
          <button className="w-9 h-9 rounded-xl bg-bg-hover hover:bg-bg-card border border-bg-border flex items-center justify-center text-gray-400 hover:text-white transition-colors">
            <ArrowLeft size={16} />
          </button>
        </Link>
        <div className="flex-1 min-w-0">
          <h1 className="text-xl font-bold text-white truncate">{trip.name}</h1>
          {trip.destination && (
            <p className="text-sm text-gray-400 flex items-center gap-1 mt-0.5">
              <MapPin size={12} /> {trip.destination}
            </p>
          )}
        </div>
        <div className="flex gap-2">
          <button
            onClick={openEdit}
            className="w-9 h-9 rounded-xl bg-bg-hover hover:bg-purple-500/20 border border-bg-border flex items-center justify-center text-gray-400 hover:text-purple-400 transition-all"
          >
            <Pencil size={15} />
          </button>
          <button
            onClick={deleteTrip}
            className="w-9 h-9 rounded-xl bg-bg-hover hover:bg-red-500/20 border border-bg-border flex items-center justify-center text-gray-400 hover:text-red-400 transition-all"
          >
            <Trash2 size={15} />
          </button>
        </div>
      </div>

      {/* Stats cards */}
      <GlassCard gradient className="mb-6">
        <div className="flex items-center gap-3 mb-5">
          <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-cyan-500 to-blue-600 flex items-center justify-center">
            <Plane size={22} className="text-white" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-white">{trip.name}</h2>
            {dateRange && (
              <p className="text-xs text-gray-400 flex items-center gap-1 mt-0.5">
                <Calendar size={10} /> {dateRange}
              </p>
            )}
            {trip.description && <p className="text-xs text-gray-500 mt-0.5">{trip.description}</p>}
          </div>
        </div>
        <div className="grid grid-cols-3 gap-3">
          <div className="bg-bg-primary/50 rounded-xl p-4 text-center">
            <p className="text-xs text-gray-500 mb-1">Total Spent</p>
            <p className="text-xl font-bold text-cyan-400">{formatCurrency(trip.total_spent)}</p>
          </div>
          <div className="bg-bg-primary/50 rounded-xl p-4 text-center">
            <p className="text-xs text-gray-500 mb-1">Expenses</p>
            <p className="text-xl font-bold text-white">{trip.payment_count}</p>
          </div>
          <div className="bg-bg-primary/50 rounded-xl p-4 text-center">
            <p className="text-xs text-gray-500 mb-1">Members</p>
            <p className="text-xl font-bold text-emerald-400">{trip.members.length}</p>
          </div>
        </div>
      </GlassCard>

      {/* Members */}
      <GlassCard className="mb-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-semibold text-white flex items-center gap-2">
            <Users size={15} className="text-emerald-400" /> Members
          </h2>
          <button
            onClick={() => setMembersOpen(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 text-xs font-medium transition-all"
          >
            <Plus size={12} /> Add
          </button>
        </div>
        {trip.members.length === 0 ? (
          <p className="text-sm text-gray-500 py-2">No members yet. Add people who were on this trip.</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {trip.members.map((m) => (
              <div
                key={m.id}
                className="flex items-center gap-2 pl-1 pr-2 py-1 rounded-full bg-bg-hover border border-bg-border group"
              >
                <Avatar name={m.person_name} color={m.person_avatar_color} size="xs" />
                <span className="text-xs text-white font-medium">{m.person_name}</span>
                <button
                  onClick={() => removeMember(m.person_id)}
                  className="w-4 h-4 rounded-full opacity-0 group-hover:opacity-100 flex items-center justify-center text-gray-500 hover:text-red-400 transition-all"
                >
                  <X size={10} />
                </button>
              </div>
            ))}
          </div>
        )}
      </GlassCard>

      {/* Category breakdown */}
      {categoryBreakdown.length > 0 && (
        <GlassCard className="mb-6">
          <h2 className="font-semibold text-white mb-4">Spending by Category</h2>
          <div className="space-y-2.5">
            {categoryBreakdown.map((cat) => {
              const pct = trip.total_spent > 0 ? (cat.total / trip.total_spent) * 100 : 0;
              return (
                <div key={cat.name}>
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-sm text-gray-300">{cat.icon} {cat.name}</span>
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-gray-500">{cat.count} payments</span>
                      <span className="text-sm font-medium text-white">{formatCurrency(cat.total)}</span>
                    </div>
                  </div>
                  <div className="h-1.5 bg-bg-hover rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{ width: `${pct}%`, backgroundColor: cat.color }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </GlassCard>
      )}

      {/* Payments */}
      <GlassCard>
        <div className="flex items-center justify-between mb-5">
          <h2 className="font-semibold text-white">Trip Expenses</h2>
          <Link to={`/payments/new`}>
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
        ) : (
          <div className="space-y-2">
            {payments.map((p) => (
              <Link key={p.id} to={`/payments/${p.id}`}>
                <div className="flex items-center gap-3 p-3 rounded-xl hover:bg-bg-hover transition-colors group">
                  <div
                    className="w-10 h-10 rounded-xl flex items-center justify-center text-xl flex-shrink-0"
                    style={{ backgroundColor: `${p.category_color || "#6b7280"}20` }}
                  >
                    {p.category_icon || "💰"}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-white truncate">{p.description}</p>
                    <div className="flex items-center gap-2 mt-0.5">
                      <p className="text-xs text-gray-500">{formatDate(p.date)}</p>
                      {p.merchant && <p className="text-xs text-gray-600">· {p.merchant}</p>}
                    </div>
                  </div>
                  <div className="flex-shrink-0 text-right">
                    <p className="text-sm font-bold text-white">{formatCurrency(p.amount)}</p>
                    {p.is_split && <Badge color="#06b6d4" className="text-[10px]">Split</Badge>}
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </GlassCard>

      {/* Edit Modal */}
      <Modal open={editOpen} onClose={() => setEditOpen(false)} title="Edit Trip">
        <form onSubmit={handleSubmit(onSaveEdit)} className="p-6 space-y-4">
          <Input
            label="Trip Name *"
            error={errors.name?.message}
            {...register("name", { required: "Name is required" })}
          />
          <Input label="Destination" {...register("destination")} />
          <Textarea label="Description" rows={2} {...register("description")} />
          <div className="grid grid-cols-2 gap-3">
            <Input label="Start Date" type="date" {...register("start_date")} />
            <Input label="End Date" type="date" {...register("end_date")} />
          </div>
          <div className="flex gap-3 pt-2">
            <Button type="button" variant="secondary" className="flex-1" onClick={() => setEditOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving} className="flex-1">Save Changes</Button>
          </div>
        </form>
      </Modal>

      {/* Add Members Modal */}
      <Modal open={membersOpen} onClose={() => setMembersOpen(false)} title="Add Members">
        <div className="p-6 space-y-3">
          {nonMembers.length === 0 ? (
            <p className="text-sm text-gray-400 text-center py-4">
              {allPeople.length === 0
                ? "No people added yet. Go to People to add some."
                : "All your people are already members of this trip!"}
            </p>
          ) : (
            nonMembers.map((person) => (
              <div key={person.id} className="flex items-center gap-3 p-3 rounded-xl bg-bg-hover border border-bg-border">
                <Avatar name={person.name} color={person.avatar_color} size="sm" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-white truncate">{person.name}</p>
                  {person.phone && <p className="text-xs text-gray-500">{person.phone}</p>}
                </div>
                <button
                  onClick={() => addMember(person.id)}
                  disabled={addingMember === person.id}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 text-xs font-medium transition-all disabled:opacity-50"
                >
                  {addingMember === person.id ? (
                    <div className="w-3 h-3 border border-current border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <><Check size={11} /> Add</>
                  )}
                </button>
              </div>
            ))
          )}
          <Button variant="secondary" className="w-full mt-2" onClick={() => setMembersOpen(false)}>
            Done
          </Button>
        </div>
      </Modal>
    </div>
  );
}
