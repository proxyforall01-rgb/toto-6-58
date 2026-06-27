"use client";
import { useState, useEffect } from "react";
import { getNumberFreq, getDraws, getPairFreq, getTripleFreq, drawNums } from "@/lib/supabase";
import { buildNumberStats, buildPatternStats } from "@/lib/stats";
import type { NumberStats, PairFreq, TripleFreq, Draw } from "@/types";
import NumberBall, { ballVariant } from "@/components/NumberBall";
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell,
  LineChart, Line, CartesianGrid
} from "recharts";

type Tab = "frequency" | "heatmap" | "patterns" | "pairs" | "triples" | "gaps" | "overdue";

const TABS: { key: Tab; label: string }[] = [
  { key: "frequency", label: "Frequency" },
  { key: "heatmap",   label: "Heatmap" },
  { key: "patterns",  label: "Patterns" },
  { key: "pairs",     label: "Pair Freq" },
  { key: "triples",   label: "Triple Freq" },
  { key: "gaps",      label: "Gap Analysis" },
  { key: "overdue",   label: "Overdue" },
];

export default function StatisticsPage() {
  const [tab, setTab]     = useState<Tab>("frequency");
  const [stats, setStats] = useState<NumberStats[]>([]);
  const [draws, setDraws] = useState<Draw[]>([]);
  const [pairs, setPairs] = useState<PairFreq[]>([]);
  const [triples, setTriples] = useState<TripleFreq[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      console.log("[Statistics] Starting data load…");
      try {
        const [f, d, p, t] = await Promise.all([
          getNumberFreq(), getDraws(200), getPairFreq(60), getTripleFreq(30)
        ]);
        console.log("[Statistics] Loaded:", { freq: f.length, draws: d.length, pairs: p.length, triples: t.length });
        setStats(buildNumberStats(f, d));
        setDraws(d);
        setPairs(p);
        setTriples(t);
      } catch (err) {
        console.error("[Statistics] Load failed:", err);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  const patterns = buildPatternStats(draws);

  return (
    <div className="min-h-screen">
      <div className="page-header pb-0">
        <h1 className="text-2xl font-bold text-white mb-1">Statistics</h1>
        <p className="text-slate-500 text-sm mb-5">Deep frequency, pattern, and gap analysis across {draws.length} draws</p>
        <div className="flex gap-1 overflow-x-auto">
          {TABS.map((t) => (
            <button key={t.key} onClick={() => setTab(t.key)}
              className={`px-4 py-2 text-sm font-medium rounded-t-lg whitespace-nowrap transition-all ${
                tab === t.key
                  ? "bg-[#080d2a] border border-b-[#080d2a] border-[#2d3f6a] text-indigo-400"
                  : "text-slate-500 hover:text-slate-300"
              }`}>
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div className="page-body">
        {loading ? (
          <div className="flex items-center justify-center h-64 text-slate-600 animate-pulse">Computing statistics…</div>
        ) : (
          <>
            {tab === "frequency" && <FreqTab stats={stats} />}
            {tab === "heatmap"   && <HeatmapTab stats={stats} />}
            {tab === "patterns"  && <PatternsTab patterns={patterns} draws={draws} />}
            {tab === "pairs"     && <PairsTab pairs={pairs} />}
            {tab === "triples"   && <TriplesTab triples={triples} />}
            {tab === "gaps"      && <GapsTab stats={stats} />}
            {tab === "overdue"   && <OverdueTab stats={stats} />}
          </>
        )}
      </div>
    </div>
  );
}

// ─── FREQUENCY ───────────────────────────────────────────────────────────────

function FreqTab({ stats }: { stats: NumberStats[] }) {
  const chartData = [...stats].sort((a, b) => a.number - b.number);
  const maxApp = Math.max(...stats.map((s) => s.appearances));

  function getColor(s: NumberStats) {
    if (s.rank_hot <= 8)  return "#f43f5e";
    if (s.rank_hot <= 18) return "#fb923c";
    if (s.rank_cold <= 8) return "#38bdf8";
    return "#1e2a4a";
  }

  const TT = ({ active, payload, label }: any) => {
    if (!active || !payload?.[0]) return null;
    const s = payload[0].payload as NumberStats;
    return (
      <div style={{ background: "#080d2a", border: "1px solid #1e2d5a", borderRadius: 8, padding: "10px 14px" }}>
        <div className="text-white font-mono font-bold mb-1">Number {s.number}</div>
        <div className="text-slate-400 text-xs space-y-0.5">
          <div>Appearances: <span className="text-white">{s.appearances}</span></div>
          <div>Frequency: <span className="text-white">{s.freq_pct}%</span></div>
          <div>Hot rank: <span className="text-white">#{s.rank_hot}</span></div>
          <div>Recent (30d): <span className="text-white">{s.appearances_recent}</span></div>
          <div>Last seen: <span className="text-white">{s.last_seen_ago} draws ago</span></div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <div className="card">
        <div className="text-sm font-semibold text-white mb-4">All-Time Frequency Chart (1–58)</div>
        <ResponsiveContainer width="100%" height={280}>
          <BarChart data={chartData} margin={{ top: 5, right: 5, bottom: 5, left: 0 }}>
            <XAxis dataKey="number" tick={{ fontSize: 9, fill: "#475569" }} interval={3} />
            <YAxis tick={{ fontSize: 10, fill: "#475569" }} />
            <Tooltip content={<TT />} />
            <Bar dataKey="appearances" radius={[2,2,0,0]}>
              {chartData.map((s) => <Cell key={s.number} fill={getColor(s)} />)}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
        <div className="flex gap-5 mt-2 text-xs text-slate-500">
          <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-red-500 inline-block" /> Hot top 8</span>
          <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-orange-500 inline-block" /> Warm top 18</span>
          <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-sky-400 inline-block" /> Cold bottom 8</span>
        </div>
      </div>

      <div className="card" style={{ padding: 0, overflowX: "auto", WebkitOverflowScrolling: "touch" }}>
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b border-[#1e2d5a]">
              {["#", "Appearances", "Freq %", "Hot Rank", "Recent 30d", "Last Seen", "Avg Interval"].map((h) => (
                <th key={h} className="text-left px-4 py-3 text-slate-600 font-medium">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {stats.map((s) => (
              <tr key={s.number} className="border-b border-[#1e2d5a]/40 hover:bg-[#0d1540]/50 transition-colors">
                <td className="px-4 py-2">
                  <NumberBall n={s.number} size="sm" variant={ballVariant(s.number, s.rank_hot, s.rank_cold)} />
                </td>
                <td className="px-4 py-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-white font-medium w-8">{s.appearances}</span>
                    <div className="w-20 stat-bar">
                      <div className="stat-bar-fill bg-indigo-500"
                           style={{ width: `${(s.appearances / Math.max(...stats.map(x=>x.appearances))) * 100}%` }} />
                    </div>
                  </div>
                </td>
                <td className="px-4 py-2 font-mono text-slate-400">{s.freq_pct}%</td>
                <td className="px-4 py-2 font-mono text-slate-400">#{s.rank_hot}</td>
                <td className="px-4 py-2 font-mono text-slate-400">{s.appearances_recent}</td>
                <td className="px-4 py-2 font-mono">
                  <span className={s.last_seen_ago === 0 ? "text-green-400" : s.last_seen_ago > 20 ? "text-red-400" : "text-slate-400"}>
                    {s.last_seen_ago === 0 ? "Latest" : `${s.last_seen_ago} ago`}
                  </span>
                </td>
                <td className="px-4 py-2 font-mono text-slate-400">{s.avg_interval || "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ─── HEATMAP ─────────────────────────────────────────────────────────────────

function HeatmapTab({ stats }: { stats: NumberStats[] }) {
  const maxApp = Math.max(...stats.map((s) => s.appearances));
  const minApp = Math.min(...stats.map((s) => s.appearances));

  function heatColor(app: number): string {
    const r = (app - minApp) / Math.max(maxApp - minApp, 1);
    if (r > 0.85) return "#f43f5e";
    if (r > 0.65) return "#fb923c";
    if (r > 0.45) return "#fbbf24";
    if (r > 0.25) return "#22c55e";
    return "#38bdf8";
  }

  const statsMap = new Map(stats.map((s) => [s.number, s]));

  return (
    <div className="card">
      <div className="text-sm font-semibold text-white mb-2">Number Frequency Heatmap</div>
      <p className="text-xs text-slate-500 mb-5">Each cell&apos;s glow represents historical appearance rate — hover for details</p>
      <div className="grid gap-2" style={{ gridTemplateColumns: "repeat(10, 1fr)" }}>
        {Array.from({ length: 58 }, (_, i) => i + 1).map((n) => {
          const s = statsMap.get(n);
          const color = s ? heatColor(s.appearances) : "#1e2a4a";
          return (
            <div key={n}
              title={`${n}: ${s?.appearances ?? 0} appearances, rank #${s?.rank_hot}`}
              className="aspect-square rounded-lg flex items-center justify-center font-mono font-bold text-xs cursor-default transition-all hover:scale-110"
              style={{
                background: color + "22",
                border: `1px solid ${color}55`,
                color,
                boxShadow: s && s.rank_hot <= 10 ? `0 0 10px ${color}44` : undefined
              }}>
              {n}
            </div>
          );
        })}
      </div>
      <div className="flex items-center gap-3 mt-5 text-xs text-slate-500">
        <span>Cold</span>
        {["#38bdf8","#22c55e","#fbbf24","#fb923c","#f43f5e"].map((c) => (
          <div key={c} className="w-8 h-2.5 rounded" style={{ background: c + "66" }} />
        ))}
        <span>Hot</span>
      </div>
    </div>
  );
}

// ─── PATTERNS ────────────────────────────────────────────────────────────────

function PatternsTab({ patterns, draws }: { patterns: ReturnType<typeof buildPatternStats>; draws: Draw[] }) {
  const oeData = Object.entries(patterns.odd_even).sort((a,b)=>b[1]-a[1]).map(([n,v])=>({ name: n, value: v }));
  const lhData = Object.entries(patterns.low_high).sort((a,b)=>b[1]-a[1]).map(([n,v])=>({ name: n, value: v }));
  const sumData = draws.slice(0,60).reverse().map((d,i)=>({
    i: i+1, sum: drawNums(d).reduce((a,b)=>a+b,0)
  }));

  const TT = ({ active, payload, label }: any) => active && payload?.[0] ? (
    <div style={{ background: "#080d2a", border: "1px solid #1e2d5a", borderRadius: 8, padding: "8px 12px" }}>
      <div className="text-slate-400 text-xs">{label}</div>
      <div className="text-white font-mono font-semibold">{payload[0].value}</div>
    </div>
  ) : null;

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="card">
          <div className="text-sm font-semibold text-white mb-4">Odd / Even</div>
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={oeData} layout="vertical">
              <XAxis type="number" tick={{ fontSize: 10, fill: "#475569" }} />
              <YAxis type="category" dataKey="name" tick={{ fontSize: 10, fill: "#94a3b8", fontFamily: "DM Mono" }} width={60} />
              <Tooltip content={<TT />} />
              <Bar dataKey="value" fill="#6366f1" radius={[0,3,3,0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
        <div className="card">
          <div className="text-sm font-semibold text-white mb-4">Low / High</div>
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={lhData} layout="vertical">
              <XAxis type="number" tick={{ fontSize: 10, fill: "#475569" }} />
              <YAxis type="category" dataKey="name" tick={{ fontSize: 10, fill: "#94a3b8", fontFamily: "DM Mono" }} width={60} />
              <Tooltip content={<TT />} />
              <Bar dataKey="value" fill="#10b981" radius={[0,3,3,0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="card">
        <div className="text-sm font-semibold text-white mb-1">Number Sum per Draw (last 60)</div>
        <p className="text-xs text-slate-500 mb-4">Avg: {patterns.sum_avg.toFixed(0)} · Min: {patterns.sum_min} · Max: {patterns.sum_max}</p>
        <ResponsiveContainer width="100%" height={180}>
          <LineChart data={sumData}>
            <CartesianGrid strokeDasharray="3 3" stroke="#1e2d5a" />
            <XAxis dataKey="i" tick={{ fontSize: 9, fill: "#475569" }} />
            <YAxis tick={{ fontSize: 10, fill: "#475569" }} domain={["dataMin - 15","dataMax + 15"]} />
            <Tooltip content={<TT />} />
            <Line type="monotone" dataKey="sum" stroke="#6366f1" strokeWidth={2} dot={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {[
          { label: "Consecutive pairs rate", value: `${patterns.consecutive_rate.toFixed(1)}%`, desc: "draws containing adjacent numbers" },
          { label: "Average number gap", value: patterns.gap_avg.toFixed(1), desc: "spacing between sorted numbers in a draw" },
          { label: "Sum range", value: `${patterns.sum_min}–${patterns.sum_max}`, desc: "observed range of draw sums" },
        ].map(({ label, value, desc }) => (
          <div key={label} className="card card-sm text-center">
            <div className="text-2xl font-bold text-indigo-400 font-mono mb-1">{value}</div>
            <div className="text-xs font-medium text-white mb-0.5">{label}</div>
            <div className="text-[10px] text-slate-600">{desc}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── PAIRS ───────────────────────────────────────────────────────────────────

function PairsTab({ pairs }: { pairs: PairFreq[] }) {
  return (
    <div className="card">
      <div className="text-sm font-semibold text-white mb-5">Most Common Number Pairs (top {pairs.length})</div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {pairs.map((p, i) => (
          <div key={`${p.na}-${p.nb}`}
            className="flex items-center gap-3 rounded-xl px-3 py-2.5"
            style={{ background: "#0d1540", border: "1px solid #1e2d5a" }}>
            <span className="text-slate-700 font-mono text-xs w-5">#{i+1}</span>
            <NumberBall n={p.na} size="sm" variant="indigo" />
            <span className="text-slate-700 text-xs">+</span>
            <NumberBall n={p.nb} size="sm" variant="indigo" />
            <div className="ml-auto text-right">
              <div className="text-indigo-400 font-mono font-bold text-sm">{p.appearances}×</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── TRIPLES ─────────────────────────────────────────────────────────────────

function TriplesTab({ triples }: { triples: TripleFreq[] }) {
  return (
    <div className="card">
      <div className="text-sm font-semibold text-white mb-5">Most Common Number Triples (top {triples.length})</div>
      <div className="space-y-2">
        {triples.map((t, i) => (
          <div key={`${t.n1}-${t.n2}-${t.n3}`}
            className="flex items-center gap-3 rounded-xl px-4 py-3"
            style={{ background: "#0d1540", border: "1px solid #1e2d5a" }}>
            <span className="text-slate-700 font-mono text-xs w-6">#{i+1}</span>
            <NumberBall n={t.n1} size="sm" variant="indigo" />
            <NumberBall n={t.n2} size="sm" variant="indigo" />
            <NumberBall n={t.n3} size="sm" variant="indigo" />
            <div className="ml-auto">
              <span className="text-indigo-400 font-mono font-bold">{t.appearances}×</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── GAPS ────────────────────────────────────────────────────────────────────

function GapsTab({ stats }: { stats: NumberStats[] }) {
  return (
    <div className="card">
      <div className="text-sm font-semibold text-white mb-2">Number Gap Analysis</div>
      <p className="text-xs text-slate-500 mb-5">Average number of draws between each number&apos;s appearances</p>
      <div className="space-y-2">
        {[...stats].sort((a, b) => b.avg_interval - a.avg_interval).slice(0, 30).map((s) => (
          <div key={s.number} className="flex items-center gap-3">
            <NumberBall n={s.number} size="sm" variant={ballVariant(s.number, s.rank_hot, s.rank_cold)} />
            <div className="flex-1 stat-bar">
              <div className="stat-bar-fill"
                   style={{
                     width: `${Math.min((s.avg_interval / 25) * 100, 100)}%`,
                     background: s.avg_interval > 15 ? "#f43f5e" : s.avg_interval > 10 ? "#fb923c" : "#6366f1"
                   }} />
            </div>
            <span className="text-xs font-mono text-slate-400 w-20 text-right">
              {s.avg_interval ? `avg ${s.avg_interval}d` : "—"}
            </span>
            <span className="text-[10px] font-mono text-slate-600 w-20 text-right">
              last: {s.last_seen_ago}d ago
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── OVERDUE ─────────────────────────────────────────────────────────────────

function OverdueTab({ stats }: { stats: NumberStats[] }) {
  const thresholds = [5, 10, 20, 30];
  return (
    <div className="space-y-5">
      {thresholds.map((t) => {
        const group = stats.filter((s) => s.last_seen_ago >= t);
        return (
          <div key={t} className="card">
            <div className="flex items-center justify-between mb-4">
              <div className="text-sm font-semibold text-white">Missing for {t}+ draws</div>
              <span className="text-xs text-slate-500 font-mono">{group.length} numbers</span>
            </div>
            {group.length === 0 ? (
              <p className="text-xs text-slate-600">None at this threshold</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {group.sort((a,b)=>b.last_seen_ago-a.last_seen_ago).map((s) => (
                  <div key={s.number} className="flex flex-col items-center gap-1">
                    <NumberBall n={s.number} size="sm"
                      variant={s.last_seen_ago >= 30 ? "hot" : s.last_seen_ago >= 20 ? "warm" : "gold"}
                      glow={s.last_seen_ago >= 30}
                      title={`Last seen ${s.last_seen_ago} draws ago`} />
                    <span className="text-[9px] font-mono text-slate-600">{s.last_seen_ago}d</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
