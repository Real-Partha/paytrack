import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Plus, Plane, MapPin, Calendar, IndianRupee, Users,
  Mail, Check, X, Crown, Share2, Clock,
} from "lucide-react";
import Button from "@/components/ui/Button";
import GlassCard from "@/components/ui/GlassCard";
import Avatar from "@/components/ui/Avatar";
import PageHeader from "@/components/ui/PageHeader";
import { tripsApi } from "@/lib/api";
import type { Trip, TripInvitation } from "@/lib/types";
import { formatCurrency } from "@/lib/utils";
import toast from "react-hot-toast";

function formatDateRange(start?: string, end?: string) {
  if (!start && !end) return null;
  const fmt = (d: string) =>
    new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
  if (start && end) return `${fmt(start)} – ${fmt(end)}`;
  if (start) return `From ${fmt(start)}`;
  return `Until ${fmt(end!)}`;
}

function InvitationCard({
  inv,
  onRespond,
}: {
  inv: TripInvitation;
  onRespond: (memberId: number, accept: boolean) => Promise<void>;
}) {
  const [loading, setLoading] = useState<"accept" | "reject" | null>(null);

  async function handle(accept: boolean) {
    setLoading(accept ? "accept" : "reject");
    await onRespond(inv.member_id, accept);
    setLoading(null);
  }

  return (
    <div className="flex items-start gap-3 p-4 rounded-xl bg-purple-500/5 border border-purple-500/20">
      <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-purple-500/30 to-pink-500/20 flex items-center justify-center flex-shrink-0">
        <Plane size={18} className="text-purple-400" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold text-white truncate">{inv.trip_name}</p>
        {inv.trip_destination && (
          <p className="text-xs text-gray-400 flex items-center gap-1 mt-0.5">
            <MapPin size={10} /> {inv.trip_destination}
          </p>
        )}
        <p className="text-xs text-gray-500 mt-1">
          Invited by <span className="text-purple-300">{inv.invited_by_name}</span> · {inv.member_count} member{inv.member_count !== 1 ? "s" : ""}
        </p>
      </div>
      <div className="flex gap-2 flex-shrink-0">
        <button
          onClick={() => handle(false)}
          disabled={!!loading}
          className="w-8 h-8 rounded-lg bg-red-500/10 hover:bg-red-500/20 border border-red-500/20 flex items-center justify-center text-red-400 transition-all disabled:opacity-40"
        >
          {loading === "reject" ? (
            <div className="w-3 h-3 border border-current border-t-transparent rounded-full animate-spin" />
          ) : (
            <X size={14} />
          )}
        </button>
        <button
          onClick={() => handle(true)}
          disabled={!!loading}
          className="w-8 h-8 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/20 flex items-center justify-center text-emerald-400 transition-all disabled:opacity-40"
        >
          {loading === "accept" ? (
            <div className="w-3 h-3 border border-current border-t-transparent rounded-full animate-spin" />
          ) : (
            <Check size={14} />
          )}
        </button>
      </div>
    </div>
  );
}

