export type Draw = {
  id: number;
  draw_date: string;
  draw_number: number;
  n1: number; n2: number; n3: number;
  n4: number; n5: number; n6: number;
  source: string | null;
  created_at: string | null;
};

export type NumberFreq = {
  number: number;
  appearances: number;
  freq_pct: number;
  rank_hot: number;
  rank_cold: number;
  appearances_recent?: number;
};

export type PairFreq = {
  na: number;
  nb: number;
  appearances: number;
};

export type TripleFreq = {
  n1: number;
  n2: number;
  n3: number;
  appearances: number;
};

export type NumberStats = NumberFreq & {
  last_seen_ago: number;       // draws ago
  avg_interval: number;        // avg draws between appearances
  overdue_score: number;       // how overdue vs avg
  is_odd: boolean;
  is_high: boolean;            // >= 30
};

export type GeneratedSet = {
  numbers: number[];
  confidence: number;          // 0–100
  mode: GeneratorMode;
  reasoning: string;
  pattern: {
    odd: number; even: number;
    low: number; high: number;
    has_consecutive: boolean;
    sum: number;
  };
  score_breakdown: {
    frequency: number;
    recency: number;
    overdue: number;
    pair_compat: number;
    balance: number;
    uniqueness: number;
  };
};

export type GeneratorMode =
  | "conservative"
  | "aggressive"
  | "balanced"
  | "overdue"
  | "random";

export type PatternStats = {
  odd_even: Record<string, number>;
  low_high: Record<string, number>;
  consecutive_rate: number;
  sum_avg: number;
  sum_min: number;
  sum_max: number;
  gap_avg: number;
};
