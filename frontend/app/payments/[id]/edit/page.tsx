import { useEffect, useRef, useState } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { useForm } from "react-hook-form";
import toast from "react-hot-toast";
import { ArrowLeft, Plane, ImageIcon, FileType, Upload, X } from "lucide-react";
import Button from "@/components/ui/Button";
import Input from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Input";
import GlassCard from "@/components/ui/GlassCard";
import SplitCalculator, { SplitEntry } from "@/components/payments/SplitCalculator";
import { paymentsApi, categoriesApi, methodsApi, peopleApi, tripsApi, imageUrl } from "@/lib/api";
import type { Category, PaymentMethod, Person, Payment, Trip } from "@/lib/types";
import { getMethodIcon } from "@/lib/utils";
import { cn } from "@/lib/utils";
import { format } from "date-fns";

interface FormData {
  amount: number;
  description: string;
  merchant: string;
  date: string;
  notes: string;
}

export default function EditPayment() {
  const { id } = useParams() as { id: string };
  const navigate = useNavigate();
  const [payment, setPayment] = useState<Payment | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [methods, setMethods] = useState<PaymentMethod[]>([]);
  const [people, setPeople] = useState<Person[]>([]);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [splits, setSplits] = useState<SplitEntry[]>([]);
  const [isSplit, setIsSplit] = useState(false);
  const [saving, setSaving] = useState(false);

  const [selectedCatId, setSelectedCatId] = useState<number | null>(null);
  const [selectedMethodId, setSelectedMethodId] = useState<number | null>(null);
  const [selectedTripId, setSelectedTripId] = useState<number | null>(null);

  const selectedTrip = trips.find((t) => t.id === selectedTripId) ?? null;
  const splitPeople = selectedTrip
    ? people.filter((p) =>
        selectedTrip.members.some((m) => m.person_id === p.id) ||
        (p.canonical_for_user_id != null && p.canonical_for_user_id === selectedTrip.owner_id)
      )
    : people;

  // Bill image state
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { register, handleSubmit, reset, watch, formState: { errors } } = useForm<FormData>();
  const amount = watch("amount");

  useEffect(() => {
    Promise.all([
      paymentsApi.get(Number(id)),
      categoriesApi.list(),
      methodsApi.list(),
      peopleApi.list(),
      tripsApi.list(),
    ]).then(([p, c, m, pe, t]) => {
      setPayment(p);
      setCategories(c);
      setMethods(m);
      setPeople(pe);
      setTrips(t);
      setIsSplit(p.is_split);
      setSelectedCatId(p.category_id ?? null);
      setSelectedMethodId(p.payment_method_id ?? null);
      setSelectedTripId(p.trip_id ?? null);
      setSplits(p.splits.map((s) => ({ person_id: s.person_id, amount: s.amount, notes: s.notes })));
      reset({
        amount: p.amount,
        description: p.description,
        merchant: p.merchant || "",
        date: format(new Date(p.date), "yyyy-MM-dd'T'HH:mm"),
        notes: p.notes || "",
      });
    });
  }, [id, reset]);

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const ext = file.name.split(".").pop()?.toLowerCase();
    if (!["jpg", "jpeg", "png", "webp", "pdf"].includes(ext || "")) {
      toast.error("Only JPG, PNG, WEBP, or PDF allowed");
      return;
    }
    setPendingFile(file);
    if (file.type.startsWith("image/")) {
      setPreviewUrl(URL.createObjectURL(file));
    } else {
      setPreviewUrl(null);
    }
  }

  function clearPendingFile() {
    setPendingFile(null);
    setPreviewUrl(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  async function onSubmit(data: FormData) {
    setSaving(true);
    try {
      await paymentsApi.update(Number(id), {
        amount: Number(data.amount),
        description: data.description,
        merchant: data.merchant || undefined,
        date: new Date(data.date).toISOString(),
        category_id: selectedCatId ?? null,
        payment_method_id: selectedMethodId ?? null,
        trip_id: selectedTripId ?? null,
        notes: data.notes || undefined,
        is_split: isSplit && splits.length > 0,
        splits: isSplit ? splits : [],
      });

      if (pendingFile) {
        await paymentsApi.uploadImage(Number(id), pendingFile);
      }

      toast.success("Payment updated!");
      navigate(`/payments/${id}`);
    } catch {
      toast.error("Failed to update payment");
    } finally {
      setSaving(false);
    }
  }

  if (!payment) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="w-8 h-8 border-2 border-purple-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  const existingBill = payment.bill_image_path;
  const existingIsPdf = existingBill?.toLowerCase().includes(".pdf");
  const existingUrl = imageUrl(existingBill);

  return (
    <div className="p-6 lg:p-8 max-w-3xl mx-auto">
      <div className="flex items-center gap-4 mb-8">
        <Link to={`/payments/${id}`}>
          <button className="w-9 h-9 rounded-xl bg-bg-hover hover:bg-bg-card border border-bg-border flex items-center justify-center text-gray-400 hover:text-white transition-colors">
            <ArrowLeft size={16} />
          </button>
        </Link>
        <h1 className="text-2xl font-bold text-white">Edit Payment</h1>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
        <GlassCard className="space-y-4">
          <Input label="Amount (₹)" type="number" step="0.01" error={errors.amount?.message}
            {...register("amount", { required: true, min: 0.01 })} />
          <Input label="Description" error={errors.description?.message}
            {...register("description", { required: true })} />
          <Input label="Merchant" {...register("merchant")} />
          <Input label="Date & Time" type="datetime-local" {...register("date", { required: true })} />
          <Textarea label="Notes" rows={2} {...register("notes")} />
        </GlassCard>

        {/* ── Category ── */}
        <GlassCard className="space-y-3">
          <h2 className="font-medium text-white text-sm">Category</h2>
          <div className="grid grid-cols-4 gap-2">
            {categories.map((cat) => {
              const active = selectedCatId === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCatId(active ? null : cat.id)}
                  className="flex flex-col items-center gap-1 p-2 rounded-xl border transition-all text-center"
                  style={
                    active
                      ? { borderColor: `${cat.color}70`, backgroundColor: `${cat.color}18`, boxShadow: `0 0 0 2px ${cat.color}40` }
                      : { borderColor: "rgba(255,255,255,0.07)", backgroundColor: "#191930" }
                  }
                >
                  <span className="text-xl">{cat.icon}</span>
                  <span className="text-[9px] font-medium leading-tight transition-colors"
                    style={{ color: active ? cat.color : "#9ca3af" }}>
                    {cat.name}
                  </span>
                </button>
              );
            })}
          </div>
          {selectedCatId && (
            <p className="text-xs text-gray-500">
              Selected: <span className="text-white font-medium">
                {categories.find((c) => c.id === selectedCatId)?.icon}{" "}
                {categories.find((c) => c.id === selectedCatId)?.name}
              </span>
              <button type="button" onClick={() => setSelectedCatId(null)} className="ml-2 text-gray-600 hover:text-red-400 transition-colors">✕ clear</button>
            </p>
          )}
        </GlassCard>

        {/* ── Payment Method ── */}
        <GlassCard className="space-y-3">
          <h2 className="font-medium text-white text-sm">Payment Method</h2>
          <div className="grid grid-cols-2 gap-2">
            {methods.map((m) => {
              const active = selectedMethodId === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setSelectedMethodId(active ? null : m.id)}
                  className="flex items-center gap-2 p-2.5 rounded-xl border transition-all text-left"
                  style={
                    active
                      ? { borderColor: "rgba(6,182,212,0.6)", backgroundColor: "rgba(6,182,212,0.1)", boxShadow: "0 0 0 1px rgba(6,182,212,0.3)" }
                      : { borderColor: "rgba(255,255,255,0.07)", backgroundColor: "#191930" }
                  }
                >
                  <span>{getMethodIcon(m.type)}</span>
                  <div className="min-w-0 flex-1">
                    <p className={cn("text-xs font-medium truncate", active ? "text-cyan-300" : "text-white")}>{m.name}</p>
                    <p className="text-[10px] text-gray-500">{m.type}</p>
                  </div>
                  {active && (
                    <div className="w-3.5 h-3.5 rounded-full bg-cyan-500 flex items-center justify-center flex-shrink-0">
                      <div className="w-1.5 h-1.5 rounded-full bg-white" />
                    </div>
                  )}
                </button>
              );
            })}
          </div>
          {selectedMethodId && (
            <p className="text-xs text-gray-500">
              Selected: <span className="text-white font-medium">
                {getMethodIcon(methods.find((m) => m.id === selectedMethodId)?.type || "")}{" "}
                {methods.find((m) => m.id === selectedMethodId)?.name}
              </span>
              <button type="button" onClick={() => setSelectedMethodId(null)} className="ml-2 text-gray-600 hover:text-red-400 transition-colors">✕ clear</button>
            </p>
          )}
        </GlassCard>

        {/* ── Trip ── */}
        {trips.length > 0 && (
          <GlassCard className="space-y-3">
            <h2 className="font-medium text-white text-sm flex items-center gap-2">
              <Plane size={14} className="text-cyan-400" /> Part of a Trip
            </h2>
            <div className="space-y-1.5">
              {trips.map((trip) => {
                const active = selectedTripId === trip.id;
                return (
                  <button
                    key={trip.id}
                    type="button"
                    onClick={() => { setSelectedTripId(active ? null : trip.id); setSplits([]); }}
                    className="flex items-center gap-3 w-full p-2.5 rounded-xl border transition-all text-left"
                    style={
                      active
                        ? { borderColor: "rgba(6,182,212,0.6)", backgroundColor: "rgba(6,182,212,0.1)", boxShadow: "0 0 0 1px rgba(6,182,212,0.3)" }
                        : { borderColor: "rgba(255,255,255,0.07)", backgroundColor: "#191930" }
                    }
                  >
                    <Plane size={13} className={active ? "text-cyan-400" : "text-gray-500"} />
                    <div className="flex-1 min-w-0">
                      <p className={cn("text-xs font-medium truncate", active ? "text-cyan-300" : "text-white")}>{trip.name}</p>
                      {trip.destination && <p className="text-[10px] text-gray-500 truncate">{trip.destination}</p>}
                    </div>
                    {active && (
                      <div className="w-3.5 h-3.5 rounded-full bg-cyan-500 flex items-center justify-center flex-shrink-0">
                        <div className="w-1.5 h-1.5 rounded-full bg-white" />
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
            {selectedTripId && (
              <p className="text-xs text-gray-500">
                Trip: <span className="text-white font-medium">{trips.find((t) => t.id === selectedTripId)?.name}</span>
                <button type="button" onClick={() => setSelectedTripId(null)} className="ml-2 text-gray-600 hover:text-red-400 transition-colors">✕ clear</button>
              </p>
            )}
          </GlassCard>
        )}

        {/* ── Bill Attachment ── */}
        <GlassCard className="space-y-3">
          <h2 className="font-medium text-white text-sm flex items-center gap-2">
            <ImageIcon size={14} className="text-orange-400" /> Bill Attachment
          </h2>

          {/* Show existing bill if no pending replacement */}
          {existingBill && !pendingFile && (
            <div className="rounded-xl border border-bg-border overflow-hidden">
              {existingIsPdf ? (
                <div className="flex items-center gap-3 p-3 bg-bg-hover">
                  <div className="w-10 h-10 rounded-lg bg-red-500/15 flex items-center justify-center flex-shrink-0">
                    <FileType size={20} className="text-red-400" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-white">Existing PDF bill</p>
                    <a href={existingUrl} target="_blank" rel="noopener noreferrer"
                      className="text-xs text-cyan-400 hover:underline">
                      Open in new tab ↗
                    </a>
                  </div>
                </div>
              ) : (
                <img src={existingUrl} alt="Current bill" className="w-full h-40 object-cover" />
              )}
              <p className="text-xs text-gray-500 px-3 py-2 bg-bg-card">
                Upload a new file below to replace this bill
              </p>
            </div>
          )}

          {/* Pending file preview */}
          {pendingFile && (
            <div className="rounded-xl border border-purple-500/30 bg-purple-500/5 overflow-hidden">
              {previewUrl ? (
                <img src={previewUrl} alt="Preview" className="w-full h-40 object-cover" />
              ) : (
                <div className="flex items-center gap-3 p-3">
                  <div className="w-10 h-10 rounded-lg bg-red-500/15 flex items-center justify-center flex-shrink-0">
                    <FileType size={20} className="text-red-400" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-white truncate">{pendingFile.name}</p>
                    <p className="text-xs text-gray-500">{(pendingFile.size / 1024).toFixed(0)} KB</p>
                  </div>
                </div>
              )}
              <div className="flex items-center justify-between px-3 py-2 bg-bg-card">
                <p className="text-xs text-purple-400">New file selected — will upload on save</p>
                <button type="button" onClick={clearPendingFile}
                  className="text-gray-500 hover:text-red-400 transition-colors">
                  <X size={14} />
                </button>
              </div>
            </div>
          )}

          <label className="flex items-center gap-3 p-3 rounded-xl border border-dashed border-bg-border hover:border-purple-500/50 hover:bg-purple-500/5 cursor-pointer transition-all">
            <Upload size={16} className="text-gray-400" />
            <span className="text-sm text-gray-400">
              {existingBill ? "Replace bill (JPG, PNG, WEBP, PDF)" : "Attach bill (JPG, PNG, WEBP, PDF)"}
            </span>
            <input
              ref={fileInputRef}
              type="file"
              accept=".jpg,.jpeg,.png,.webp,.pdf"
              className="hidden"
              onChange={handleFileChange}
            />
          </label>
        </GlassCard>

        {/* ── Split ── */}
        <GlassCard className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-medium text-white text-sm">Split Payment</h2>
            <label className="relative inline-flex items-center cursor-pointer">
              <input type="checkbox" checked={isSplit}
                onChange={(e) => { setIsSplit(e.target.checked); if (!e.target.checked) setSplits([]); }}
                className="sr-only peer" />
              <div className="w-10 h-5 bg-bg-hover rounded-full peer peer-checked:bg-purple-600 transition-colors">
                <div className="absolute left-0.5 top-0.5 w-4 h-4 bg-white rounded-full transition-transform peer-checked:translate-x-5" />
              </div>
            </label>
          </div>
          {isSplit && (
            splitPeople.length === 0 ? (
              selectedTrip ? (
                <div className="text-center py-4">
                  <p className="text-sm text-gray-500 mb-1">No members in this trip yet</p>
                  <p className="text-xs text-gray-600">Add members to the trip to split with them</p>
                </div>
              ) : null
            ) : (
              <>
                {selectedTrip && (
                  <p className="text-xs text-cyan-500/80 flex items-center gap-1.5">
                    <Plane size={10} /> Showing {splitPeople.length} member{splitPeople.length !== 1 ? "s" : ""} of {selectedTrip.name}
                  </p>
                )}
                <SplitCalculator total={Number(amount) || 0} people={splitPeople} value={splits} onChange={setSplits} />
              </>
            )
          )}
        </GlassCard>

        <div className="flex gap-3 pb-6">
          <Link to={`/payments/${id}`} className="flex-1">
            <Button variant="secondary" className="w-full">Cancel</Button>
          </Link>
          <Button type="submit" loading={saving} className="flex-1">Save Changes</Button>
        </div>
      </form>
    </div>
  );
}
