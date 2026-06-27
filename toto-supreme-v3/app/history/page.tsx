"use client";
import { useState, useEffect, useCallback } from "react";
import { getSupabase, drawNums } from "@/lib/supabase";
import type { Draw } from "@/types";
import NumberBall from "@/components/NumberBall";
import { format } from "date-fns";
import { Search, ChevronLeft, ChevronRight } from "lucide-react";

const PAGE = 25;

export default function HistoryPage() {
  const [draws, setDraws]     = useState<Draw[]>([]);
  const [total, setTotal]     = useState(0);
  const [page,  setPage]      = useState(0);
  const [query, setQuery]     = useState("");
  const [numFilter, setNumFilter] = useState<number[]>([]);
  const [numInput, setNumInput]   = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    let q = getSupabase().from("draws").select("*", { count: "exact" });

    if (query) {
      const n = parseInt(query);
      if (!isNaN(n)) q = q.eq("draw_number", n);
    }
    for (const n of numFilter) {
      q = q.or(`n1.eq.${n},n2.eq.${n},n3.eq.${n},n4.eq.${n},n5.eq.${n},n6.eq.${n}`);
    }

    const { data, count } = await q
      .order("draw_number", { ascending: false })
      .range(page * PAGE, page * PAGE + PAGE - 1);

    setDraws(data ?? []);
    setTotal(count ?? 0);
    setLoading(false);
  }, [page, query, numFilter]);

  useEffect(() => { load(); }, [load]);

  function addFilter(e: React.KeyboardEvent) {
    if (e.key !== "Enter") return;
    const n = parseInt(numInput);
    if (n >= 1 && n <= 58 && !numFilter.includes(n)) {
      setNumFilter((p) => [...p, n]);
      setPage(0);
    }
    setNumInput("");
  }

  const pages = Math.ceil(total / PAGE);

  return (
    <div className="min-h-screen">
      <div className="page-header">
        <h1 className="text-2xl font-bold text-white">Draw History</h1>
        <p className="text-slate-500 text-sm mt-0.5">All {total.toLocaleString()} recorded draws — search by draw number or filter by contained number</p>
      </div>

      <div className="page-body space-y-4">
        {/* Filters */}
        <div className="card card-sm flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <div className="relative flex-1 min-w-0">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-600" />
            <input
              className="w-full bg-[#0d1540] border border-[#1e2d5a] rounded-lg pl-8 pr-3 py-2 text-sm text-white placeholder-slate-600 focus:outline-none focus:border-indigo-600"
              placeholder="Search draw #…"
              value={query}
              onChange={(e) => { setQuery(e.target.value); setPage(0); }}
            />
          </div>
          <div className="relative">
            <input
              type="number" min={1} max={58}
              className="bg-[#0d1540] border border-[#1e2d5a] rounded-lg px-3 py-2 text-sm text-white placeholder-slate-600 focus:outline-none focus:border-indigo-600 w-full sm:w-48"
              placeholder="Filter by number (Enter)"
              value={numInput}
              onChange={(e) => setNumInput(e.target.value)}
              onKeyDown={addFilter}
            />
          </div>
          {numFilter.map((n) => (
            <button key={n} onClick={() => { setNumFilter((p) => p.filter((x) => x !== n)); setPage(0); }}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-mono bg-indigo-600/20 text-indigo-400 border border-indigo-600/30 hover:bg-red-500/20 hover:text-red-400 hover:border-red-500/30 transition-all">
              {n} ×
            </button>
          ))}
        </div>

        {/* Table */}
        <div className="card" style={{ padding: 0, overflow: "hidden" }}>
          {loading ? (
            <div className="flex items-center justify-center h-48 text-slate-600 animate-pulse text-sm">Loading…</div>
          ) : draws.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-48 gap-2">
              <p className="text-slate-600 text-sm">No results</p>
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#1e2d5a]">
                  {["Draw #", "Date", "Winning Numbers", "Pattern"].map((h) => (
                    <th key={h} className="text-left px-5 py-3 text-xs text-slate-600 font-medium">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {draws.map((d) => {
                  const nums = drawNums(d);
                  const odd  = nums.filter((n) => n % 2 !== 0).length;
                  const low  = nums.filter((n) => n < 30).length;
                  return (
                    <tr key={d.id} className="border-b border-[#1e2d5a]/50 hover:bg-[#0d1540]/60 transition-colors">
                      <td className="px-5 py-3 font-mono text-indigo-400 font-semibold">#{d.draw_number}</td>
                      <td className="px-5 py-3 text-slate-400 font-mono text-xs">
                        {format(new Date(d.draw_date), "dd MMM yyyy")}
                      </td>
                      <td className="px-5 py-3">
                        <div className="flex gap-1.5">
                          {nums.map((n) => (
                            <NumberBall key={n} n={n} size="sm"
                              variant={numFilter.includes(n) ? "gold" : "normal"}
                              glow={numFilter.includes(n)} />
                          ))}
                        </div>
                      </td>
                      <td className="px-5 py-3">
                        <span className="text-[10px] font-mono text-slate-600">
                          {odd}O/{6-odd}E · {low}L/{6-low}H
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {/* Pagination */}
        {pages > 1 && (
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-600 font-mono">
              {page * PAGE + 1}–{Math.min((page + 1) * PAGE, total)} of {total.toLocaleString()}
            </span>
            <div className="flex items-center gap-2">
              <button onClick={() => setPage((p) => Math.max(0, p - 1))} disabled={page === 0}
                className="p-1.5 rounded-lg bg-[#0d1540] border border-[#1e2d5a] text-slate-400 hover:text-white disabled:opacity-30 transition-all">
                <ChevronLeft size={16} />
              </button>
              <span className="text-xs font-mono text-slate-500">{page + 1} / {pages}</span>
              <button onClick={() => setPage((p) => Math.min(pages - 1, p + 1))} disabled={page >= pages - 1}
                className="p-1.5 rounded-lg bg-[#0d1540] border border-[#1e2d5a] text-slate-400 hover:text-white disabled:opacity-30 transition-all">
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
