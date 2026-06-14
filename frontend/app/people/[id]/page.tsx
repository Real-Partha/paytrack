import { useEffect, useRef, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { ArrowLeft, Check, CreditCard, IndianRupee, ShieldCheck, Tag, Pencil, X, Loader2 } from "lucide-react";
import GlassCard from "@/components/ui/GlassCard";
import Loader from "@/components/ui/Loader";
import Avatar from "@/components/ui/Avatar";
import Button from "@/components/ui/Button";
import Badge from "@/components/ui/Badge";
import { peopleApi, paymentsApi } from "@/lib/api";
import type { Person, Split } from "@/lib/types";
import { formatCurrency, formatDate } from "@/lib/utils";
import toast from "react-hot-toast";

function NicknameField({ person, onSaved }: { person: Person; onSaved: (p: Person) => void }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(person.nickname ?? "");
  const [saving, setSaving] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  async function save() {
    setSaving(true);
    try {
      const updated = await peopleApi.setNickname(person.id, value.trim() || null);
      onSaved(updated);
      setValue(updated.nickname ?? "");
      setEditing(false);
    } catch { toast.error("Failed to save nickname"); }
    finally { setSaving(false); }
  }

  return (
    <div className="flex items-start gap-3">
      <div className="w-8 h-8 rounded-lg bg-bg-hover flex items-center justify-center flex-shrink-0">
        <Tag size={14} className="text-amber-400" />
      </div>
      <div className="flex-1">
        <p className="text-xs text-gray-500">Your Nickname</p>
        {editing ? (
          <div className="flex items-center gap-1.5 mt-1">
            <input
              ref={inputRef}
              value={value}
              onChange={(e) => setValue(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") save(); if (e.key === "Escape") setEditing(false); }}
              placeholder="Enter nickname…"
              maxLength={40}
              autoFocus
              className="flex-1 bg-bg-card border border-purple-500/40 rounded-lg px-2.5 py-1 text-sm text-white outline-none"
            />
            {saving
              ? <Loader2 size={14} className="text-gray-400 animate-spin" />
              : <>
                  <button onClick={save} className="text-emerald-400 hover:text-emerald-300"><Check size={14} /></button>
                  <button onClick={() => setEditing(false)} className="text-gray-500 hover:text-gray-300"><X size={14} /></button>
                </>
            }
          </div>
        ) : (
          <button
            onClick={() => setEditing(true)}
            className="flex items-center gap-1.5 group mt-0.5"
          >
            <span className={`text-sm font-medium ${person.nickname ? "text-white" : "text-gray-600 italic"}`}>
              {person.nickname ?? "No nickname set"}
            </span>
            <Pencil size={11} className="text-gray-600 group-hover:text-purple-400 transition-colors" />
          </button>
        )}
      </div>
    </div>
  );
}

export default function PersonDetail() {
  const { id } = useParams() as { id: string };
  const [person, setPerson] = useState<Person | null>(null);
  const [splits, setSplits] = useState<Split[]>([]);
  const [loading, setLoading] = useState(true);
  const [settlingId, setSettlingId] = useState<number | null>(null);
  const [filter, setFilter] = useState<"all" | "unsettled" | "settled">("unsettled");

  const load = async () => {
    const [p, s] = await Promise.all([
      peopleApi.get(Number(id)),
      peopleApi.getSplits(Number(id)),
    ]);
    setPerson(p);
    setSplits(s);
    setLoading(false);
  };

  useEffect(() => { load(); }, [id]);

  async function toggleSettle(split: Split) {
    setSettlingId(split.id);
    try {
      await paymentsApi.settleSplit(split.payment_id, split.id, !split.is_settled);
      toast.success(split.is_settled ? "Marked as unsettled" : "Settled!");
      load();
    } finally {
      setSettlingId(null);
    }
  }

  async function settleAll() {
    const unsettled = splits.filter((s) => !s.is_settled);
    if (!unsettled.length) return;
    if (!confirm(`Mark all ${unsettled.length} splits as settled?`)) return;
    await Promise.all(unsettled.map((s) => paymentsApi.settleSplit(s.payment_id, s.id, true)));
    toast.success("All settled!");
    load();
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <Loader />
      </div>
    );
  }

  if (!person) return null;

  const filtered = splits.filter((s) => {
    if (filter === "unsettled") return !s.is_settled;
    if (filter === "settled") return s.is_settled;
    return true;
  });

  const totalUnsettled = splits.filter((s) => !s.is_settled).reduce((a, s) => a + s.amount, 0);
  const totalSettled = splits.filter((s) => s.is_settled).reduce((a, s) => a + s.amount, 0);

  return (
    <div className="p-6 lg:p-8 max-w-2xl mx-auto">
      <div className="flex items-center gap-4 mb-8">
        <Link to="/people">
          <button className="w-9 h-9 rounded-xl bg-bg-hover hover:bg-bg-card border border-bg-border flex items-center justify-center text-gray-400 hover:text-white transition-colors">
            <ArrowLeft size={16} />
          </button>
        </Link>
        <h1 className="text-xl font-bold text-white">Owe Details</h1>
      </div>

      {/* Person hero card */}
      <GlassCard gradient className="mb-6">
        <div className="flex items-center gap-4">
          <div className="relative">
            <Avatar name={person.name} color={person.avatar_color} size="xl" />
            {person.is_canonical && (
              <div className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-emerald-500 flex items-center justify-center ring-2 ring-bg-secondary">
                <ShieldCheck size={13} className="text-white" />
              </div>
            )}
          </div>
          <div className="flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-2xl font-bold text-white">{person.name}</h2>
              {person.is_canonical && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/25 text-emerald-400 text-[10px] font-semibold">
                  <ShieldCheck size={9} /> PayTrack
                </span>
              )}
            </div>
            {person.is_canonical && (
              <p className="text-xs text-gray-500 mt-0.5">Real name (synced from PayTrack profile)</p>
            )}
            {person.linked_user && (
              <p className="text-xs text-gray-500 mt-0.5">@{person.linked_user.username}</p>
            )}
            {person.phone && <p className="text-sm text-gray-400 mt-0.5">{person.phone}</p>}
            {person.email && <p className="text-sm text-gray-400">{person.email}</p>}
          </div>
        </div>

        {/* Nickname field for canonical contacts */}
        {person.is_canonical && (
          <div className="mt-4 pt-4 border-t border-bg-border/50">
            <NicknameField person={person} onSaved={setPerson} />
          </div>
        )}

        <div className="grid grid-cols-2 gap-4 mt-6">
          <div className="bg-bg-primary/50 rounded-xl p-4 text-center">
            <p className="text-xs text-gray-500 mb-1">Owes You</p>
            <p className="text-2xl font-bold text-orange-400">{formatCurrency(totalUnsettled)}</p>
          </div>
          <div className="bg-bg-primary/50 rounded-xl p-4 text-center">
            <p className="text-xs text-gray-500 mb-1">Total Paid Back</p>
            <p className="text-2xl font-bold text-emerald-400">{formatCurrency(totalSettled)}</p>
          </div>
        </div>

        {/* Net balance — accounts for what the current user also owes this person */}
        {Math.abs(person.net_balance) > 0.01 && (
          <div className={`mt-4 rounded-xl p-4 text-center border ${
            person.net_balance > 0
              ? "bg-orange-500/10 border-orange-500/25"
              : "bg-red-500/10 border-red-500/25"
          }`}>
            <p className="text-xs text-gray-500 mb-1">
              {person.net_balance > 0 ? "Net: Owes You" : "Net: You Owe"}
            </p>
            <p className={`text-2xl font-bold ${person.net_balance > 0 ? "text-orange-400" : "text-red-400"}`}>
              {formatCurrency(Math.abs(person.net_balance))}
            </p>
            {person.i_owe > 0 && (
              <p className="text-[11px] text-gray-500 mt-1">
                (You owe them {formatCurrency(person.i_owe)} from their payments)
              </p>
            )}
          </div>
        )}

        {totalUnsettled > 0 && (
          <Button variant="primary" className="w-full mt-4" onClick={settleAll} icon={<Check size={15} />}>
            Settle All ({formatCurrency(totalUnsettled)})
          </Button>
        )}
      </GlassCard>

      {/* Filter tabs */}
      <div className="flex gap-2 mb-5">
        {(["unsettled", "settled", "all"] as const).map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`px-4 py-2 rounded-xl text-xs font-medium capitalize transition-all ${
              filter === f
                ? "bg-purple-600/20 text-purple-300 border border-purple-500/40"
                : "bg-bg-card text-gray-400 border border-bg-border hover:text-white"
            }`}
          >
            {f === "unsettled" ? `Pending (${splits.filter((s) => !s.is_settled).length})` :
             f === "settled" ? `Settled (${splits.filter((s) => s.is_settled).length})` :
             `All (${splits.length})`}
          </button>
        ))}
      </div>

      {/* Splits list */}
      {filtered.length === 0 ? (
        <div className="text-center py-16">
          <CreditCard size={40} className="mx-auto text-gray-700 mb-3" />
          <p className="text-gray-500 text-sm">
            {filter === "unsettled" ? "No pending payments!" : "No records found"}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((split) => (
            <div
              key={split.id}
              className={`glass rounded-2xl p-4 flex items-center gap-4 transition-all ${
                split.is_settled ? "opacity-60" : ""
              }`}
            >
              <Link to={`/payments/${split.payment_id}`} className="flex-1 flex items-center gap-4 hover:opacity-80">
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${
                    split.is_settled ? "bg-emerald-500/10" : "bg-orange-500/10"
                  }`}
                >
                  <IndianRupee size={16} className={split.is_settled ? "text-emerald-400" : "text-orange-400"} />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-white">Payment #{split.payment_id}</p>
                  <p className="text-xs text-gray-500">{formatDate(split.created_at)}</p>
                  {split.notes && <p className="text-xs text-gray-600 truncate">{split.notes}</p>}
                </div>
              </Link>
              <div className="flex items-center gap-3 flex-shrink-0">
                <div className="text-right">
                  <p className={`text-base font-bold tabular ${split.is_settled ? "text-emerald-400" : "text-white"}`}>
                    {formatCurrency(split.amount)}
                  </p>
                  <Badge color={split.is_settled ? "#10b981" : "#f59e0b"} className="text-[10px]">
                    {split.is_settled ? "Settled" : "Pending"}
                  </Badge>
                </div>
                <button
                  onClick={() => toggleSettle(split)}
                  disabled={settlingId === split.id}
                  className={`w-9 h-9 rounded-xl flex items-center justify-center transition-all ${
                    split.is_settled
                      ? "bg-emerald-500/20 text-emerald-400 hover:bg-red-500/20 hover:text-red-400"
                      : "bg-bg-hover text-gray-500 hover:bg-emerald-500/20 hover:text-emerald-400 border border-bg-border"
                  }`}
                >
                  {settlingId === split.id ? (
                    <Loader size="xs" />
                  ) : (
                    <Check size={14} />
                  )}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