export default function TripsPage() {
  const [trips, setTrips] = useState<Trip[]>([]);
  const [invitations, setInvitations] = useState<TripInvitation[]>([]);
  const [loading, setLoading] = useState(true);

  async function load() {
    const [t, inv] = await Promise.all([tripsApi.list(), tripsApi.getInvitations()]);
    setTrips(t);
    setInvitations(inv);
    setLoading(false);
  }

  useEffect(() => { load(); }, []);

  async function handleRespond(memberId: number, accept: boolean) {
    try {
      await tripsApi.respondToInvitation(memberId, accept);
      toast.success(accept ? "Trip invitation accepted!" : "Invitation declined");
      load();
    } catch {
      toast.error("Failed to respond to invitation");
    }
  }

  const totalSpent = trips.reduce((s, t) => s + t.total_spent, 0);
  const myTrips = trips.filter((t) => t.is_owner);
  const sharedTrips = trips.filter((t) => !t.is_owner);

  return (
    <div className="p-6 lg:p-8">
      <PageHeader
        title="Trips"
        subtitle={`${trips.length} trips · ${formatCurrency(totalSpent)} total spent`}
        action={
          <Link to="/trips/new">
            <Button icon={<Plus size={16} />}>New Trip</Button>
          </Link>
        }
      />

      {/* Pending Invitations */}
      {invitations.length > 0 && (
        <div className="mb-6">
          <div className="flex items-center gap-2 mb-3">
            <Mail size={15} className="text-purple-400" />
            <h2 className="text-sm font-semibold text-purple-300">
              {invitations.length} pending trip invitation{invitations.length !== 1 ? "s" : ""}
            </h2>
          </div>
          <div className="space-y-2">
            {invitations.map((inv) => (
              <InvitationCard key={inv.member_id} inv={inv} onRespond={handleRespond} />
            ))}
          </div>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center h-64">
          <div className="w-8 h-8 border-2 border-purple-500 border-t-transparent rounded-full animate-spin" />
        </div>
      ) : trips.length === 0 && invitations.length === 0 ? (
        <div className="text-center py-24">
          <Plane size={48} className="mx-auto text-gray-700 mb-4" />
          <p className="text-gray-400 font-medium mb-2">No trips yet</p>
          <p className="text-gray-600 text-sm mb-6">Create a trip to track expenses separately</p>
          <Link to="/trips/new">
            <Button icon={<Plus size={16} />}>Create first trip</Button>
          </Link>
        </div>
      ) : (
        <>
          {/* My Trips */}
          {myTrips.length > 0 && (
            <div className="mb-6">
              {sharedTrips.length > 0 && (
                <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-3 flex items-center gap-2">
                  <Crown size={12} className="text-amber-400" /> My Trips
                </p>
              )}
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {myTrips.map((trip) => <TripCard key={trip.id} trip={trip} />)}
              </div>
            </div>
          )}

          {/* Shared Trips */}
          {sharedTrips.length > 0 && (
            <div>
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-3 flex items-center gap-2">
                <Share2 size={12} className="text-cyan-400" /> Shared with Me
              </p>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {sharedTrips.map((trip) => <TripCard key={trip.id} trip={trip} />)}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function TripCard({ trip }: { trip: Trip }) {
  const dateRange = formatDateRange(trip.start_date, trip.end_date);
  const acceptedMembers = trip.members.filter((m) => m.invitation_status === "accepted" || m.invitation_status === "none");
  const pendingCount = trip.members.filter((m) => m.invitation_status === "pending").length;

  return (
    <Link to={`/trips/${trip.id}`}>
      <GlassCard className="hover:shadow-card cursor-pointer p-5 group h-full">
        {/* Header */}
        <div className="flex items-start gap-3 mb-4">
          <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-cyan-500/20 to-blue-600/20 border border-cyan-500/20 flex items-center justify-center flex-shrink-0">
            <Plane size={20} className="text-cyan-400" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <h3 className="font-semibold text-white text-base leading-tight truncate">{trip.name}</h3>
              {trip.is_owner ? (
                <Crown size={12} className="text-amber-400 flex-shrink-0" />
              ) : (
                <Share2 size={12} className="text-cyan-400 flex-shrink-0" />
              )}
            </div>
            {trip.destination && (
              <div className="flex items-center gap-1 mt-0.5 text-xs text-gray-400">
                <MapPin size={10} />
                <span className="truncate">{trip.destination}</span>
              </div>
            )}
            {!trip.is_owner && (
              <p className="text-[10px] text-cyan-500 mt-0.5">by {trip.owner_name}</p>
            )}
          </div>
        </div>

        {/* Date range */}
        {dateRange && (
          <div className="flex items-center gap-1.5 text-xs text-gray-500 mb-3">
            <Calendar size={11} />
            <span>{dateRange}</span>
          </div>
        )}

        {/* Stats */}
        <div className="grid grid-cols-2 gap-2 mb-4">
          <div className="bg-bg-primary/50 rounded-xl p-3">
            <div className="flex items-center gap-1 text-[10px] text-gray-500 mb-1">
              <IndianRupee size={9} /> Total Spent
            </div>
            <p className="text-sm font-bold text-cyan-400">{formatCurrency(trip.total_spent)}</p>
          </div>
          <div className="bg-bg-primary/50 rounded-xl p-3">
            <div className="flex items-center gap-1 text-[10px] text-gray-500 mb-1">
              <IndianRupee size={9} /> Expenses
            </div>
            <p className="text-sm font-bold text-white">{trip.payment_count}</p>
          </div>
        </div>

        {/* Members — total count includes the trip owner */}
        {(() => {
          const totalCount = trip.members.length + 1;
          const avatarSlots = [
            { id: -trip.owner_id, name: trip.owner_name, color: trip.owner_avatar_color },
            ...acceptedMembers.map((m) => ({ id: m.id, name: m.person_name, color: m.person_avatar_color })),
          ];
          return (
          <div className="flex items-center gap-1.5">
            <div className="flex -space-x-2">
              {avatarSlots.slice(0, 5).map((a) => (
                <Avatar
                  key={a.id}
                  name={a.name}
                  color={a.color}
                  size="xs"
                  className="ring-2 ring-bg-secondary"
                />
              ))}
              {totalCount > 5 && (
                <div className="w-6 h-6 rounded-full bg-bg-hover border-2 border-bg-secondary flex items-center justify-center">
                  <span className="text-[9px] text-gray-400">+{totalCount - 5}</span>
                </div>
              )}
            </div>
            <span className="text-xs text-gray-500 ml-1">{totalCount} {totalCount === 1 ? "member" : "members"}</span>
            {pendingCount > 0 && (
              <span className="flex items-center gap-0.5 text-[10px] text-amber-400 ml-1">
                <Clock size={9} /> {pendingCount} pending
              </span>
            )}
          </div>
          );
        })()}
      </GlassCard>
    </Link>
  );
}
