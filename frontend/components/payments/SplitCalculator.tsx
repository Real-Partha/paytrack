"use client";
import { useState, useEffect } from "react";
import { Equal, Sliders, User } from "lucide-react";
import type { Person } from "@/lib/types";
import Avatar from "@/components/ui/Avatar";
import { formatCurrency } from "@/lib/utils";
import { cn } from "@/lib/utils";

export interface SplitEntry {
  person_id: number;
  amount: number;
  notes?: string;
}

interface Props {
  total: number;
  people: Person[];
  value: SplitEntry[];
  onChange: (splits: SplitEntry[]) => void;
  initialIncludeMe?: boolean;
}

export default function SplitCalculator({ total, people, value, onChange, initialIncludeMe }: Props) {
  const [mode, setMode] = useState<"equal" | "custom">("equal");
  const [selected, setSelected] = useState<number[]>(value.map((v) => v.person_id));
  // "includeMe" means you (the payer) are counted in the denominator for equal splits
  // but no split record is created for you — you already paid it all
  const [includeMe, setIncludeMe] = useState(initialIncludeMe ?? false);

  const assigned = value.reduce((s, v) => s + v.amount, 0);
  const remaining = total - assigned;

  // Recalculate equal splits whenever selection or includeMe changes
  useEffect(() => {
    if (mode !== "equal" || selected.length === 0) return;
    const denominator = selected.length + (includeMe ? 1 : 0);
    const each = parseFloat((total / denominator).toFixed(2));
    const splits: SplitEntry[] = selected.map((id, i) => ({
      person_id: id,
      amount:
        i === selected.length - 1
          ? parseFloat((total - each * (selected.length - 1) - (includeMe ? each : 0)).toFixed(2))
          : each,
    }));
    onChange(splits);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, selected, total, includeMe]);

  function togglePerson(id: number) {
    const next = selected.includes(id)
      ? selected.filter((s) => s !== id)
      : [...selected, id];
    setSelected(next);
    if (mode === "custom") {
      if (next.includes(id) && !value.find((v) => v.person_id === id)) {
        onChange([...value, { person_id: id, amount: 0 }]);
      } else if (!next.includes(id)) {
        onChange(value.filter((v) => v.person_id !== id));
      }
    }
  }

  function updateAmount(person_id: number, amount: number) {
    onChange(value.map((v) => (v.person_id === person_id ? { ...v, amount } : v)));
  }

  const myShare =
    mode === "equal" && includeMe && selected.length > 0
      ? parseFloat((total / (selected.length + 1)).toFixed(2))
      : 0;

  return (
    <div className="space-y-4">
      {/* Mode toggle */}
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setMode("equal")}
          className={cn(
            "flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-medium transition-all",
            mode === "equal"
              ? "bg-purple-600/20 text-purple-300 border border-purple-500/40"
              : "bg-bg-hover text-gray-400 border border-bg-border hover:text-white"
          )}
        >
          <Equal size={14} /> Equal Split
        </button>
        <button
          type="button"
          onClick={() => {
            setMode("custom");
            if (selected.length > 0 && value.length === 0) {
              onChange(selected.map((id) => ({ person_id: id, amount: 0 })));
            }
          }}
          className={cn(
            "flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-medium transition-all",
            mode === "custom"
              ? "bg-pink-600/20 text-pink-300 border border-pink-500/40"
              : "bg-bg-hover text-gray-400 border border-bg-border hover:text-white"
          )}
        >
          <Sliders size={14} /> Custom Split
        </button>
      </div>

      {/* Include Me row */}
      <div
        className={cn(
          "flex items-center gap-3 p-3 rounded-xl border cursor-pointer transition-all select-none",
          includeMe
            ? "border-violet-500/50 bg-violet-500/10"
            : "border-bg-border bg-bg-hover hover:border-gray-600"
        )}
        onClick={() => setIncludeMe(!includeMe)}
      >
        <div
          className={cn(
            "w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 text-sm font-bold",
            includeMe ? "bg-violet-500/30 text-violet-300" : "bg-bg-card text-gray-500"
          )}
        >
          <User size={15} />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-xs font-medium text-white">You (me)</p>
          {includeMe && mode === "equal" && selected.length > 0 && (
            <p className="text-[10px] text-violet-400">
              Your share: {formatCurrency(myShare)} — already covered by you
            </p>
          )}
        </div>
        <div
          className={cn(
            "w-4 h-4 rounded-full border-2 flex-shrink-0",
            includeMe ? "bg-violet-500 border-violet-500" : "border-gray-600"
          )}
        />
      </div>

      {/* People selector */}
      <div className="grid grid-cols-2 gap-2 max-h-52 overflow-y-auto pr-1">
        {people.map((person) => {
          const isSelected = selected.includes(person.id);
          const split = value.find((v) => v.person_id === person.id);
          return (
            <div
              key={person.id}
              className={cn(
                "rounded-xl border p-3 cursor-pointer transition-all",
                isSelected
                  ? "border-purple-500/50 bg-purple-500/10"
                  : "border-bg-border bg-bg-hover hover:border-gray-600"
              )}
            >
              <div className="flex items-center gap-2 mb-2" onClick={() => togglePerson(person.id)}>
                <Avatar name={person.name} color={person.avatar_color} size="sm" />
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-medium text-white truncate">{person.name}</p>
                  {isSelected && mode === "equal" && split && (
                    <p className="text-[10px] text-purple-400">owes {formatCurrency(split.amount)}</p>
                  )}
                </div>
                <div
                  className={cn(
                    "w-4 h-4 rounded-full border-2 flex-shrink-0",
                    isSelected ? "bg-purple-500 border-purple-500" : "border-gray-600"
                  )}
                />
              </div>
              {isSelected && mode === "custom" && (
                <input
                  type="number"
                  min={0}
                  step={0.01}
                  value={split?.amount || ""}
                  onChange={(e) => updateAmount(person.id, parseFloat(e.target.value) || 0)}
                  placeholder="0.00"
                  className="w-full bg-bg-secondary border border-bg-border rounded-lg px-2.5 py-1.5 text-xs text-white outline-none focus:border-purple-500/50"
                  onClick={(e) => e.stopPropagation()}
                />
              )}
            </div>
          );
        })}
      </div>

      {/* Summary */}
      {(value.length > 0 || (includeMe && selected.length > 0)) && (
        <div className="rounded-xl bg-bg-hover border border-bg-border p-3 space-y-1.5">
          <div className="flex justify-between text-xs">
            <span className="text-gray-400">Total paid by you</span>
            <span className="text-white font-medium">{formatCurrency(total)}</span>
          </div>
          {includeMe && mode === "equal" && myShare > 0 && (
            <div className="flex justify-between text-xs">
              <span className="text-gray-400">Your share</span>
              <span className="text-violet-400 font-medium">{formatCurrency(myShare)}</span>
            </div>
          )}
          {value.length > 0 && (
            <div className="flex justify-between text-xs">
              <span className="text-gray-400">Others owe you</span>
              <span className="text-emerald-400 font-medium">{formatCurrency(assigned)}</span>
            </div>
          )}
          {mode === "custom" && (
            <div className="border-t border-bg-border pt-1.5 space-y-0.5">
              <div className="flex justify-between text-xs">
                <span className={cn("font-medium", remaining < -0.01 ? "text-red-400" : "text-violet-300")}>
                  Your share
                </span>
                <span className={cn("font-medium", remaining < -0.01 ? "text-red-400" : "text-violet-300")}>
                  {formatCurrency(Math.max(remaining, 0))}
                </span>
              </div>
              {remaining < -0.01 && (
                <p className="text-[10px] text-red-400">Splits exceed total by {formatCurrency(Math.abs(remaining))}</p>
              )}
            </div>
          )}
        </div>
      )}

      {selected.length === 0 && !includeMe && (
        <p className="text-xs text-gray-500 text-center py-1">
          Toggle "You" and/or select people to split with
        </p>
      )}
    </div>
  );
}
