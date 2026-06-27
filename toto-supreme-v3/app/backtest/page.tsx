"use client";
import { useState, useEffect, useRef } from "react";
import { getAllDrawsAsc, getNumberFreq, getPairFreq, drawNums } from "@/lib/supabase";
import { buildNumberStats } from "@/lib/stats";
import { generateSets } from "@/lib/generator";
import type { Draw, GeneratorMode } from "@/types";
import NumberBall from "@/components/NumberBall";
import { format } from "date-fns";
import { Play, StopCircle, BarChart3 } from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from "recharts";

type DrawResult = {
  draw_number: number;
  draw_date: string;
  actual: number[];
  best_match: number;
  match_distribution: number[];   // index = match count, value = how many of our sets got that
  sets_generated: number[][];
};

const MODES: { key: GeneratorMode; label: string }[] = [
  { key: "conservative", label: "Conservative" },
  { key: "balanced",     label: "Balanced" },
  { key: "aggressive",   label: "Aggressive" },
  { key: "overdue",      label: "Overdue" },
];

export default function BacktestPage() {
  const [allDraws, setAllDraws]   = useState<Draw[]>([]);
  const [results,  setResults]    = useState<DrawResult[]>([]);
  const [running,  setRunning]    = useState(false);
  const [progress, setProgress]   = useState(0);
  const [mode,     setMode]       = useState<GeneratorMode>("balanced");
  const [setsCount, setSetsCount] = useState(5);
  const [testLast,  setTestLast]  = useState(20);
  const stopRef = useRef(false);
  const [freq, setFreq] = useState<Awaited<ReturnType<typeof getNumberFreq>>>([]);
  const [pairs, setPairs] = useState<Awaited<ReturnType<typeof getPairFreq>>>([]);

  useEffect(() => {
    async function load() {
      console.log("[Backtest] Starting data load…");
      try {
        const [d, f, p] = await Promise.all([getAllDrawsAsc(), getNumberFreq(), getPairFreq(100)]);
        console.log("[Backtest] Loaded:", { draws: d.length, freq: f.length, pairs: p.length });
        setAllDraws(d);
        setFreq(f);
        setPairs(p);
      } catch (err) {
        console.error("[Backtest] Load failed:", err);
      }
    }
    load();
  }, []);

  async function runBacktest() {
    if (allDraws.length < 10) return;
    setRunning(true);
    setResults([]);
    stopRef.current = false;

    // Test last N draws
    const testDraws = allDraws.slice(-testLast);
    const newResults: DrawResult[] = [];

    for (let i = 0; i < testDraws.length; i++) {
      if (stopRef.current) break;

      const testDraw = testDraws[i];
      // Only use draws BEFORE this one
      const priorDraws = allDraws.filter((d) => d.draw_number < testDraw.draw_number);
      if (priorDraws.length < 5) continue;

      // Build stats from prior draws only
      const priorStats = buildNumberStats(freq, priorDraws.slice().reverse());

      // Generate sets using prior stats
      const generated = generateSets(priorStats, pairs, { mode, count: setsCount });
      const actual = drawNums(testDraw).sort((a, b) => a - b);

      const matchDist = Array(7).fill(0);
      let bestMatch = 0;
      for (const set of generated) {
        const matches = set.numbers.filter((n) => actual.includes(n)).length;
        matchDist[matches]++;
        if (matches > bestMatch) bestMatch = matches;
      }

      newResults.push({
        draw_number: testDraw.draw_number,
        draw_date: testDraw.draw_date,
        actual,
        best_match: bestMatch,
        match_distribution: matchDist,
        sets_generated: generated.map((s) => s.numbers),
      });

      setProgress(Math.round(((i + 1) / testDraws.length) * 100));
      setResults([...newResults]);

      // Yield to avoid blocking UI
      await new Promise((r) => setTimeout(r, 0));
    }

    setRunning(false);
  }

  function stop() { stopRef.current = true; }

  // Aggregate stats
  const totalSets = results.reduce((a, r) => a + r.sets_generated.length, 0);
  const matchCounts = [0,1,2,3,4,5,6].map((m) => ({
    match: `${m}/6`,
    count: results.reduce((a, r) => a + r.match_distribution[m], 0),
    pct: totalSets > 0 ? ((results.reduce((a, r) => a + r.match_distribution[m], 0)) / totalSets * 100) : 0,
  }));

  const best3plus = results.filter((r) => r.best_match >= 3).length;
  const best2plus = results.filter((r) => r.best_match >= 2).length;

  const MATCH_COLORS = ["#1e2d5a","#2d3f6a","#374151","#6366f1","#818cf8","#fb923c","#f43f5e"];

  return (
    <div className="min-h-screen">
      <div className="page-header">
        <h1 className="text-2xl font-bold text-white">Backtest Engine</h1>
        <p className="text-slate-500 text-sm mt-0.5">
          Test the prediction model against real past draws using only data available before each draw
        </p>
      </div>

      <div className="page-body space-y-5">
        {/* Config */}
        <div className="card space-y-4">
          <div className="text-sm font-semibold text-white">Backtest Configuration</div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <div className="text-xs text-slate-500 mb-2">Prediction Mode</div>
              <select value={mode} onChange={(e) => setMode(e.target.value as GeneratorMode)}
                className="w-full bg-[#0d1540] border border-[#1e2d5a] rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-indigo-600">
                {MODES.map((m) => (
                  <option key={m.key} value={m.key}>{m.label}</option>
                ))}
              </select>
            </div>
            <div>
              <div className="text-xs text-slate-500 mb-2">Sets per draw: {setsCount}</div>
              <input type="range" min={3} max={20} value={setsCount}
                onChange={(e) => setSetsCount(+e.target.value)}
                className="w-full accent-indigo-500 mt-2" />
            </div>
            <div>
              <div className="text-xs text-slate-500 mb-2">Test last {testLast} draws</div>
              <input type="range" min={5} max={Math.min(allDraws.length - 10, 50)} value={testLast}
                onChange={(e) => setTestLast(+e.target.value)}
                className="w-full accent-indigo-500 mt-2" />
            </div>
          </div>
          <div className="flex items-center gap-3 pt-1">
            {!running ? (
              <button onClick={runBacktest} disabled={allDraws.length < 10}
                className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-sm transition-all disabled:opacity-40">
                <Play size={14} /> Run Backtest
              </button>
            ) : (
              <button onClick={stop}
                className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-red-600/20 border border-red-600/40 text-red-400 font-semibold text-sm transition-all">
                <StopCircle size={14} /> Stop
              </button>
            )}
            {running && (
              <div className="flex items-center gap-3 flex-1">
                <div className="flex-1 stat-bar h-2">
                  <div className="stat-bar-fill bg-indigo-500 transition-all duration-300"
                       style={{ width: `${progress}%` }} />
                </div>
                <span className="text-xs font-mono text-indigo-400">{progress}%</span>
              </div>
            )}
          </div>
        </div>

        {results.length > 0 && (
          <>
            {/* Summary stats */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { label: "Draws tested",       val: results.length,    color: "text-indigo-400" },
                { label: "Total sets gen'd",   val: totalSets,         color: "text-indigo-400" },
                { label: "Best 2+ matches",    val: `${best2plus} draws`, color: "text-yellow-400" },
                { label: "Best 3+ matches",    val: `${best3plus} draws`, color: "text-orange-400" },
              ].map(({ label, val, color }) => (
                <div key={label} className="card card-sm">
                  <div className="text-xs text-slate-500 mb-2">{label}</div>
                  <div className={`text-xl font-bold font-mono ${color}`}>{val}</div>
                </div>
              ))}
            </div>

            {/* Match distribution chart */}
            <div className="card">
              <div className="text-sm font-semibold text-white mb-4">Match Distribution (across all {totalSets} generated sets)</div>
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={matchCounts} margin={{ top: 5, right: 5, bottom: 5, left: 0 }}>
                  <XAxis dataKey="match" tick={{ fontSize: 11, fill: "#94a3b8", fontFamily: "DM Mono" }} />
                  <YAxis tick={{ fontSize: 10, fill: "#475569" }} />
                  <Tooltip
                    contentStyle={{ background: "#080d2a", border: "1px solid #1e2d5a", borderRadius: 8 }}
                    labelStyle={{ color: "#e2e8f0", fontFamily: "DM Mono" }}
                    itemStyle={{ color: "#94a3b8" }}
                    formatter={(v: number, _: string, p: any) => [`${v} sets (${p.payload.pct.toFixed(1)}%)`, "Count"]}
                  />
                  <Bar dataKey="count" radius={[3,3,0,0]}>
                    {matchCounts.map((_, i) => <Cell key={i} fill={MATCH_COLORS[i]} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
              <p className="text-[10px] text-slate-600 mt-2">
                Note: 6/6 match would indicate prediction — in practice this never occurs in a random draw system.
              </p>
            </div>

            {/* Draw-by-draw results */}
            <div className="card" style={{ padding: 0, overflow: "hidden" }}>
              <div className="px-5 py-3 border-b border-[#1e2d5a]">
                <div className="text-sm font-semibold text-white">Draw-by-Draw Results</div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-[#1e2d5a]">
                      {["Draw", "Date", "Actual Numbers", "Best Match", "Distribution 0–6"].map((h) => (
                        <th key={h} className="text-left px-4 py-3 text-slate-600 font-medium">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {[...results].reverse().map((r) => (
                      <tr key={r.draw_number} className="border-b border-[#1e2d5a]/40 hover:bg-[#0d1540]/50 transition-colors">
                        <td className="px-4 py-2.5 font-mono text-indigo-400">#{r.draw_number}</td>
                        <td className="px-4 py-2.5 text-slate-500 font-mono">{format(new Date(r.draw_date),"dd/MM/yy")}</td>
                        <td className="px-4 py-2.5">
                          <div className="flex gap-1">
                            {r.actual.map((n) => (
                              <NumberBall key={n} n={n} size="sm" variant="normal" />
                            ))}
                          </div>
                        </td>
                        <td className="px-4 py-2.5">
                          <span className={`font-mono font-bold ${
                            r.best_match >= 4 ? "text-red-400" :
                            r.best_match >= 3 ? "text-orange-400" :
                            r.best_match >= 2 ? "text-yellow-400" : "text-slate-500"
                          }`}>{r.best_match}/6</span>
                        </td>
                        <td className="px-4 py-2.5">
                          <div className="flex gap-1 font-mono text-[10px]">
                            {r.match_distribution.map((c, i) => (
                              <span key={i} className={`w-5 text-center rounded ${c > 0 ? "text-slate-300" : "text-slate-700"}`}>
                                {c}
                              </span>
                            ))}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}

        {results.length === 0 && !running && (
          <div className="flex flex-col items-center justify-center py-20 gap-3">
            <BarChart3 size={40} className="text-slate-700" />
            <p className="text-slate-600 text-sm">Configure and run the backtest to see results</p>
          </div>
        )}
      </div>
    </div>
  );
}
