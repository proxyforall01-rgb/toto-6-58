"use client";
import { useState, useEffect } from "react";
import { getNumberFreq, getDraws, getPairFreq } from "@/lib/supabase";
import { buildNumberStats } from "@/lib/stats";
import { generateSets } from "@/lib/generator";
import type { GeneratedSet, GeneratorMode, NumberStats, PairFreq } from "@/types";
import NumberBall from "@/components/NumberBall";
import { RefreshCw, Copy, Check, ChevronDown, ChevronUp, AlertTriangle } from "lucide-react";

const MODES: { key: GeneratorMode; label: string; icon: string; color: string; desc: string }[] = [
  { key: "conservative", label: "Conservative", icon: "🎯", color: "text-emerald-400", desc: "Picks historically frequent numbers — lower variance, steady probability" },
  { key: "aggressive",   label: "Aggressive",   icon: "⚡", color: "text-red-400",     desc: "Targets overdue and cold numbers — high-risk contrarian approach" },
  { key: "balanced",     label: "Balanced",     icon: "⚖️", color: "text-indigo-400",  desc: "Optimises across all metrics with strict odd/even and low/high balance" },
  { key: "overdue",      label: "Overdue",      icon: "⏰", color: "text-yellow-400",  desc: "Focuses on numbers that have not appeared for longest time" },
  { key: "random",       label: "Random",       icon: "🎲", color: "text-slate-400",   desc: "Pure random benchmark — statistically equivalent to any combination" },
];

