"use client";
import {
  PieChart, Pie, Cell, Tooltip, ResponsiveContainer, Legend,
} from "recharts";
import type { CategorySpend } from "@/lib/types";
import { formatCurrency } from "@/lib/utils";

interface Props {
  data: CategorySpend[];
}

const CustomTooltip = ({ active, payload }: any) => {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  return (
    <div className="glass rounded-xl px-4 py-3 border border-bg-border shadow-card">
      <p className="text-sm font-medium text-white mb-1">{d.category_icon} {d.category_name}</p>
      <p className="text-lg font-bold" style={{ color: d.category_color }}>{formatCurrency(d.total)}</p>
      <p className="text-xs text-gray-400">{d.count} payments</p>
    </div>
  );
};

export default function CategoryDonut({ data }: Props) {
  const top = data.slice(0, 8);
  return (
    <ResponsiveContainer width="100%" height={260}>
      <PieChart>
        <Pie
          data={top}
          cx="50%"
          cy="50%"
          innerRadius={60}
          outerRadius={100}
          paddingAngle={3}
          dataKey="total"
        >
          {top.map((entry, i) => (
            <Cell key={i} fill={entry.category_color} opacity={0.9} />
          ))}
        </Pie>
        <Tooltip content={<CustomTooltip />} />
      </PieChart>
    </ResponsiveContainer>
  );
}
