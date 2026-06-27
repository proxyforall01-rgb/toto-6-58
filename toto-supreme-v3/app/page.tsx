import { getLatestDraw, countDraws, getNumberFreq, getDraws, drawNums } from "@/lib/supabase";
import { buildPatternStats, buildNumberStats } from "@/lib/stats";
import type { Draw, NumberFreq, NumberStats, PatternStats } from "@/types";
import NumberBall, { ballVariant } from "@/components/NumberBall";
import { format } from "date-fns";
import Link from "next/link";
import SeedButton from "@/components/SeedButton";
import { Sparkles, BarChart3, ArrowRight, TrendingUp, TrendingDown, Clock, Database } from "lucide-react";

// Force dynamic rendering — prevents Next.js from calling Supabase at build
// time when environment variables are not yet available (e.g. first Vercel deploy).
export const dynamic = "force-dynamic";

// Safe data fetch — returns empty defaults if Supabase is unavailable.
// This makes the build succeed even without env vars, and shows a graceful
// empty state on first load before data is seeded.
async function getDashboardData(): Promise<{
  latest: Draw | null;
  total: number;
  freq: NumberFreq[];
  recent50: Draw[];
}> {
  try {
    const [latest, total, freq, recent50] = await Promise.all([
      getLatestDraw(),
      countDraws(),
      getNumberFreq(),
      getDraws(50),
    ]);
    return { latest, total, freq, recent50 };
  } catch (err) {
    console.warn("Dashboard data fetch failed (Supabase unavailable):", err);
    return { latest: null, total: 0, freq: [], recent50: [] };
  }
}

