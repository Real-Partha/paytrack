import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { useForm } from "react-hook-form";
import toast from "react-hot-toast";
import { ArrowLeft, Plane, MapPin, ShieldCheck } from "lucide-react";
import Button from "@/components/ui/Button";
import Input from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Input";
import GlassCard from "@/components/ui/GlassCard";
import { tripsApi } from "@/lib/api";

interface FormData {
  name: string;
  destination: string;
  description: string;
  start_date: string;
  end_date: string;
}

export default function NewTrip() {
  const navigate = useNavigate();
  const [saving, setSaving] = useState(false);

  const { register, handleSubmit, formState: { errors } } = useForm<FormData>();

  async function onSubmit(data: FormData) {
    setSaving(true);
    try {
      const trip = await tripsApi.create({
        name: data.name,
        destination: data.destination || undefined,
        description: data.description || undefined,
        start_date: data.start_date ? new Date(data.start_date).toISOString() : undefined,
        end_date: data.end_date ? new Date(data.end_date).toISOString() : undefined,
        member_usernames: [],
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

        <div className="flex items-start gap-3 px-4 py-3 rounded-xl bg-purple-500/5 border border-purple-500/15 text-xs text-gray-400">
          <ShieldCheck size={14} className="text-purple-400 flex-shrink-0 mt-0.5" />
          Trip members can be added after creation by searching their PayTrack @username.
        </div>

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
