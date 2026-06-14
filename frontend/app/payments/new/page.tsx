import { useEffect, useState } from "react";
import { useNavigate, useSearchParams, Link } from "react-router-dom";
import { useForm } from "react-hook-form";
import toast from "react-hot-toast";
import {
  ArrowLeft, IndianRupee, FileText, Tag,
  Wallet, Users, ImageIcon, X, FileType, Plane, Zap,
} from "lucide-react";
import Button from "@/components/ui/Button";
import Input from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Input";
import GlassCard from "@/components/ui/GlassCard";
import SplitCalculator, { SplitEntry } from "@/components/payments/SplitCalculator";
import { paymentsApi, categoriesApi, methodsApi, peopleApi, tripsApi } from "@/lib/api";
import type { Category, PaymentMethod, Person, Trip } from "@/lib/types";
import { useAuth } from "@/lib/auth";
import { getMethodIcon } from "@/lib/utils";
import { cn } from "@/lib/utils";

interface FormData {
  amount: number;
  description: string;
  merchant: string;
  date: string;
  notes: string;
}

export default function NewPayment() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user: authUser } = useAuth();
  const [categories, setCategories] = useState<Category[]>([]);
  const [methods, setMethods] = useState<PaymentMethod[]>([]);
  const [people, setPeople] = useState<Person[]>([]);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [splits, setSplits] = useState<SplitEntry[]>([]);
  const [selectedTripId, setSelectedTripId] = useState<number | null>(null);
  const [isSplit, setIsSplit] = useState(false);
  const [splitIncludeMe, setSplitIncludeMe] = useState(false);

  const selectedTrip = trips.find((t) => t.id === selectedTripId) ?? null;
  // Build split people from trip members plus the trip owner (the owner has no
  // TripMember row of their own), excluding the current user (payer) — the payer
  // is represented by the "You (me)" toggle in SplitCalculator, not a person entry.
  const splitPeople: Person[] = selectedTrip
    ? (() => {
        const resolve = (personId: number, name: string, avatarColor: string): Person => {
          const found = people.find((p) => p.id === personId);
          if (found) return found;
          return {
            id: personId,
            name,
            avatar_color: avatarColor,
            total_owed: 0,
            is_canonical: true,
            created_at: "",
          } as Person;
        };

        const result: Person[] = [];
        if (selectedTrip.owner_id !== authUser?.id && selectedTrip.owner_person_id) {
          result.push(resolve(selectedTrip.owner_person_id, selectedTrip.owner_name, selectedTrip.owner_avatar_color));
        }
        for (const m of selectedTrip.members) {
          if (m.linked_user_id === authUser?.id) continue;
          result.push(resolve(m.person_id, m.person_name, m.person_avatar_color));
        }
        return result;
      })()
    : people;
  const [saving, setSaving] = useState(false);

  // Controlled selection state — avoids unreliable CSS :has() tricks
  const [selectedCatId, setSelectedCatId] = useState<number | null>(null);
  const [selectedMethodId, setSelectedMethodId] = useState<number | null>(null);

  // Bill file state
  const [billFile, setBillFile] = useState<File | null>(null);
  const [billPreview, setBillPreview] = useState<string | null>(null); // null for PDFs

  const [splitCalcKey, setSplitCalcKey] = useState(0);

  const { register, handleSubmit, watch, formState: { errors } } = useForm<FormData>({
    defaultValues: {
      date: (() => {
        const n = new Date();
        const p = (v: number) => String(v).padStart(2, "0");
        return `${n.getFullYear()}-${p(n.getMonth() + 1)}-${p(n.getDate())}T${p(n.getHours())}:${p(n.getMinutes())}`;
      })(),
    },
  });
  const amount = watch("amount");

  useEffect(() => {
    Promise.all([categoriesApi.list(), methodsApi.list(), peopleApi.list(), tripsApi.list()]).then(([c, m, p, t]) => {
      setCategories(c);
      setMethods(m);
      setPeople(p);
      setTrips(t);

      const tripParam = searchParams.get("trip");
      if (tripParam) {
        const tripId = Number(tripParam);
        if (t.some((trip) => trip.id === tripId)) setSelectedTripId(tripId);
      }
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleImageChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setBillFile(file);
    if (file.type === "application/pdf") {
      setBillPreview(null); // PDFs can't be shown as <img>
    } else {
      setBillPreview(URL.createObjectURL(file));
    }
    // Reset the input so the same file can be re-selected after removal
    e.target.value = "";
  }

  function removeBill() {
    setBillFile(null);
    setBillPreview(null);
  }

  async function onSubmit(data: FormData) {
    setSaving(true);
    try {
      const payment = await paymentsApi.create({
        amount: Number(data.amount),
        description: data.description,
        merchant: data.merchant || undefined,
        date: new Date(data.date).toISOString(),
        category_id: selectedCatId ?? undefined,
        payment_method_id: selectedMethodId ?? undefined,
        trip_id: selectedTripId ?? undefined,
        notes: data.notes || undefined,
        is_split: isSplit && splits.length > 0,
        splits: isSplit ? splits : [],
      });

      if (billFile) {
        await paymentsApi.uploadImage(payment.id, billFile);
      }

      toast.success("Payment added!");
      const tripParam = searchParams.get("trip");
      if (tripParam) {
        navigate(`/trips/${tripParam}`);
      } else {
        navigate(`/payments/${payment.id}`);
      }
    } catch {
      toast.error("Failed to save payment");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="p-6 lg:p-8 max-w-3xl mx-auto">
      <div className="flex items-center gap-4 mb-8">
        <Link to="/payments">
          <button className="w-9 h-9 rounded-xl bg-bg-hover hover:bg-bg-card border border-bg-border flex items-center justify-center text-gray-400 hover:text-white transition-colors">
            <ArrowLeft size={16} />
          </button>
        </Link>
        <div>
          <h1 className="text-2xl font-bold text-white">New Payment</h1>
          <p className="text-sm text-gray-400 mt-0.5">Record a new expense</p>
        </div>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
        {/* Amount hero */}
        <GlassCard gradient>
          <div className="text-center space-y-2">
            <p className="text-xs text-gray-500 uppercase tracking-wider font-medium">Amount</p>
            <div className="flex items-center justify-center gap-3">
              <IndianRupee size={32} className="text-purple-400" />
              <input
                {...register("amount", { required: "Amount is required", min: { value: 0.01, message: "Must be > 0" } })}
                type="number"
                step="0.01"
                placeholder="0.00"
                className="bg-transparent text-5xl font-bold text-white outline-none w-48 text-center tabular placeholder:text-gray-700"
              />
            </div>
            {errors.amount && <p className="text-xs text-red-400">{errors.amount.message}</p>}
          </div>
        </GlassCard>

        {/* Core fields */}
        <GlassCard className="space-y-5">
          <h2 className="font-semibold text-white flex items-center gap-2">
            <FileText size={16} className="text-purple-400" /> Details
          </h2>
          <Input label="Description" placeholder="e.g. Dinner at Zomato" error={errors.description?.message}
            {...register("description", { required: "Description is required" })} />
          <Input label="Merchant / Where" placeholder="e.g. Zomato, Amazon, etc." {...register("merchant")} />
          <Input label="Date & Time" type="datetime-local" error={errors.date?.message}
            {...register("date", { required: "Date is required" })} />
          <Textarea label="Notes (optional)" placeholder="Any additional details..." rows={2} {...register("notes")} />
        </GlassCard>

        {/* ── Category ── */}
        <GlassCard className="space-y-4">
          <h2 className="font-semibold text-white flex items-center gap-2">
            <Tag size={16} className="text-pink-400" /> Category
          </h2>
          <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
            {categories.map((cat) => {
              const active = selectedCatId === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCatId(active ? null : cat.id)}
                  className={cn(
                    "flex flex-col items-center gap-1.5 p-3 rounded-xl border transition-all text-center",
                    active ? "ring-2" : "border-bg-border bg-bg-hover hover:border-gray-600"
                  )}
                  style={
                    active
                      ? { borderColor: `${cat.color}70`, backgroundColor: `${cat.color}18`, boxShadow: `0 0 0 2px ${cat.color}40` }
                      : undefined
                  }
                >
                  <span className="text-2xl">{cat.icon}</span>
                  <span
                    className={cn("text-[10px] font-medium leading-tight transition-colors", active ? "text-white" : "text-gray-400")}
                    style={active ? { color: cat.color } : undefined}
                  >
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
              <button type="button" onClick={() => setSelectedCatId(null)} className="ml-2 text-gray-600 hover:text-red-400 transition-colors">
                ✕ clear
              </button>
            </p>
          )}
        </GlassCard>

        {/* ── Payment Method ── */}
        <GlassCard className="space-y-4">
          <h2 className="font-semibold text-white flex items-center gap-2">
            <Wallet size={16} className="text-cyan-400" /> Payment Method
          </h2>
          {methods.length === 0 ? (
            <div className="text-center py-4">
              <p className="text-sm text-gray-500 mb-3">No payment methods added yet</p>
              <Link to="/payment-methods"><Button variant="outline" size="sm">Add a method</Button></Link>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-2">
                {methods.map((m) => {
                  const active = selectedMethodId === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setSelectedMethodId(active ? null : m.id)}
                      className={cn(
                        "flex items-center gap-3 p-3 rounded-xl border transition-all text-left",
                        active
                          ? "border-cyan-500/60 bg-cyan-500/12 ring-1 ring-cyan-500/30"
                          : "border-bg-border bg-bg-hover hover:border-gray-600"
                      )}
                    >
                      <span className="text-xl flex-shrink-0">{getMethodIcon(m.type)}</span>
                      <div className="min-w-0">
                        <p className={cn("text-xs font-medium truncate", active ? "text-cyan-300" : "text-white")}>
                          {m.name}
                        </p>
                        <p className="text-[10px] text-gray-500">{m.type}</p>
                      </div>
                      {active && (
                        <div className="ml-auto w-4 h-4 rounded-full bg-cyan-500 flex items-center justify-center flex-shrink-0">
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
                  <button type="button" onClick={() => setSelectedMethodId(null)} className="ml-2 text-gray-600 hover:text-red-400 transition-colors">
                    ✕ clear
                  </button>
                </p>
              )}
            </>
          )}
        </GlassCard>

        {/* ── Trip ── */}
        {trips.length > 0 && (
          <GlassCard className="space-y-4">
            <h2 className="font-semibold text-white flex items-center gap-2">
              <Plane size={16} className="text-cyan-400" /> Part of a Trip
              <span className="text-xs text-gray-600 font-normal">(optional)</span>
            </h2>
            <div className="grid grid-cols-1 gap-2">
              {trips.map((trip) => {
                const active = selectedTripId === trip.id;
                return (
                  <button
                    key={trip.id}
                    type="button"
                    onClick={() => { setSelectedTripId(active ? null : trip.id); setSplits([]); setSplitIncludeMe(false); }}
                    className={cn(
                      "flex items-center gap-3 p-3 rounded-xl border transition-all text-left",
                      active
                        ? "border-cyan-500/60 bg-cyan-500/12 ring-1 ring-cyan-500/30"
                        : "border-bg-border bg-bg-hover hover:border-gray-600"
                    )}
                  >
                    <div className={cn(
                      "w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0",
                      active ? "bg-cyan-500/20" : "bg-bg-card"
                    )}>
                      <Plane size={14} className={active ? "text-cyan-400" : "text-gray-500"} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className={cn("text-sm font-medium truncate", active ? "text-cyan-300" : "text-white")}>
                        {trip.name}
                      </p>
                      {trip.destination && (
                        <p className="text-[10px] text-gray-500 truncate">{trip.destination}</p>
                      )}
                    </div>
                    {active && (
                      <div className="ml-auto w-4 h-4 rounded-full bg-cyan-500 flex items-center justify-center flex-shrink-0">
                        <div className="w-1.5 h-1.5 rounded-full bg-white" />
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
            {selectedTripId && (
              <p className="text-xs text-gray-500">
                Selected: <span className="text-white font-medium">
                  {trips.find((t) => t.id === selectedTripId)?.name}
                </span>
                <button type="button" onClick={() => setSelectedTripId(null)} className="ml-2 text-gray-600 hover:text-red-400 transition-colors">
                  ✕ clear
                </button>
              </p>
            )}
          </GlassCard>
        )}

        {/* ── Split ── */}
        <GlassCard className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-white flex items-center gap-2">
              <Users size={16} className="text-emerald-400" /> Split Payment
            </h2>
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
              <div className="text-center py-4">
                {selectedTrip ? (
                  <>
                    <p className="text-sm text-gray-500 mb-1">No members in this trip yet</p>
                    <p className="text-xs text-gray-600">Add members to the trip first to split with them</p>
                  </>
                ) : (
                  <>
                    <p className="text-sm text-gray-500 mb-3">No people added yet</p>
                    <Link to="/people"><Button variant="outline" size="sm">Add people</Button></Link>
                  </>
                )}
              </div>
            ) : (
              <>
                {selectedTrip && (
                  <div className="flex items-center justify-between -mt-1">
                    <p className="text-xs text-cyan-500/80 flex items-center gap-1.5">
                      <Plane size={10} /> Showing {splitPeople.length} member{splitPeople.length !== 1 ? "s" : ""} of {selectedTrip.name}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        const total = Number(amount) || 0;
                        // n = others + 1 for "me" (the payer)
                        const others = splitPeople.length;
                        const n = others + 1;
                        if (!total || !others) return;
                        const each = parseFloat((total / n).toFixed(2));
                        const equalSplits = splitPeople.map((p, i) => ({
                          person_id: p.id,
                          amount: i === others - 1 ? parseFloat((total - each * others).toFixed(2)) : each,
                        }));
                        setSplits(equalSplits);
                        setSplitIncludeMe(true);
                        setSplitCalcKey((k) => k + 1);
                      }}
                      className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 text-[11px] font-medium transition-all border border-emerald-500/20"
                    >
                      <Zap size={10} /> Split equally among all
                    </button>
                  </div>
                )}
                <SplitCalculator key={splitCalcKey} total={Number(amount) || 0} people={splitPeople} value={splits} onChange={setSplits} initialIncludeMe={splitIncludeMe} />
              </>
            )
          )}
        </GlassCard>

        {/* ── Bill Image / PDF ── */}
        <GlassCard className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-white flex items-center gap-2">
              <ImageIcon size={16} className="text-orange-400" /> Bill Image
              <span className="text-xs text-gray-600 font-normal">(optional)</span>
            </h2>
            {billFile && (
              <button
                type="button"
                onClick={removeBill}
                className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-red-500/10 hover:bg-red-500/20 text-red-400 text-xs font-medium transition-all"
              >
                <X size={12} /> Remove
              </button>
            )}
          </div>

          {billFile ? (
            <div className="rounded-xl overflow-hidden border border-bg-border">
              {billPreview ? (
                <label className="cursor-pointer block relative group">
                  <input type="file" accept="image/*,.pdf" onChange={handleImageChange} className="sr-only" />
                  <img src={billPreview} alt="bill" className="w-full h-52 object-cover" />
                  <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                    <p className="text-white text-sm font-medium">Click to replace</p>
                  </div>
                </label>
              ) : (
                <label className="cursor-pointer block">
                  <input type="file" accept="image/*,.pdf" onChange={handleImageChange} className="sr-only" />
                  <div className="flex items-center gap-4 p-5 bg-red-500/5 hover:bg-red-500/10 transition-colors">
                    <div className="w-12 h-12 rounded-xl bg-red-500/15 flex items-center justify-center flex-shrink-0">
                      <FileType size={22} className="text-red-400" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-white truncate">{billFile.name}</p>
                      <p className="text-xs text-gray-500 mt-0.5">
                        PDF · {(billFile.size / 1024).toFixed(0)} KB · Click to replace
                      </p>
                    </div>
                  </div>
                </label>
              )}
            </div>
          ) : (
            <label className="cursor-pointer block">
              <input type="file" accept="image/*,.pdf" onChange={handleImageChange} className="sr-only" />
              <div className="border-2 border-dashed border-bg-border rounded-xl p-8 text-center hover:border-purple-500/40 hover:bg-purple-500/5 transition-all">
                <ImageIcon size={28} className="mx-auto text-gray-600 mb-2" />
                <p className="text-sm text-gray-400">Click to upload bill</p>
                <p className="text-xs text-gray-600 mt-1">JPG, PNG, WebP, or PDF</p>
              </div>
            </label>
          )}
        </GlassCard>

        {/* Submit */}
        <div className="flex gap-3 pb-6">
          <Link to="/payments" className="flex-1">
            <Button variant="secondary" className="w-full">Cancel</Button>
          </Link>
          <Button type="submit" loading={saving} className="flex-1">
            Save Payment
          </Button>
        </div>
      </form>
    </div>
  );
}