export default async function OverviewPage() {
  const { latest, total, freq, recent50 } = await getDashboardData();

  const stats: NumberStats[]   = buildNumberStats(freq, recent50);
  const patterns: PatternStats = buildPatternStats(recent50);

  const hotNums  = [...stats].sort((a, b) => b.appearances - a.appearances).slice(0, 10);
  const coldNums = [...stats].sort((a, b) => a.appearances - b.appearances).slice(0, 10);
  const overdue  = [...stats].sort((a, b) => b.last_seen_ago - a.last_seen_ago).slice(0, 10);

  const topOE = Object.entries(patterns.odd_even).sort((a, b) => b[1] - a[1]).slice(0, 4);
  const topLH = Object.entries(patterns.low_high).sort((a, b) => b[1] - a[1]).slice(0, 4);

  const hasData = total > 0;

  return (
    <div className="min-h-screen">
      {/* Header */}
      <div className="page-header">
        <div className="flex items-start justify-between">
          <div>
            <h1 className="text-2xl font-bold text-white">Dashboard Overview</h1>
            <p className="text-slate-500 text-sm mt-0.5">
              Supreme Toto 6/58 — probability-based statistical analysis
            </p>
          </div>
          <div className="text-right">
            <div className="text-xs text-slate-600 font-mono">Updated</div>
            <div className="text-xs text-slate-400 font-mono">
              {format(new Date(), "dd MMM yyyy HH:mm")}
            </div>
          </div>
        </div>
      </div>

      <div className="page-body space-y-5">
        {/* No-data banner */}
        {!hasData && (
          <div className="rounded-xl px-5 py-4 flex items-center gap-3"
               style={{ background: "#1e2d5a33", border: "1px solid #1e2d5a" }}>
            <span className="text-indigo-400 text-lg">ℹ️</span>
            <div>
              <div className="text-sm font-medium text-white">No draw data loaded yet</div>
              <div className="text-xs text-slate-500 mt-0.5">
                Click &ldquo;Fetch latest draws&rdquo; in the sidebar, or{" "}
                <SeedButton className="text-indigo-400" />{" "}
                to get started.
              </div>
            </div>
          </div>
        )}

        {/* KPI row */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { label: "Total Draws",       value: total.toLocaleString(),                              icon: Database,    color: "text-indigo-400" },
            { label: "Latest Draw",       value: latest ? `#${latest.draw_number}` : "—",             icon: Clock,       color: "text-gold"       },
            { label: "Consecutive Rate",  value: hasData ? `${patterns.consecutive_rate.toFixed(1)}%` : "—", icon: TrendingUp, color: "text-green-400" },
            { label: "Avg Sum",           value: hasData ? patterns.sum_avg.toFixed(0) : "—",          icon: BarChart3,   color: "text-indigo-400" },
          ].map(({ label, value, icon: Icon, color }) => (
            <div key={label} className="card card-sm">
              <div className="flex items-center gap-2 mb-3">
                <Icon size={15} className={color} />
                <span className="text-xs text-slate-500 font-medium">{label}</span>
              </div>
              <div className={`text-2xl font-bold font-mono ${color}`}>{value}</div>
            </div>
          ))}
        </div>

        {/* Latest draw */}
        {latest ? (
          <div className="card"
               style={{ background: "linear-gradient(135deg,#080d2a 0%,#0d1540 100%)", borderColor: "#2d3f6a" }}>
            <div className="flex items-center justify-between mb-5">
              <div>
                <div className="text-xs text-indigo-400 font-mono font-medium tracking-wider mb-1">
                  LATEST DRAW
                </div>
                <h2 className="text-xl font-bold text-white">Draw #{latest.draw_number}</h2>
              </div>
              <div className="text-right">
                <div className="text-slate-400 text-sm">
                  {format(new Date(latest.draw_date), "EEEE")}
                </div>
                <div className="text-slate-300 font-medium">
                  {format(new Date(latest.draw_date), "dd MMMM yyyy")}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-4 flex-wrap">
              {drawNums(latest).map((n) => {
                const s = stats.find((x) => x.number === n);
                const v = s ? ballVariant(n, s.rank_hot, s.rank_cold) : "normal";
                return <NumberBall key={n} n={n} variant={v} size="lg" glow={v === "hot"} />;
              })}
            </div>
          </div>
        ) : (
          <div className="card flex flex-col items-center justify-center py-12 gap-3">
            <div className="text-slate-600 text-sm">No draw data yet</div>
            <SeedButton className="text-indigo-400 text-sm" />
          </div>
        )}

        {/* Hot / Cold / Overdue — only shown when data exists */}
        {hasData && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="card">
              <div className="flex items-center gap-2 mb-4">
                <TrendingUp size={15} className="text-hot" />
                <span className="text-sm font-semibold text-white">Hot Numbers</span>
                <span className="text-[10px] text-slate-600 ml-auto">Top 10</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {hotNums.map((s) => (
                  <NumberBall key={s.number} n={s.number} variant="hot" size="sm"
                    glow title={`${s.appearances} appearances`} />
                ))}
              </div>
            </div>

            <div className="card">
              <div className="flex items-center gap-2 mb-4">
                <TrendingDown size={15} className="text-cold" />
                <span className="text-sm font-semibold text-white">Cold Numbers</span>
                <span className="text-[10px] text-slate-600 ml-auto">Bottom 10</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {coldNums.map((s) => (
                  <NumberBall key={s.number} n={s.number} variant="cold" size="sm"
                    title={`${s.appearances} appearances`} />
                ))}
              </div>
            </div>

            <div className="card">
              <div className="flex items-center gap-2 mb-4">
                <Clock size={15} className="text-gold" />
                <span className="text-sm font-semibold text-white">Overdue</span>
                <span className="text-[10px] text-slate-600 ml-auto">Missing longest</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {overdue.map((s) => (
                  <NumberBall key={s.number} n={s.number} variant="gold" size="sm"
                    title={`Missing ${s.last_seen_ago} draws`} />
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Patterns — only shown when data exists */}
        {hasData && topOE.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="card">
              <div className="text-sm font-semibold text-white mb-4">Odd / Even Distribution</div>
              <div className="space-y-2.5">
                {topOE.map(([k, v]) => (
                  <div key={k} className="flex items-center gap-3">
                    <span className="text-xs font-mono text-slate-400 w-16">{k}</span>
                    <div className="flex-1 stat-bar">
                      <div className="stat-bar-fill bg-indigo-500"
                           style={{ width: `${(v / recent50.length) * 100}%` }} />
                    </div>
                    <span className="text-xs text-indigo-400 font-mono w-10 text-right">
                      {((v / recent50.length) * 100).toFixed(0)}%
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="card">
              <div className="text-sm font-semibold text-white mb-4">Low (1–29) / High (30–58)</div>
              <div className="space-y-2.5">
                {topLH.map(([k, v]) => (
                  <div key={k} className="flex items-center gap-3">
                    <span className="text-xs font-mono text-slate-400 w-16">{k}</span>
                    <div className="flex-1 stat-bar">
                      <div className="stat-bar-fill bg-emerald-500"
                           style={{ width: `${(v / recent50.length) * 100}%` }} />
                    </div>
                    <span className="text-xs text-emerald-400 font-mono w-10 text-right">
                      {((v / recent50.length) * 100).toFixed(0)}%
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Quick links — always shown */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Link href="/generator"
            className="card hover:border-indigo-500/40 transition-all group flex items-center gap-4">
            <div className="w-10 h-10 rounded-xl bg-indigo-600/20 flex items-center justify-center">
              <Sparkles size={18} className="text-indigo-400" />
            </div>
            <div className="flex-1">
              <div className="font-semibold text-white group-hover:text-indigo-400 transition-colors">
                Prediction Generator
              </div>
              <div className="text-xs text-slate-500 mt-0.5">5 modes × up to 20 sets</div>
            </div>
            <ArrowRight size={16} className="text-slate-600 group-hover:text-indigo-400 transition-colors" />
          </Link>

          <Link href="/backtest"
            className="card hover:border-indigo-500/40 transition-all group flex items-center gap-4">
            <div className="w-10 h-10 rounded-xl bg-indigo-600/20 flex items-center justify-center">
              <BarChart3 size={18} className="text-indigo-400" />
            </div>
            <div className="flex-1">
              <div className="font-semibold text-white group-hover:text-indigo-400 transition-colors">
                Backtest Engine
              </div>
              <div className="text-xs text-slate-500 mt-0.5">Test model accuracy vs real draws</div>
            </div>
            <ArrowRight size={16} className="text-slate-600 group-hover:text-indigo-400 transition-colors" />
          </Link>
        </div>
      </div>
    </div>
  );
}
