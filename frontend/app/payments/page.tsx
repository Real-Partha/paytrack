import { useEffect, useState, useCallback } from "react";
import { Link } from "react-router-dom";
import {
  Plus, Search, CreditCard, Trash2, SlidersHorizontal,
} from "lucide-react";
import Button from "@/components/ui/Button";
import Loader from "@/components/ui/Loader";
import GlassCard from "@/components/ui/GlassCard";
import Badge from "@/components/ui/Badge";
import PageHeader from "@/components/ui/PageHeader";
import { paymentsApi, categoriesApi } from "@/lib/api";
import type { Payment, Category } from "@/lib/types";
import { formatCurrency, formatDate, getMethodIcon } from "@/lib/utils";
import toast from "react-hot-toast";

export default function PaymentsPage() {
  const [payments, setPayments] = useState<Payment[]>([]);
  const [sharedPayments, setSharedPayments] = useState<Payment[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [catFilter, setCatFilter] = useState("");
  const [showFilters, setShowFilters] = useState(false);
  const [tab, setTab] = useState<"mine" | "shared">("mine");

  const loadMine = useCallback(async () => {
    const params: Record<string, unknown> = { limit: 200 };
    if (search) params.search = search;
    if (catFilter) params.category_id = catFilter;
    const data = await paymentsApi.list(params);
    setPayments(data);
  }, [search, catFilter]);

  const loadShared = useCallback(async () => {
    const data = await paymentsApi.sharedWithMe({ limit: 200 });
    setSharedPayments(data);
  }, []);

  useEffect(() => {
    categoriesApi.list().then(setCategories);
  }, []);

  useEffect(() => {
    setLoading(true);
    const t = setTimeout(() => {
      Promise.all([loadMine(), loadShared()]).finally(() => setLoading(false));
    }, 300);
    return () => clearTimeout(t);
  }, [loadMine, loadShared]);

  async function deletePayment(id: number, e: React.MouseEvent) {
    e.preventDefault();
    if (!confirm("Delete this payment?")) return;
    await paymentsApi.delete(id);
    toast.success("Payment deleted");
    setLoading(true);
    Promise.all([loadMine(), loadShared()]).finally(() => setLoading(false));
  }

  const activePayments = tab === "mine" ? payments : sharedPayments;
  const total = activePayments.reduce((s, p) => s + p.amount, 0);

  return (
    <div className="p-6 lg:p-8">
      <PageHeader
        title="Payments"
        subtitle={`${activePayments.length} payments · ${formatCurrency(total)}`}
        action={
          <Link to="/payments/new">
            <Button icon={<Plus size={16} />}>Add Payment</Button>
          </Link>
        }
      />

      {/* Tab switcher */}
      <div className="flex gap-2 mb-5">
        <button
          onClick={() => setTab("mine")}
          className={`px-4 py-2 rounded-xl text-xs font-medium transition-all ${
            tab === "mine"
              ? "bg-purple-600/20 text-purple-300 border border-purple-500/40"
              : "bg-bg-card text-gray-400 border border-bg-border hover:text-white"
          }`}
        >
          My Payments ({payments.length})
        </button>
        <button
          onClick={() => setTab("shared")}
          className={`px-4 py-2 rounded-xl text-xs font-medium transition-all ${
            tab === "shared"
              ? "bg-purple-600/20 text-purple-300 border border-purple-500/40"
              : "bg-bg-card text-gray-400 border border-bg-border hover:text-white"
          }`}
        >
          Shared with Me ({sharedPayments.length})
        </button>
      </div>

      {/* Search & Filters (only for my payments) */}
      {tab === "mine" && (
        <div className="mb-6 space-y-3">
          <div className="flex gap-3">
            <div className="flex-1 relative">
              <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-500" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search payments..."
                className="w-full bg-bg-card border border-bg-border rounded-xl pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-gray-600 outline-none focus:border-purple-500/50 transition-colors"
              />
            </div>
            <Button
              variant="secondary"
              icon={<SlidersHorizontal size={15} />}
              onClick={() => setShowFilters(!showFilters)}
            >
              Filter
            </Button>
          </div>

          {showFilters && (
            <div className="flex flex-wrap gap-3 p-4 bg-bg-card rounded-xl border border-bg-border">
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => setCatFilter("")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${catFilter === "" ? "bg-purple-600/20 text-purple-300 border border-purple-500/40" : "bg-bg-hover text-gray-400 border border-bg-border hover:text-white"}`}
                >
                  All categories
                </button>
                {categories.map((c) => (
                  <button
                    key={c.id}
                    onClick={() => setCatFilter(catFilter === String(c.id) ? "" : String(c.id))}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${catFilter === String(c.id) ? "text-white border" : "bg-bg-hover text-gray-400 border border-bg-border hover:text-white"}`}
                    style={catFilter === String(c.id) ? { backgroundColor: `${c.color}20`, borderColor: `${c.color}40`, color: c.color } : undefined}
                  >
                    {c.icon} {c.name}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center h-64">
          <Loader />
        </div>
      ) : activePayments.length === 0 ? (
        <div className="text-center py-24">
          <CreditCard size={48} className="mx-auto text-gray-700 mb-4" />
          <p className="text-gray-400 font-medium mb-2">
            {tab === "shared" ? "No shared payments" : "No payments found"}
          </p>
          <p className="text-gray-600 text-sm mb-6">
            {tab === "shared"
              ? "Payments where others split with you will appear here"
              : search || catFilter ? "Try adjusting your filters" : "Start by adding your first payment"}
          </p>
          {tab === "mine" && (
            <Link to="/payments/new">
              <Button icon={<Plus size={16} />}>Add Payment</Button>
            </Link>
          )}
        </div>
      ) : (
        <div className="space-y-2.5">
          {activePayments.map((p) => (
            <Link key={p.id} to={`/payments/${p.id}`} className="block">
              <div className="group glass rounded-2xl p-4 hover:shadow-card transition-all duration-200 border border-bg-border/50 hover:border-bg-border">
                <div className="flex items-center gap-4">
                  <div
                    className="w-12 h-12 rounded-2xl flex items-center justify-center text-2xl flex-shrink-0"
                    style={{ backgroundColor: `${p.category_color || "#6b7280"}15`, border: `1px solid ${p.category_color || "#6b7280"}20` }}
                  >
                    {p.category_icon || "💰"}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-start gap-2 flex-wrap">
                      <p className="font-semibold text-white truncate">{p.description}</p>
                      {p.trip_name && (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-cyan-500/10 text-cyan-400 border border-cyan-500/20 text-[10px] font-medium flex-shrink-0">
                          ✈ {p.trip_name}
                        </span>
                      )}
                      {p.is_split && <Badge color="#06b6d4" dot>Split</Badge>}
                      {p.bill_image_path && <Badge color="#f59e0b" dot>Bill</Badge>}
                      {!p.paid_by_me && p.payer_name && (
                        <Badge color="#8b5cf6" dot>Paid by {p.payer_name}</Badge>
                      )}
                    </div>
                    <div className="flex items-center gap-3 mt-1">
                      <span className="text-xs text-gray-500">{formatDate(p.date)}</span>
                      {p.merchant && (
                        <span className="text-xs text-gray-600">· {p.merchant}</span>
                      )}
                      {p.payment_method_name && (
                        <span className="text-xs text-gray-600">
                          · {getMethodIcon(p.payment_method_type || "")} {p.payment_method_name}
                        </span>
                      )}
                    </div>
                    {p.category_name && (
                      <Badge color={p.category_color} className="mt-1.5 text-[10px]" dot>
                        {p.category_name}
                      </Badge>
                    )}
                  </div>

                  <div className="flex-shrink-0 flex items-center gap-2">
                    <div className="text-right">
                      <p className="text-lg font-bold text-white tabular">{formatCurrency(p.amount)}</p>
                      {!p.paid_by_me && p.splits.length > 0 && (
                        <p className="text-[10px] text-red-400 font-medium">
                          You owe {formatCurrency(p.splits.reduce((s, sp) => s + sp.remaining, 0))}
                        </p>
                      )}
                    </div>
                    {p.paid_by_me && (
                      <button
                        onClick={(e) => deletePayment(p.id, e)}
                        className="opacity-0 group-hover:opacity-100 w-8 h-8 rounded-lg bg-red-500/10 hover:bg-red-500/20 flex items-center justify-center text-red-400 transition-all"
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                </div>

                {p.is_split && p.splits.length > 0 && (
                  <div className="mt-3 pt-3 border-t border-bg-border flex flex-wrap gap-2">
                    {p.splits.map((s) => (
                      <div
                        key={s.id}
                        className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs ${
                          s.is_settled ? "bg-emerald-500/10 text-emerald-400"
                          : s.settled_amount > 0.01 ? "bg-blue-500/10 text-blue-400"
                          : "bg-orange-500/10 text-orange-400"
                        }`}
                      >
                        <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: s.person_avatar_color }} />
                        {s.person_name} · {formatCurrency(s.amount)}
                        {s.is_settled ? " ✓" : s.settled_amount > 0.01 ? ` (${formatCurrency(s.remaining)} left)` : ""}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