export default function GeneratorPage() {
  const [stats,      setStats]      = useState<NumberStats[]>([]);
  const [pairs,      setPairs]      = useState<PairFreq[]>([]);
  const [mode,       setMode]       = useState<GeneratorMode>("balanced");
  const [count,      setCount]      = useState(10);
  const [sets,       setSets]       = useState<GeneratedSet[]>([]);
  const [generating, setGenerating] = useState(false);
  const [loading,    setLoading]    = useState(true);
  const [loadError,  setLoadError]  = useState<string | null>(null);
  const [expanded,   setExpanded]   = useState<number | null>(null);
  const [copied,     setCopied]     = useState<number | null>(null);

  useEffect(() => {
    async function load() {
      console.log("[Generator] Starting data load…");
      setLoading(true);
      setLoadError(null);

      try {
        const [f, d, p] = await Promise.all([
          getNumberFreq(),
          getDraws(100),
          getPairFreq(100),
        ]);

        console.log("[Generator] Data loaded:", {
          frequencies: f.length,
          draws: d.length,
          pairs: p.length,
        });

        if (d.length === 0) {
          console.warn("[Generator] Zero draws returned from Supabase — check data and RLS policies");
        }
        if (f.length === 0) {
          console.warn("[Generator] Zero frequency rows — mv_number_freq may need REFRESH");
        }

        const s = buildNumberStats(f, d);
        console.log("[Generator] Stats built for", s.length, "numbers");

        setStats(s);
        setPairs(p);

        const initial = generateSets(s, p, { mode: "balanced", count: 10 });
        console.log("[Generator] Initial sets generated:", initial.length);
        setSets(initial);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        console.error("[Generator] Load failed:", msg);
        setLoadError(msg);
        // Generate with empty data so Random mode still works
        const s = buildNumberStats([], []);
        setStats(s);
        const fallback = generateSets(s, [], { mode: "random", count: 10 });
        setSets(fallback);
      } finally {
        // ALWAYS unblock the button — this was the bug: if load() threw,
        // setLoading(false) was never called and the button stayed disabled forever.
        setLoading(false);
        console.log("[Generator] loading = false, button unblocked");
      }
    }
    load();
  }, []);

  function generate() {
    console.log("[Generator] Generate clicked:", { mode, count, statsLen: stats.length, pairsLen: pairs.length });
    setGenerating(true);
    setExpanded(null);
    setTimeout(() => {
      const result = generateSets(stats, pairs, { mode, count });
      console.log("[Generator] Generated", result.length, "sets");
      setSets(result);
      setGenerating(false);
    }, 700);
  }

  function copySet(nums: number[], idx: number) {
    navigator.clipboard.writeText(nums.join(", "));
    setCopied(idx);
    setTimeout(() => setCopied(null), 2000);
  }

  function confidenceColor(c: number) {
    if (c >= 70) return "text-emerald-400";
    if (c >= 50) return "text-indigo-400";
    if (c >= 35) return "text-yellow-400";
    return "text-red-400";
  }

  function confidenceBg(c: number) {
    if (c >= 70) return "#10b98130";
    if (c >= 50) return "#6366f130";
    if (c >= 35) return "#fbbf2430";
    return "#f43f5e30";
  }

  return (
    <div className="min-h-screen">
      <div className="page-header">
        <h1 className="text-2xl font-bold text-white">Prediction Generator</h1>
        <p className="text-slate-500 text-sm mt-0.5">
          Probability-based number suggestions using multi-factor statistical scoring
        </p>
      </div>

      <div className="page-body space-y-5">
        {/* Disclaimer */}
        <div className="flex items-start gap-3 rounded-xl px-4 py-3"
             style={{ background: "#fbbf2410", border: "1px solid #fbbf2430" }}>
          <AlertTriangle size={15} className="text-yellow-400 mt-0.5 shrink-0" />
          <p className="text-xs text-yellow-200/70 leading-relaxed">
            <strong className="text-yellow-400">Statistical model only.</strong> These combinations
            are derived from historical frequency patterns. Lottery draws are entirely random — no
            statistical model can predict future results. Play responsibly and within your means.
          </p>
        </div>

        {/* Load error banner — shown when Supabase is unavailable */}
        {loadError && (
          <div className="flex items-start gap-3 rounded-xl px-4 py-3"
               style={{ background: "#f43f5e10", border: "1px solid #f43f5e30" }}>
            <AlertTriangle size={15} className="text-red-400 mt-0.5 shrink-0" />
            <div>
              <div className="text-xs font-semibold text-red-400 mb-0.5">
                Could not load historical data
              </div>
              <div className="text-xs text-slate-500 font-mono">{loadError}</div>
              <div className="text-xs text-slate-500 mt-1">
                Running in Random mode only. Check Supabase environment variables and RLS policies.
              </div>
            </div>
          </div>
        )}

        {/* Controls */}
        <div className="card space-y-5">
          <div>
            <div className="text-xs text-slate-500 font-medium mb-3">Generation Mode</div>
            <div className="grid grid-cols-2 xs:grid-cols-3 sm:grid-cols-5 gap-2">
              {MODES.map((m) => (
                <button key={m.key} onClick={() => setMode(m.key)}
                  className={`rounded-xl p-3 text-left transition-all border ${
                    mode === m.key
                      ? "border-indigo-500/60 bg-indigo-600/15"
                      : "border-[#1e2d5a] bg-[#0d1540] hover:border-[#2d3f6a]"
                  }`}>
                  <div className="text-lg mb-1">{m.icon}</div>
                  <div className={`text-xs font-semibold ${mode === m.key ? m.color : "text-slate-300"}`}>
                    {m.label}
                  </div>
                </button>
              ))}
            </div>
            {mode && (
              <p className="text-xs text-slate-500 mt-2.5 px-1">
                {MODES.find((m2) => m2.key === mode)?.desc}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-end gap-3">
            <div>
              <div className="text-xs text-slate-500 font-medium mb-2">Number of Sets</div>
              <div className="flex items-center gap-2">
                <input type="range" min={5} max={20} value={count}
                  onChange={(e) => setCount(+e.target.value)}
                  className="w-32 accent-indigo-500" />
                <span className="text-sm font-mono text-indigo-400 font-bold w-6">{count}</span>
              </div>
            </div>
            <button
              onClick={generate}
              disabled={loading || generating}
              className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:bg-[#1e2d5a] disabled:text-slate-600 text-white font-semibold text-sm transition-all">
              <RefreshCw size={15} className={generating ? "animate-spin" : ""} />
              {generating ? "Generating…" : loading ? "Loading data…" : "Generate"}
            </button>

            {/* Debug state — visible in dev, hidden in prod via CSS */}
            {process.env.NODE_ENV === "development" && (
              <span className="text-[10px] font-mono text-slate-700">
                loading:{String(loading)} stats:{stats.length} pairs:{pairs.length}
              </span>
            )}
          </div>
        </div>

        {/* Results */}
        {loading ? (
          <div className="text-center py-16 text-slate-600 animate-pulse text-sm">
            Loading historical data…
          </div>
        ) : sets.length === 0 ? (
          <div className="text-center py-16 text-slate-600 text-sm">
            Click Generate to produce combinations
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <div className="text-xs text-slate-500 font-medium">
                {sets.length} sets · sorted by model confidence score
              </div>
              {stats.length > 0 && (
                <div className="text-xs text-slate-700 font-mono">
                  {stats.filter(s => s.appearances > 0).length} numbers with history · {pairs.length} pairs
                </div>
              )}
            </div>
            {sets.map((set, idx) => (
              <div key={idx} className="card card-sm transition-all"
                   style={{ borderColor: expanded === idx ? "#2d3f6a" : "#1e2d5a" }}>
                <div className="flex items-center gap-3">
                  <span className="text-slate-700 font-mono text-xs w-5">#{idx + 1}</span>

                  <div className="flex gap-1.5 flex-1">
                    {set.numbers.map((n) => (
                      <NumberBall key={n} n={n} size="sm" variant="indigo" glow />
                    ))}
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="rounded-lg px-2.5 py-1 text-xs font-mono font-bold"
                         style={{ background: confidenceBg(set.confidence), color: "inherit" }}>
                      <span className={confidenceColor(set.confidence)}>{set.confidence}</span>
                      <span className="text-slate-600">/100</span>
                    </div>
                  </div>

                  <div className="hidden md:flex gap-1.5">
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-[#0d1540] border border-[#1e2d5a] text-slate-500">
                      {set.pattern.odd}O/{set.pattern.even}E
                    </span>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-[#0d1540] border border-[#1e2d5a] text-slate-500">
                      {set.pattern.low}L/{set.pattern.high}H
                    </span>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-[#0d1540] border border-[#1e2d5a] text-slate-500">
                      Σ{set.pattern.sum}
                    </span>
                  </div>

                  <button onClick={() => copySet(set.numbers, idx)}
                    className="p-1.5 rounded-lg bg-[#0d1540] border border-[#1e2d5a] text-slate-500 hover:text-white transition-all">
                    {copied === idx ? <Check size={13} className="text-green-400" /> : <Copy size={13} />}
                  </button>
                  <button onClick={() => setExpanded(expanded === idx ? null : idx)}
                    className="p-1.5 rounded-lg bg-[#0d1540] border border-[#1e2d5a] text-slate-500 hover:text-white transition-all">
                    {expanded === idx ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                  </button>
                </div>

                {expanded === idx && (
                  <div className="mt-4 pt-4 border-t border-[#1e2d5a] space-y-3">
                    <p className="text-xs text-slate-400 italic">{set.reasoning}</p>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {[
                        { label: "Frequency",   val: set.score_breakdown.frequency,   max: 25, color: "#6366f1" },
                        { label: "Recency",     val: set.score_breakdown.recency,     max: 20, color: "#38bdf8" },
                        { label: "Overdue",     val: set.score_breakdown.overdue,     max: 20, color: "#fb923c" },
                        { label: "Pair compat", val: set.score_breakdown.pair_compat, max: 15, color: "#a78bfa" },
                        { label: "Balance",     val: set.score_breakdown.balance,     max: 10, color: "#10b981" },
                        { label: "Uniqueness",  val: set.score_breakdown.uniqueness,  max: 10, color: "#fbbf24" },
                      ].map(({ label, val, max, color }) => (
                        <div key={label} className="rounded-lg p-2.5"
                             style={{ background: "#0d1540", border: "1px solid #1e2d5a" }}>
                          <div className="flex items-center justify-between mb-1.5">
                            <span className="text-[10px] text-slate-500">{label}</span>
                            <span className="text-[10px] font-mono" style={{ color }}>{val}/{max}</span>
                          </div>
                          <div className="stat-bar">
                            <div className="stat-bar-fill" style={{ width: `${(val/max)*100}%`, background: color }} />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
