import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Plus, Plane, MapPin, Calendar, IndianRupee, Users } from "lucide-react";
import Button from "@/components/ui/Button";
import GlassCard from "@/components/ui/GlassCard";
import Avatar from "@/components/ui/Avatar";
import PageHeader from "@/components/ui/PageHeader";
import { tripsApi } from "@/lib/api";
import type { Trip } from "@/lib/types";
import { formatCurrency } from "@/lib/utils";

function formatDateRange(start?: string, end?: string) {
  if (!start && !end) return null;
  const fmt = (d: string) =>
    new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
  if (start && end) return `${fmt(start)} – ${fmt(end)}`;
  if (start) return `From ${fmt(start)}`;
  return `Until ${fmt(end!)}`;
}

export default function TripsPage() {
  const [trips, setTrips] = useState<Trip[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    tripsApi.list().then(setTrips).finally(() => setLoading(false));
  }, []);

  const totalSpent = trips.reduce((s, t) => s + t.total_spent, 0);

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

      {loading ? (
        <div className="flex items-center justify-center h-64">
          <div className="w-8 h-8 border-2 border-purple-500 border-t-transparent rounded-full animate-spin" />
        </div>
      ) : trips.length === 0 ? (
        <div className="text-center py-24">
          <Plane size={48} className="mx-auto text-gray-700 mb-4" />
          <p className="text-gray-400 font-medium mb-2">No trips yet</p>
          <p className="text-gray-600 text-sm mb-6">Create a trip to track expenses separately</p>
          <Link to="/trips/new">
            <Button icon={<Plus size={16} />}>Create first trip</Button>
          </Link>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {trips.map((trip) => {
            const dateRange = formatDateRange(trip.start_date, trip.end_date);
            return (
              <Link key={trip.id} to={`/trips/${trip.id}`}>
                <GlassCard className="hover:shadow-card cursor-pointer p-5 group">
                  {/* Header */}
                  <div className="flex items-start gap-3 mb-4">
                    <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-cyan-500/20 to-blue-600/20 border border-cyan-500/20 flex items-center justify-center flex-shrink-0">
                      <Plane size={20} className="text-cyan-400" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <h3 className="font-semibold text-white text-base leading-tight truncate">{trip.name}</h3>
                      {trip.destination && (
                        <div className="flex items-center gap-1 mt-0.5 text-xs text-gray-400">
                          <MapPin size={10} />
                          <span className="truncate">{trip.destination}</span>
                        </div>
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

                  {/* Members */}
                  {trip.members.length > 0 ? (
                    <div className="flex items-center gap-1.5">
                      <div className="flex -space-x-2">
                        {trip.members.slice(0, 5).map((m) => (
                          <Avatar
                            key={m.id}
                            name={m.person_name}
                            color={m.person_avatar_color}
                            size="xs"
                            className="ring-2 ring-bg-secondary"
                          />
                        ))}
                        {trip.members.length > 5 && (
                          <div className="w-6 h-6 rounded-full bg-bg-hover border-2 border-bg-secondary flex items-center justify-center">
                            <span className="text-[9px] text-gray-400">+{trip.members.length - 5}</span>
                          </div>
                        )}
                      </div>
                      <span className="text-xs text-gray-500 ml-1">{trip.members.length} {trip.members.length === 1 ? "member" : "members"}</span>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5 text-xs text-gray-600">
                      <Users size={12} /> No members added
                    </div>
                  )}
                </GlassCard>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
