import { useEffect, useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { useForm } from "react-hook-form";
import toast from "react-hot-toast";
import { ArrowLeft, Plane, MapPin, Users, X, Check } from "lucide-react";
import Button from "@/components/ui/Button";
import Input from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Input";
import GlassCard from "@/components/ui/GlassCard";
import Avatar from "@/components/ui/Avatar";
import { tripsApi, peopleApi } from "@/lib/api";
import type { Person } from "@/lib/types";

interface FormData {
  name: string;
  destination: string;
  description: string;
  start_date: string;
  end_date: string;
}

export default function NewTrip() {
  const navigate = useNavigate();
  const [people, setPeople] = useState<Person[]>([]);
  const [selectedMembers, setSelectedMembers] = useState<number[]>([]);
  const [saving, setSaving] = useState(false);

  const { register, handleSubmit, formState: { errors } } = useForm<FormData>();

  useEffect(() => {
    peopleApi.list().then(setPeople);
  }, []);

  function toggleMember(id: number) {
    setSelectedMembers((prev) =>
      prev.includes(id) ? prev.filter((m) => m !== id) : [...prev, id]
    );
  }

  async function onSubmit(data: FormData) {
    setSaving(true);
    try {
      const trip = await tripsApi.create({
        name: data.name,
        destination: data.destination || undefined,
        description: data.description || undefined,
        start_date: data.start_date ? new Date(data.start_date).toISOString() : undefined,
        end_date: data.end_date ? new Date(data.end_date).toISOString() : undefined,
        member_ids: selectedMembers,
      });
      toast.success("Trip created!");
      navigate(`/trips/${trip.id}`);
    } catch {
      toast.error("Failed to create trip");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="p-6 lg:p-8 max-w-2xl mx-auto">
      <div className="flex items-center gap-4 mb-8">
        <Link to="/trips">
          <button className="w-9 h-9 rounded-xl bg-bg-hover hover:bg-bg-card border border-bg-border flex items-center justify-center text-gray-400 hover:text-white transition-colors">
            <ArrowLeft size={16} />
          </button>
        </Link>
        <div>
          <h1 className="text-2xl font-bold text-white">New Trip</h1>
          <p className="text-sm text-gray-400 mt-0.5">Create a trip to track expenses together</p>
        </div>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
        {/* Trip Details */}
        <GlassCard className="space-y-5">
          <h2 className="font-semibold text-white flex items-center gap-2">
            <Plane size={16} className="text-cyan-400" /> Trip Details
          </h2>
          <Input
            label="Trip Name *"
            placeholder="e.g. Goa Trip, Manali 2025"
            error={errors.name?.message}
            {...register("name", { required: "Trip name is required" })}
          />
          <div className="flex items-center gap-2">
            <MapPin size={14} className="text-gray-500 flex-shrink-0 mt-6" />
            <Input
              label="Destination"
              placeholder="e.g. Goa, Himachal Pradesh"
              className="flex-1"
              {...register("destination")}
            />
          </div>
          <Textarea
            label="Description (optional)"
            rows={2}
            placeholder="Any notes about the trip..."
            {...register("description")}
          />
          <div className="grid grid-cols-2 gap-4">
            <Input label="Start Date" type="date" {...register("start_date")} />
            <Input label="End Date" type="date" {...register("end_date")} />
          </div>
        </GlassCard>

        {/* Members */}
        <GlassCard className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-white flex items-center gap-2">
              <Users size={16} className="text-emerald-400" /> Trip Members
              <span className="text-xs text-gray-600 font-normal">(optional)</span>
            </h2>
            {selectedMembers.length > 0 && (
              <span className="text-xs text-emerald-400 font-medium">{selectedMembers.length} selected</span>
            )}
          </div>

          {people.length === 0 ? (
            <div className="text-center py-4">
              <p className="text-sm text-gray-500 mb-3">No people added yet</p>
              <Link to="/people">
                <Button variant="outline" size="sm">Add people first</Button>
              </Link>
            </div>
          ) : (
            <div className="space-y-2">
              {people.map((person) => {
                const selected = selectedMembers.includes(person.id);
                return (
                  <button
                    key={person.id}
                    type="button"
                    onClick={() => toggleMember(person.id)}
                    className={`w-full flex items-center gap-3 p-3 rounded-xl border transition-all text-left ${
                      selected
                        ? "border-emerald-500/40 bg-emerald-500/10"
                        : "border-bg-border bg-bg-hover hover:border-gray-600"
                    }`}
                  >
                    <Avatar name={person.name} color={person.avatar_color} size="sm" />
                    <div className="flex-1 min-w-0">
                      <p className={`text-sm font-medium truncate ${selected ? "text-emerald-300" : "text-white"}`}>
                        {person.name}
                      </p>
                      {person.phone && <p className="text-xs text-gray-500">{person.phone}</p>}
                    </div>
                    <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center flex-shrink-0 transition-all ${
                      selected ? "border-emerald-500 bg-emerald-500" : "border-gray-600"
                    }`}>
                      {selected && <Check size={11} className="text-white" />}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </GlassCard>

        <div className="flex gap-3 pb-6">
          <Link to="/trips" className="flex-1">
            <Button variant="secondary" className="w-full">Cancel</Button>
          </Link>
          <Button type="submit" loading={saving} className="flex-1">
            Create Trip
          </Button>
        </div>
      </form>
    </div>
  );
}
