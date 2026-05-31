"use client";
import { useEffect, useState } from "react";
import { Plus, Wallet, Pencil, Trash2, CreditCard, Smartphone, Banknote, Building2 } from "lucide-react";
import Button from "@/components/ui/Button";
import Modal from "@/components/ui/Modal";
import GlassCard from "@/components/ui/GlassCard";
import PageHeader from "@/components/ui/PageHeader";
import Input from "@/components/ui/Input";
import Select from "@/components/ui/Select";
import Badge from "@/components/ui/Badge";
import { methodsApi } from "@/lib/api";
import type { PaymentMethod } from "@/lib/types";
import { getMethodIcon } from "@/lib/utils";
import toast from "react-hot-toast";
import { useForm } from "react-hook-form";
import { cn } from "@/lib/utils";

interface FormData {
  type: string;
  name: string;
  upi_id: string;
  card_last4: string;
  card_type: string;
  bank_name: string;
}

const TYPE_CONFIG: Record<string, { icon: React.ReactNode; color: string; gradient: string }> = {
  UPI: { icon: <Smartphone size={22} />, color: "#06b6d4", gradient: "from-cyan-500 to-blue-600" },
  CARD: { icon: <CreditCard size={22} />, color: "#7c3aed", gradient: "from-purple-500 to-violet-600" },
  CASH: { icon: <Banknote size={22} />, color: "#10b981", gradient: "from-emerald-500 to-teal-600" },
  NETBANKING: { icon: <Building2 size={22} />, color: "#f59e0b", gradient: "from-amber-500 to-orange-600" },
};

const CARD_BRANDS = [
  { value: "VISA", label: "Visa" },
  { value: "MASTERCARD", label: "Mastercard" },
  { value: "AMEX", label: "American Express" },
  { value: "RUPAY", label: "RuPay" },
  { value: "OTHER", label: "Other" },
];

