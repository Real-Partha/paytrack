"use client";
import { TrendingUp, TrendingDown, Minus } from "lucide-react";
import { formatCurrency } from "@/lib/utils";
import { cn } from "@/lib/utils";

interface Props {
  title: string;
  value: number | string;
  isCurrency?: boolean;
  change?: number;
  icon: React.ReactNode;
  gradient: string;
  subtitle?: string;
}

export default function StatCard({ title, value, isCurrency, change, icon, gradient, subtitle }: Props) {
  const trend = change !== undefined ? (change > 0 ? "up" : change < 0 ? "down" : "flat") : null;

  return (
    <div className="glass rounded-2xl p-5 hover:shadow-card transition-all duration-300 group">
      <div className="flex items-start justify-between mb-4">
        <div
          className={cn(
            "w-11 h-11 rounded-xl flex items-center justify-center text-white",
            "bg-gradient-to-br shadow-glow-sm",
            gradient
          )}
        >
          {icon}
        </div>
        {trend && (
          <div
            className={cn(
              "flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-medium",
              trend === "up" && "bg-emerald-500/10 text-emerald-400",
              trend === "down" && "bg-red-500/10 text-red-400",
              trend === "flat" && "bg-gray-500/10 text-gray-400"
            )}
          >
            {trend === "up" && <TrendingUp size={11} />}
            {trend === "down" && <TrendingDown size={11} />}
            {trend === "flat" && <Minus size={11} />}
            {Math.abs(change!).toFixed(1)}%
          </div>
        )}
      </div>
      <p className="text-xs text-gray-500 font-medium uppercase tracking-wider mb-1">{title}</p>
      <p className="text-2xl font-bold text-white tabular">
        {isCurrency ? formatCurrency(Number(value)) : value}
      </p>
      {subtitle && <p className="text-xs text-gray-500 mt-1">{subtitle}</p>}
    </div>
  );
}
