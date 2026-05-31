"use client";
import { useEffect, useState } from "react";
import {
  TrendingUp, TrendingDown, IndianRupee, Users,
  CreditCard, BarChart3, PieChart as PieIcon, Calendar,
} from "lucide-react";
import GlassCard from "@/components/ui/GlassCard";
import Badge from "@/components/ui/Badge";
import Avatar from "@/components/ui/Avatar";
import PageHeader from "@/components/ui/PageHeader";
import SpendingAreaChart from "@/components/charts/SpendingAreaChart";
import CategoryDonut from "@/components/charts/CategoryDonut";
import MonthlyBarChart from "@/components/charts/MonthlyBarChart";
import { analyticsApi } from "@/lib/api";
import type {
  OverviewStats, CategorySpend, TimeSeriesPoint,
  PaymentMethodSpend, PersonOwed,
} from "@/lib/types";
import { formatCurrency, percentChange, getMethodIcon } from "@/lib/utils";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, Cell,
} from "recharts";

const PERIOD_OPTIONS = [
  { label: "7D", days: 7 },
  { label: "30D", days: 30 },
  { label: "90D", days: 90 },
  { label: "1Y", days: 365 },
];

export default function AnalyticsPage() {
  const [stats, setStats] = useState<OverviewStats | null>(null);
  const [categories, setCategories] = useState<CategorySpend[]>([]);
  const [timeSeries, setTimeSeries] = useState<TimeSeriesPoint[]>([]);
  const [monthly, setMonthly] = useState<TimeSeriesPoint[]>([]);
  const [methods, setMethods] = useState<PaymentMethodSpend[]>([]);
  const [peopleOwed, setPeopleOwed] = useState<PersonOwed[]>([]);
  const [days, setDays] = useState(30);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      analyticsApi.overview(),
      analyticsApi.byCategory(),
      analyticsApi.overTime(days),
      analyticsApi.monthly(12),
      analyticsApi.byMethod(),
      analyticsApi.peopleOwed(),
    ]).then(([s, c, t, m, me, p]) => {
      setStats(s);
      setCategories(c);
      setTimeSeries(t);
      setMonthly(m);
      setMethods(me);
      setPeopleOwed(p);
    }).finally(() => setLoading(false));
  }, [days]);

  const change = stats ? percentChange(stats.total_this_month, stats.total_last_month) : 0;

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="w-8 h-8 border-2 border-purple-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  const totalCatSpend = categories.reduce((s, c) => s + c.total, 0);

  return (
    <div className="p-6 lg:p-8 space-y-8">
      <PageHeader
        title="Analytics"
        subtitle="Deep dive into your spending patterns"
        action={
          <div className="flex gap-1.5 bg-bg-card border border-bg-border rounded-xl p-1">
            {PERIOD_OPTIONS.map((opt) => (
              <button
                key={opt.days}
                onClick={() => setDays(opt.days)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                  days === opt.days
                    ? "bg-purple-600/30 text-purple-300"
                    : "text-gray-500 hover:text-white"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        }
      />

      {/* Overview Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: "All Time", value: stats?.total_all_time ?? 0, icon: <IndianRupee size={18} />, color: "#7c3aed", gradient: "from-purple-500 to-violet-600" },
          { label: "This Month", value: stats?.total_this_month ?? 0, icon: <Calendar size={18} />, color: "#ec4899", gradient: "from-pink-500 to-rose-600", change },
          { label: "Owed to You", value: stats?.total_pending_owed ?? 0, icon: <Users size={18} />, color: "#f59e0b", gradient: "from-amber-500 to-orange-600" },
          { label: "Largest", value: stats?.largest_payment ?? 0, icon: <TrendingUp size={18} />, color: "#10b981", gradient: "from-emerald-500 to-teal-600" },
        ].map((s) => (
          <GlassCard key={s.label} className="text-center">
            <div className={`w-10 h-10 rounded-xl bg-gradient-to-br ${s.gradient} flex items-center justify-center text-white mx-auto mb-3`}>
              {s.icon}
            </div>
            <p className="text-xs text-gray-500 uppercase tracking-wider mb-1">{s.label}</p>
            <p className="text-2xl font-bold text-white tabular">{formatCurrency(s.value)}</p>
            {s.change !== undefined && (
              <div className={`flex items-center justify-center gap-1 mt-1.5 text-xs font-medium ${s.change >= 0 ? "text-red-400" : "text-emerald-400"}`}>
                {s.change >= 0 ? <TrendingUp size={11} /> : <TrendingDown size={11} />}
                {Math.abs(s.change).toFixed(1)}% vs last month
              </div>
            )}
          </GlassCard>
        ))}
      </div>

      {/* Spending over time */}
      <GlassCard>
        <div className="flex items-center justify-between mb-6">
          <div>
            <h2 className="font-semibold text-white flex items-center gap-2">
              <TrendingUp size={16} className="text-purple-400" /> Spending Over Time
            </h2>
            <p className="text-xs text-gray-500 mt-0.5">Last {days} days</p>
          </div>
        </div>
        {timeSeries.length > 0 ? (
          <SpendingAreaChart data={timeSeries} />
        ) : (
          <div className="h-[220px] flex items-center justify-center text-gray-600">No data for this period</div>
        )}
      </GlassCard>

      {/* Category + Monthly row */}
      <div className="grid lg:grid-cols-2 gap-6">
        {/* Category breakdown */}
        <GlassCard>
          <h2 className="font-semibold text-white flex items-center gap-2 mb-5">
            <PieIcon size={16} className="text-pink-400" /> Spending by Category
          </h2>
          {categories.length > 0 ? (
            <>
              <CategoryDonut data={categories} />
              <div className="mt-4 space-y-3">
                {categories.map((c) => {
                  const pct = totalCatSpend > 0 ? (c.total / totalCatSpend) * 100 : 0;
                  return (
                    <div key={c.category_id} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <div className="flex items-center gap-2">
                          <div className="w-2 h-2 rounded-full" style={{ backgroundColor: c.category_color }} />
                          <span className="text-gray-300">{c.category_icon} {c.category_name}</span>
                          <span className="text-gray-600">({c.count})</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-gray-400">{pct.toFixed(1)}%</span>
                          <span className="font-semibold text-white">{formatCurrency(c.total)}</span>
                        </div>
                      </div>
                      <div className="h-1 bg-bg-hover rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-700"
                          style={{ width: `${pct}%`, backgroundColor: c.category_color }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            <div className="h-64 flex items-center justify-center text-gray-600">No category data</div>
          )}
        </GlassCard>

        {/* Monthly comparison */}
        <GlassCard>
          <h2 className="font-semibold text-white flex items-center gap-2 mb-5">
            <BarChart3 size={16} className="text-cyan-400" /> Monthly Comparison
          </h2>
          {monthly.length > 0 ? (
            <MonthlyBarChart data={monthly} />
          ) : (
            <div className="h-64 flex items-center justify-center text-gray-600">No monthly data</div>
          )}
        </GlassCard>
      </div>

      {/* Payment methods + People owed */}
      <div className="grid lg:grid-cols-2 gap-6">
        {/* Payment methods */}
        <GlassCard>
          <h2 className="font-semibold text-white flex items-center gap-2 mb-5">
            <CreditCard size={16} className="text-emerald-400" /> By Payment Method
          </h2>
          {methods.length > 0 ? (
            <div className="space-y-3">
              {methods.map((m) => {
                const totalMethods = methods.reduce((s, x) => s + x.total, 0);
                const pct = totalMethods > 0 ? (m.total / totalMethods) * 100 : 0;
                return (
                  <div key={m.method_id} className="space-y-1.5">
                    <div className="flex items-center justify-between text-sm">
                      <div className="flex items-center gap-2">
                        <span>{getMethodIcon(m.method_type)}</span>
                        <span className="text-gray-300">{m.method_name}</span>
                        <Badge color="#6b7280" className="text-[10px]">{m.count} txns</Badge>
                      </div>
                      <span className="font-semibold text-white">{formatCurrency(m.total)}</span>
                    </div>
                    <div className="h-1.5 bg-bg-hover rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-purple-500 to-cyan-500 transition-all duration-700"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="h-32 flex items-center justify-center text-gray-600 text-sm">No payment method data</div>
          )}
        </GlassCard>

        {/* People owed */}
        <GlassCard>
          <h2 className="font-semibold text-white flex items-center gap-2 mb-5">
            <Users size={16} className="text-orange-400" /> Outstanding Balances
          </h2>
          {peopleOwed.length > 0 ? (
            <div className="space-y-3">
              {peopleOwed.map((p) => (
                <div key={p.person_id} className="flex items-center gap-3 p-3 rounded-xl bg-bg-hover">
                  <Avatar name={p.person_name} color={p.person_avatar_color} size="sm" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-white">{p.person_name}</p>
                    <p className="text-xs text-gray-500">{p.unsettled_count} pending</p>
                  </div>
                  <span className="text-base font-bold text-orange-400 tabular">
                    {formatCurrency(p.total_owed)}
                  </span>
                </div>
              ))}
              <div className="pt-3 border-t border-bg-border flex justify-between text-sm">
                <span className="text-gray-400">Total Outstanding</span>
                <span className="font-bold text-white">
                  {formatCurrency(peopleOwed.reduce((s, p) => s + p.total_owed, 0))}
                </span>
              </div>
            </div>
          ) : (
            <div className="h-32 flex items-center justify-center">
              <p className="text-emerald-400 text-sm font-medium">Everyone is settled up! ✓</p>
            </div>
          )}
        </GlassCard>
      </div>
    </div>
  );
}