export default function PaymentMethodsPage() {
  const [methods, setMethods] = useState<PaymentMethod[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editMethod, setEditMethod] = useState<PaymentMethod | null>(null);
  const [saving, setSaving] = useState(false);

  const { register, handleSubmit, reset, watch, formState: { errors } } = useForm<FormData>({
    defaultValues: { type: "UPI" },
  });
  const selectedType = watch("type");

  const load = () => methodsApi.list().then(setMethods).finally(() => setLoading(false));
  useEffect(() => { load(); }, []);

  function openAdd() {
    setEditMethod(null);
    reset({ type: "UPI", name: "", upi_id: "", card_last4: "", card_type: "VISA", bank_name: "" });
    setModalOpen(true);
  }

  function openEdit(m: PaymentMethod, e: React.MouseEvent) {
    e.stopPropagation();
    setEditMethod(m);
    reset({
      type: m.type,
      name: m.name,
      upi_id: m.upi_id || "",
      card_last4: m.card_last4 || "",
      card_type: m.card_type || "VISA",
      bank_name: m.bank_name || "",
    });
    setModalOpen(true);
  }

  async function onSubmit(data: FormData) {
    setSaving(true);
    try {
      const payload = {
        type: data.type,
        name: data.name,
        upi_id: data.type === "UPI" ? data.upi_id : undefined,
        card_last4: data.type === "CARD" ? data.card_last4 : undefined,
        card_type: data.type === "CARD" ? data.card_type : undefined,
        bank_name: data.bank_name || undefined,
      };
      if (editMethod) {
        await methodsApi.update(editMethod.id, payload);
        toast.success("Method updated!");
      } else {
        await methodsApi.create(payload);
        toast.success("Method added!");
      }
      setModalOpen(false);
      load();
    } catch {
      toast.error("Failed to save");
    } finally {
      setSaving(false);
    }
  }

  async function deleteMethod(id: number, e: React.MouseEvent) {
    e.stopPropagation();
    if (!confirm("Delete this payment method?")) return;
    await methodsApi.delete(id);
    toast.success("Deleted");
    load();
  }

  return (
    <div className="p-6 lg:p-8">
      <PageHeader
        title="Payment Methods"
        subtitle={`${methods.length} methods configured`}
        action={<Button icon={<Plus size={16} />} onClick={openAdd}>Add Method</Button>}
      />

      {loading ? (
        <div className="flex items-center justify-center h-64">
          <div className="w-8 h-8 border-2 border-purple-500 border-t-transparent rounded-full animate-spin" />
        </div>
      ) : methods.length === 0 ? (
        <div className="text-center py-24">
          <Wallet size={48} className="mx-auto text-gray-700 mb-4" />
          <p className="text-gray-400 font-medium mb-2">No payment methods yet</p>
          <p className="text-gray-600 text-sm mb-6">Add your UPI IDs, cards, and bank accounts</p>
          <Button icon={<Plus size={16} />} onClick={openAdd}>Add Method</Button>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {methods.map((m) => {
            const config = TYPE_CONFIG[m.type] || TYPE_CONFIG.UPI;
            return (
              <GlassCard key={m.id} className="group p-5 hover:shadow-card transition-all" glow>
                <div className="flex items-start justify-between mb-5">
                  <div
                    className={cn(
                      "w-12 h-12 rounded-2xl flex items-center justify-center text-white bg-gradient-to-br",
                      config.gradient
                    )}
                  >
                    {config.icon}
                  </div>
                  <div className="flex gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity">
                    <button
                      onClick={(e) => openEdit(m, e)}
                      className="w-8 h-8 rounded-lg bg-bg-hover hover:bg-purple-500/20 flex items-center justify-center text-gray-400 hover:text-purple-400 transition-all"
                    >
                      <Pencil size={13} />
                    </button>
                    <button
                      onClick={(e) => deleteMethod(m.id, e)}
                      className="w-8 h-8 rounded-lg bg-bg-hover hover:bg-red-500/20 flex items-center justify-center text-gray-400 hover:text-red-400 transition-all"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>

                <h3 className="font-semibold text-white text-lg mb-1">{m.name}</h3>
                <Badge color={config.color} dot className="mb-3">{m.type}</Badge>

                <div className="space-y-1.5 mt-3">
                  {m.upi_id && (
                    <div className="flex items-center gap-2 text-xs text-gray-400">
                      <span className="text-gray-600">UPI ID</span>
                      <span className="font-mono">{m.upi_id}</span>
                    </div>
                  )}
                  {m.card_last4 && (
                    <div className="flex items-center gap-2 text-xs text-gray-400">
                      <span className="text-gray-600">Card</span>
                      <span className="font-mono">•••• •••• •••• {m.card_last4}</span>
                      {m.card_type && <Badge color={config.color} className="text-[10px]">{m.card_type}</Badge>}
                    </div>
                  )}
                  {m.bank_name && (
                    <div className="flex items-center gap-2 text-xs text-gray-400">
                      <span className="text-gray-600">Bank</span>
                      <span>{m.bank_name}</span>
                    </div>
                  )}
                </div>

                <div className="mt-4 pt-3 border-t border-bg-border">
                  <Badge color={m.is_active ? "#10b981" : "#6b7280"} dot>
                    {m.is_active ? "Active" : "Inactive"}
                  </Badge>
                </div>
              </GlassCard>
            );
          })}
        </div>
      )}

      {/* Modal */}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editMethod ? "Edit Method" : "Add Payment Method"}>
        <form onSubmit={handleSubmit(onSubmit)} className="p-6 space-y-5">
          {/* Type selector */}
          <div className="space-y-2">
            <p className="text-xs font-medium text-gray-400 uppercase tracking-wider">Type</p>
            <div className="grid grid-cols-4 gap-2">
              {Object.entries(TYPE_CONFIG).map(([type, cfg]) => (
                <label key={type} className="cursor-pointer">
                  <input type="radio" value={type} {...register("type")} className="sr-only" />
                  <div
                    className={cn(
                      "flex flex-col items-center gap-1.5 p-3 rounded-xl border transition-all text-center",
                      selectedType === type
                        ? "border-[var(--c)] bg-[var(--cb)]"
                        : "border-bg-border bg-bg-hover hover:border-gray-600"
                    )}
                    style={{ "--c": cfg.color, "--cb": `${cfg.color}15` } as React.CSSProperties}
                  >
                    <div style={{ color: selectedType === type ? cfg.color : "#6b7280" }}>{cfg.icon}</div>
                    <span className="text-[10px] font-medium text-gray-400">{type}</span>
                  </div>
                </label>
              ))}
            </div>
          </div>

          <Input
            label="Display Name *"
            placeholder={selectedType === "UPI" ? "e.g. HDFC UPI" : selectedType === "CARD" ? "e.g. SBI Visa" : "e.g. Cash Wallet"}
            error={errors.name?.message}
            {...register("name", { required: "Name is required" })}
          />

          {selectedType === "UPI" && (
            <Input label="UPI ID" placeholder="name@upi" {...register("upi_id")} />
          )}

          {selectedType === "CARD" && (
            <>
              <Input
                label="Last 4 Digits"
                placeholder="1234"
                maxLength={4}
                {...register("card_last4", { maxLength: 4 })}
              />
              <Select
                label="Card Brand"
                options={CARD_BRANDS}
                {...register("card_type")}
              />
            </>
          )}

          <Input label="Bank Name" placeholder="e.g. HDFC, SBI, ICICI" {...register("bank_name")} />

          <div className="flex gap-3 pt-2">
            <Button type="button" variant="secondary" className="flex-1" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving} className="flex-1">
              {editMethod ? "Save Changes" : "Add Method"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
