import type { NumberStats, PairFreq, GeneratedSet, GeneratorMode } from "@/types";
import { shuffle, pickN, scoreCandidateSet } from "@/lib/stats";

export type GeneratorConfig = {
  mode: GeneratorMode;
  count: number;   // 5–20 sets
};

function describeSet(
  nums: number[],
  mode: GeneratorMode,
  score: ReturnType<typeof scoreCandidateSet>,
  stats: NumberStats[]
): string {
  const statsMap = new Map(stats.map((s) => [s.number, s]));
  const sorted = [...nums].sort((a, b) => a - b);
  const odd = sorted.filter((n) => n % 2 !== 0).length;
  const low = sorted.filter((n) => n < 30).length;
  const hotNums = sorted.filter((n) => (statsMap.get(n)?.rank_hot ?? 58) <= 15);
  const overdueNums = sorted.filter((n) => (statsMap.get(n)?.overdue_score ?? 0) > 50);

  const parts: string[] = [];
  if (mode === "conservative")
    parts.push(`Prioritises ${hotNums.length} historically frequent numbers`);
  else if (mode === "aggressive")
    parts.push(`Targets ${overdueNums.length} overdue numbers with high rebound potential`);
  else if (mode === "balanced")
    parts.push("Optimised across frequency, recency and balance metrics");
  else if (mode === "overdue")
    parts.push(`All ${overdueNums.length} numbers have not appeared recently`);
  else
    parts.push("Pure random benchmark — no statistical bias");

  parts.push(`${odd} odd / ${6 - odd} even, ${low} low / ${6 - low} high`);

  if (sorted.some((n, i) => i > 0 && n === sorted[i - 1] + 1))
    parts.push("includes a consecutive pair");

  return parts.join("; ");
}

export function generateSets(
  stats: NumberStats[],
  pairs: PairFreq[],
  config: GeneratorConfig
): GeneratedSet[] {
  const { mode, count } = config;
  const results: GeneratedSet[] = [];
  const attempts = count * 40;

  // Pools by strategy
  const byOverdue    = [...stats].sort((a, b) => b.overdue_score  - a.overdue_score);
  const byFreq       = [...stats].sort((a, b) => b.appearances    - a.appearances);
  const byRecent     = [...stats].sort((a, b) => (b.appearances_recent ?? 0) - (a.appearances_recent ?? 0));
  const byAntiFreq   = [...stats].sort((a, b) => a.appearances    - b.appearances);

  const allNums = stats.map((s) => s.number);

  function generateCandidate(): number[] {
    if (mode === "conservative") {
      // Top 20 frequent + top 10 recent, pick 6
      const pool = [...new Set([
        ...byFreq.slice(0, 20).map((s) => s.number),
        ...byRecent.slice(0, 10).map((s) => s.number),
      ])];
      return pickN(pool, 6);
    }
    if (mode === "aggressive") {
      // Overdue + anti-freq, pick 6
      const pool = [...new Set([
        ...byOverdue.slice(0, 20).map((s) => s.number),
        ...byAntiFreq.slice(0, 15).map((s) => s.number),
      ])];
      return pickN(pool, 6);
    }
    if (mode === "balanced") {
      // Pick 3 odd + 3 even from most frequent numbers
      const odds   = shuffle(stats.filter((s) => s.is_odd).slice(0, 20).map((s) => s.number));
      const evens  = shuffle(stats.filter((s) => !s.is_odd).slice(0, 20).map((s) => s.number));
      const picked = new Set<number>();
      [odds, evens].forEach((pool) => {
        let need = 3;
        for (const n of pool) {
          if (need <= 0) break;
          if (!picked.has(n)) { picked.add(n); need--; }
        }
      });
      // Fill remainder if needed
      if (picked.size < 6) {
        for (const n of shuffle(allNums)) {
          if (picked.size >= 6) break;
          picked.add(n);
        }
      }
      return Array.from(picked).slice(0, 6);
    }
    if (mode === "overdue") {
      // Top 25 most overdue, pick 6
      const pool = byOverdue.slice(0, 25).map((s) => s.number);
      return pickN(pool, 6);
    }
    // Random
    return pickN(allNums, 6);
  }

  const seen = new Set<string>();

  for (let i = 0; i < attempts && results.length < count; i++) {
    const candidate = generateCandidate().sort((a, b) => a - b);
    const key = candidate.join(",");
    if (seen.has(key)) continue;
    seen.add(key);

    const score = scoreCandidateSet(candidate, stats, pairs, stats.length);
    const odd = candidate.filter((n) => n % 2 !== 0).length;
    const low = candidate.filter((n) => n < 30).length;
    const hasConsec = candidate.some((n, idx) => idx > 0 && n === candidate[idx - 1] + 1);
    const sum = candidate.reduce((a, b) => a + b, 0);

    results.push({
      numbers: candidate,
      confidence: score.total,
      mode,
      reasoning: describeSet(candidate, mode, score, stats),
      pattern: {
        odd, even: 6 - odd, low, high: 6 - low,
        has_consecutive: hasConsec, sum,
      },
      score_breakdown: {
        frequency: score.frequency,
        recency: score.recency,
        overdue: score.overdue,
        pair_compat: score.pair_compat,
        balance: score.balance,
        uniqueness: score.uniqueness,
      },
    });
  }

  // Sort by confidence descending
  return results.sort((a, b) => b.confidence - a.confidence);
}
