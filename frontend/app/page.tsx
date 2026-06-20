import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  IndianRupee, Users, Wallet, TrendingDown,
  ArrowRight, Plus, CreditCard,
} from "lucide-react";
import StatCard from "@/components/dashboard/StatCard";
import SpendingAreaChart from "@/components/charts/SpendingAreaChart";
import CategoryDonut from "@/components/charts/CategoryDonut";
import MonthlyBarChart from "@/components/charts/MonthlyBarChart";
import GlassCard from "@/components/ui/GlassCard";
import Loader from "@/components/ui/Loader";
import Avatar from "@/components/ui/Avatar";
import Button from "@/components/ui/Button";
import Badge from "@/components/ui/Badge";
import { analyticsApi, paymentsApi } from "@/lib/api";
import type { OverviewStats, CategorySpend, TimeSeriesPoint, PersonOwed, PersonIOwe, Payment } from "@/lib/types";
import { formatCurrency, formatDate, percentChange } from "@/lib/utils";

export default function Dashboard() {
  const [stats, setStats] = useState<OverviewStats | null>(null);
  const [categoryData, setCategoryData] = useState<CategorySpend[]>([]);
  const [timeData, setTimeData] = useState<TimeSeriesPoint[]>([]);
  const [monthlyData, setMonthlyData] = useState<TimeSeriesPoint[]>([]);
  const [peopleOwed, setPeopleOwed] = useState<PersonOwed[]>([]);
  const [peopleIOwe, setPeopleIOwe] = useState<PersonIOwe[]>([]);
  const [recentPayments, setRecentPayments] = useState<Payment[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      analyticsApi.overview(),
      analyticsApi.byCategory(),
      analyticsApi.overTime(30),
      analyticsApi.monthly(6),
      analyticsApi.peopleOwed(),
      analyticsApi.peopleIOwe(),
      paymentsApi.list({ limit: 8 }),
    ]).then(([s, c, t, m, p, pio, r]) => {
      setStats(s);
      setCategoryData(c);
      setTimeData(t);
      setMonthlyData(m);
      setPeopleOwed(p);
      setPeopleIOwe(pio);
      setRecentPayments(r);
    }).finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <Loader size="lg" />
      </div>
    );
  }

  const change = stats ? percentChange(stats.total_this_month, stats.total_last_month) : 0;

  return (
    <div className="p-6 lg:p-8 space-y-8">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-white">
            Good day! <span className="bg-gradient-to-r from-purple-400 to-pink-400 bg-clip-text text-transparent">👋</span>
          </h1>
          <p className="text-gray-400 mt-1 text-sm">Here's your financial overview</p>
        </div>
        <Link to="/payments/new">
          <Button icon={<Plus size={16} />}>New Payment</Button>
        </Link>
      </div>

      {/* Stat Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="This Month"
          value={stats?.total_this_month ?? 0}
          isCurrency
          change={change}
          icon={<IndianRupee size={20} />}
          gradient="from-purple-500 to-violet-600"
          subtitle={`Last month: ${formatCurrency(stats?.total_last_month ?? 0)}`}
        />
        <StatCard
          title="Pending Owed"
          value={stats?.total_pending_owed ?? 0}
          isCurrency
          icon={<Users size={20} />}
          gradient="from-pink-500 to-rose-600"
          subtitle="People owe you"
        />
        <StatCard
          title="I Owe"
          value={stats?.total_i_owe ?? 0}
          isCurrency
          icon={<TrendingDown size={20} />}
          gradient="from-red-500 to-orange-600"
          subtitle="You owe others"
        />
        <StatCard
          title="My Net Spend"
          value={stats?.net_spend_this_month ?? 0}
          isCurrency
          icon={<Wallet size={20} />}
          gradient="from-emerald-500 to-teal-600"
          subtitle="This month, after splits"
        />
      </div>

      {/* Charts Row */}
      <div className="grid lg:grid-cols-3 gap-6">
        <GlassCard className="lg:col-span-2">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h2 className="font-semibold text-white">Spending Trend</h2>
              <p className="text-xs text-gray-500 mt-0.5">Last 30 days</p>
            </div>
            <Badge color="#7c3aed" className="text-xs">Daily</Badge>
          </div>
          {timeData.length > 0 ? (
            <SpendingAreaChart data={timeData} />
          ) : (
            <div className="h-[220px] flex items-center justify-center text-gray-600 text-sm">
              No spending data yet
            </div>
          )}
        </GlassCard>

        <GlassCard>
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-semibold text-white">By Category</h2>
              <p className="text-xs text-gray-500 mt-0.5">All time</p>
            </div>
          </div>
          {categoryData.length > 0 ? (
            <>
              <CategoryDonut data={categoryData} />
              <div className="mt-2 space-y-1.5 max-h-32 overflow-y-auto">
                {categoryData.slice(0, 5).map((c) => (
                  <div key={c.category_id} className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2">
                      <div className="w-2 h-2 rounded-full" style={{ backgroundColor: c.category_color }} />
                      <span className="text-gray-400">{c.category_icon} {c.category_name}</span>
                    </div>
                    <span className="font-medium text-white">{formatCurrency(c.total)}</span>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div className="h-[260px] flex items-center justify-center text-gray-600 text-sm">
              No data yet
            </div>
          )}
        </GlassCard>
      </div>

      {/* Bottom Row */}
      <div className="grid lg:grid-cols-2 gap-6">
        {/* Recent Payments */}
        <GlassCard>
          <div className="flex items-center justify-between mb-5">
            <h2 className="font-semibold text-white">Recent Payments</h2>
            <Link to="/payments" className="text-xs text-purple-400 hover:text-purple-300 flex items-center gap-1">
              View all <ArrowRight size={12} />
            </Link>
          </div>
          {recentPayments.length === 0 ? (
            <div className="text-center py-8">
              <CreditCard size={32} className="mx-auto text-gray-700 mb-3" />
              <p className="text-gray-500 text-sm">No payments yet</p>
              <Link to="/payments/new">
                <Button variant="outline" size="sm" className="mt-3">Add first payment</Button>
              </Link>
            </div>
          ) : (
            <div className="space-y-3">
              {recentPayments.map((p) => (
                <Link key={p.id} to={`/payments/${p.id}`}>
                  <div className="flex items-center gap-3 p-3 rounded-xl hover:bg-bg-hover transition-colors group">
                    <div
                      className="w-10 h-10 rounded-xl flex items-center justify-center text-lg flex-shrink-0"
                      style={{ backgroundColor: `${p.category_color || "#6b7280"}20` }}
                    >
                      {p.category_icon || "💰"}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-white truncate">{p.description}</p>
                      <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                        <p className="text-xs text-gray-500">{formatDate(p.date)}</p>
                        {p.trip_name && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-cyan-500/10 text-cyan-400 border border-cyan-500/20 font-medium">
                            ✈ {p.trip_name}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="text-right flex-shrink-0">
                      <p className="text-sm font-bold text-white">{formatCurrency(p.amount)}</p>
                      {p.is_split && (
                        <Badge color="#06b6d4" className="text-[10px] mt-0.5">Split</Badge>
                      )}
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </GlassCard>

        {/* People Owed */}
        <div className="space-y-4">
          <GlassCard>
            <div className="flex items-center justify-between mb-5">
              <h2 className="font-semibold text-white">People Owe You</h2>
              <Link to="/people" className="text-xs text-purple-400 hover:text-purple-300 flex items-center gap-1">
                All people <ArrowRight size={12} />
              </Link>
            </div>
            {peopleOwed.length === 0 ? (
              <div className="text-center py-6">
                <Users size={28} className="mx-auto text-gray-700 mb-2" />
                <p className="text-gray-500 text-sm">Nobody owes you anything</p>
              </div>
            ) : (
              <div className="space-y-3">
                {peopleOwed.slice(0, 4).map((p) => (
                  <Link key={p.person_id} to={`/people/${p.person_id}`}>
                    <div className="flex items-center gap-3 p-3 rounded-xl hover:bg-bg-hover transition-colors">
                      <Avatar name={p.person_name} color={p.person_avatar_color} size="sm" />
                      <div className="flex-1">
                        <p className="text-sm font-medium text-white">{p.person_name}</p>
                        <p className="text-xs text-gray-500">{p.unsettled_count} pending</p>
                      </div>
                      <span className="text-sm font-bold text-pink-400">{formatCurrency(p.total_owed)}</span>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </GlassCard>

          {peopleIOwe.length > 0 && (
            <GlassCard>
              <div className="flex items-center justify-between mb-5">
                <h2 className="font-semibold text-white">You Owe</h2>
                <Link to="/people" className="text-xs text-red-400 hover:text-red-300 flex items-center gap-1">
                  All people <ArrowRight size={12} />
                </Link>
              </div>
              <div className="space-y-3">
                {peopleIOwe.slice(0, 4).map((p) => (
                  <Link key={p.person_id} to={`/people/${p.person_id}`}>
                    <div className="flex items-center gap-3 p-3 rounded-xl hover:bg-bg-hover transition-colors">
                      <Avatar name={p.person_name} color={p.person_avatar_color} size="sm" />
                      <div className="flex-1">
                        <p className="text-sm font-medium text-white">{p.person_name}</p>
                        <p className="text-xs text-gray-500">{p.unsettled_count} pending</p>
                      </div>
                      <span className="text-sm font-bold text-red-400">{formatCurrency(p.total_i_owe)}</span>
                    </div>
                  </Link>
                ))}
              </div>
            </GlassCard>
          )}

          <GlassCard>
            <div className="flex items-center justify-between mb-5">
              <h2 className="font-semibold text-white">Monthly Overview</h2>
              <Badge color="#ec4899" className="text-xs">6 months</Badge>
            </div>
            {monthlyData.length > 0 ? (
              <MonthlyBarChart data={monthlyData} />
            ) : (
              <div className="h-[220px] flex items-center justify-center text-gray-600 text-sm">No data yet</div>
            )}
          </GlassCard>
        </div>
      </div>
    </div>
  );
}
