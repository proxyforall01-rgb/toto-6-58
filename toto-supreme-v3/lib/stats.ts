import type { Draw, NumberFreq, NumberStats, PatternStats, PairFreq } from "@/types";
import { drawNums } from "@/lib/supabase";

// ── Number-level stats ─────────────────────────────────────────────────────

export function buildNumberStats(
  freq: NumberFreq[],
  draws: Draw[]         // ordered newest→oldest
): NumberStats[] {
  const freqMap = new Map(freq.map((f) => [f.number, f]));

  return Array.from({ length: 58 }, (_, i) => i + 1).map((n) => {
    const f = freqMap.get(n);

    // Last seen
    let last_seen_ago = draws.length; // never seen
    for (let i = 0; i < draws.length; i++) {
      if (drawNums(draws[i]).includes(n)) { last_seen_ago = i; break; }
    }

    // Average interval
    const indices: number[] = [];
    for (let i = 0; i < draws.length; i++) {
      if (drawNums(draws[i]).includes(n)) indices.push(i);
    }
    let avg_interval = 0;
    if (indices.length > 1) {
      const gaps = indices.slice(1).map((v, i) => v - indices[i]);
      avg_interval = gaps.reduce((a, b) => a + b, 0) / gaps.length;
    } else if (indices.length === 1) {
      avg_interval = draws.length / (f?.appearances ?? 1);
    }

    // Overdue score: how many avg intervals since last seen
    const overdue_score = avg_interval > 0
      ? Math.min((last_seen_ago / avg_interval), 5) * 20   // 0–100
      : 0;

    return {
      number: n,
      appearances: f?.appearances ?? 0,
      freq_pct: f?.freq_pct ?? 0,
      rank_hot: f?.rank_hot ?? 58,
      rank_cold: f?.rank_cold ?? 1,
      appearances_recent: f?.appearances_recent ?? 0,
      last_seen_ago,
      avg_interval: Math.round(avg_interval * 10) / 10,
      overdue_score: Math.round(overdue_score),
      is_odd: n % 2 !== 0,
      is_high: n >= 30,
    };
  });
}

// ── Pattern stats ──────────────────────────────────────────────────────────

export function buildPatternStats(draws: Draw[]): PatternStats {
  const odd_even: Record<string, number> = {};
  const low_high: Record<string, number> = {};
  let cons_count = 0;
  let sum_total = 0;
  let sum_min = Infinity;
  let sum_max = -Infinity;
  let gap_total = 0;
  let gap_count = 0;

  for (const d of draws) {
    const nums = drawNums(d).sort((a, b) => a - b);
    const odd = nums.filter((n) => n % 2 !== 0).length;
    const low = nums.filter((n) => n < 30).length;

    const oe = `${odd}O/${6 - odd}E`;
    const lh = `${low}L/${6 - low}H`;
    odd_even[oe] = (odd_even[oe] ?? 0) + 1;
    low_high[lh] = (low_high[lh] ?? 0) + 1;

    let hasCons = false;
    for (let i = 0; i < nums.length - 1; i++) {
      if (nums[i + 1] - nums[i] === 1) { hasCons = true; break; }
    }
    if (hasCons) cons_count++;

    const sum = nums.reduce((a, b) => a + b, 0);
    sum_total += sum;
    if (sum < sum_min) sum_min = sum;
    if (sum > sum_max) sum_max = sum;

    for (let i = 0; i < nums.length - 1; i++) {
      gap_total += nums[i + 1] - nums[i];
      gap_count++;
    }
  }

  return {
    odd_even,
    low_high,
    consecutive_rate: draws.length > 0 ? (cons_count / draws.length) * 100 : 0,
    sum_avg: draws.length > 0 ? sum_total / draws.length : 0,
    sum_min: sum_min === Infinity ? 0 : sum_min,
    sum_max: sum_max === -Infinity ? 0 : sum_max,
    gap_avg: gap_count > 0 ? gap_total / gap_count : 0,
  };
}

// ── Utility ────────────────────────────────────────────────────────────────

export function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function pickN<T>(arr: T[], n: number): T[] {
  return shuffle(arr).slice(0, n);
}

// Score a candidate set of 6 numbers
export function scoreCandidateSet(
  nums: number[],
  stats: NumberStats[],
  pairs: PairFreq[],
  _totalDraws: number
): {
  total: number;
  frequency: number;
  recency: number;
  overdue: number;
  pair_compat: number;
  balance: number;
  uniqueness: number;
} {
  const statsMap = new Map(stats.map((s) => [s.number, s]));
  const pairMap = new Map<string, number>();
  pairs.forEach((p) => { pairMap.set(`${p.na}-${p.nb}`, p.appearances); });

  const maxApp = Math.max(...stats.map((s) => s.appearances));
  const maxRecent = Math.max(...stats.map((s) => s.appearances_recent ?? 0));

  // Frequency score (0–25)
  const frequency = Math.round(
    nums.reduce((acc, n) => acc + (statsMap.get(n)?.appearances ?? 0), 0) / nums.length
    / maxApp * 25
  );

  // Recency score (0–20)
  const recency = Math.round(
    nums.reduce((acc, n) => acc + (statsMap.get(n)?.appearances_recent ?? 0), 0) / nums.length
    / Math.max(maxRecent, 1) * 20
  );

  // Overdue score (0–20)
  const overdue = Math.round(
    nums.reduce((acc, n) => acc + (statsMap.get(n)?.overdue_score ?? 0), 0) / nums.length
    / 100 * 20
  );

  // Pair compatibility (0–15)
  let pairTotal = 0;
  let pairCount = 0;
  const sorted = [...nums].sort((a, b) => a - b);
  for (let i = 0; i < sorted.length; i++) {
    for (let j = i + 1; j < sorted.length; j++) {
      pairTotal += pairMap.get(`${sorted[i]}-${sorted[j]}`) ?? 0;
      pairCount++;
    }
  }
  const maxPairApp = Math.max(...pairs.map((p) => p.appearances));
  const pair_compat = Math.round((pairTotal / pairCount) / Math.max(maxPairApp, 1) * 15);

  // Balance score (0–10): reward balanced odd/even and low/high
  const odd = nums.filter((n) => n % 2 !== 0).length;
  const low = nums.filter((n) => n < 30).length;
  const oddBalance = 1 - Math.abs(odd - 3) / 3;
  const lowBalance = 1 - Math.abs(low - 3) / 3;
  const balance = Math.round((oddBalance + lowBalance) / 2 * 10);

  // Uniqueness/avoidance score (0–10): penalize birthday numbers (1-31)
  const birthdayCount = nums.filter((n) => n <= 31).length;
  const uniqueness = Math.round((1 - birthdayCount / 6) * 10);

  const total = Math.min(frequency + recency + overdue + pair_compat + balance + uniqueness, 100);

  return { total, frequency, recency, overdue, pair_compat, balance, uniqueness };
}

