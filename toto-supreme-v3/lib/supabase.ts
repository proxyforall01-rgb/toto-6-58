import { createClient, SupabaseClient } from "@supabase/supabase-js";
import type { Draw, NumberFreq, PairFreq, TripleFreq } from "@/types";

// ─────────────────────────────────────────────────────────────────────────────
// Database type — verified against live Supabase schema 2026-06-23
// Actual column names: n1-n6 (NOT num1-num6), id is bigint→number
// Materialized views: mv_number_freq, mv_number_freq_recent, mv_pair_freq, mv_triple_freq
// ─────────────────────────────────────────────────────────────────────────────

export type Database = {
  public: {
    Tables: {
      draws: {
        Row: {
          id: number;
          draw_date: string;
          draw_number: number;
          n1: number;
          n2: number;
          n3: number;
          n4: number;
          n5: number;
          n6: number;
          source: string | null;
          created_at: string | null;
        };
        Insert: {
          id?: number;
          draw_date: string;
          draw_number: number;
          n1: number;
          n2: number;
          n3: number;
          n4: number;
          n5: number;
          n6: number;
          source?: string | null;
          created_at?: string | null;
        };
        Update: {
          id?: number;
          draw_date?: string;
          draw_number?: number;
          n1?: number;
          n2?: number;
          n3?: number;
          n4?: number;
          n5?: number;
          n6?: number;
          source?: string | null;
          created_at?: string | null;
        };
        Relationships: [];
      };
      scrape_log: {
        Row: {
          id: number;
          ran_at: string | null;
          source: string | null;
          draws_found: number | null;
          draws_inserted: number | null;
          status: string | null;
          error_msg: string | null;
        };
        Insert: {
          id?: number;
          ran_at?: string | null;
          source?: string | null;
          draws_found?: number | null;
          draws_inserted?: number | null;
          status?: string | null;
          error_msg?: string | null;
        };
        Update: {
          id?: number;
          ran_at?: string | null;
          source?: string | null;
          draws_found?: number | null;
          draws_inserted?: number | null;
          status?: string | null;
          error_msg?: string | null;
        };
        Relationships: [];
      };
    };
    Views: {
      mv_number_freq: {
        Row: {
          number: number | null;
          appearances: number | null;
          freq_pct: number | null;
          rank_hot: number | null;
          rank_cold: number | null;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      mv_number_freq_recent: {
        Row: {
          number: number | null;
          appearances_recent: number | null;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      mv_pair_freq: {
        Row: {
          na: number | null;
          nb: number | null;
          appearances: number | null;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      mv_triple_freq: {
        Row: {
          n1: number | null;
          n2: number | null;
          n3: number | null;
          appearances: number | null;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
    };
    Functions: {
      refresh_all_views: {
        Args: Record<string, never>;
        Returns: string;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};

// ─────────────────────────────────────────────────────────────────────────────
// Lazy singleton — explicit SupabaseClient<Database> return type.
// Using SupabaseClient<Database> directly (not ReturnType<typeof createClient<Database>>)
// ensures TypeScript resolves .from("draws") to the typed table, not never.
// ─────────────────────────────────────────────────────────────────────────────

let supabaseClient: SupabaseClient<Database> | null = null;

export function getSupabase(): SupabaseClient<Database> {
  if (supabaseClient) return supabaseClient;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) {
    throw new Error("Missing Supabase environment variables");
  }
  supabaseClient = createClient<Database>(url, key);
  return supabaseClient;
}

// ─────────────────────────────────────────────────────────────────────────────
// Types derived from schema — single source of truth
// ─────────────────────────────────────────────────────────────────────────────

export type InsertDraw = Database["public"]["Tables"]["draws"]["Insert"];
export type InsertScrapeLog = Database["public"]["Tables"]["scrape_log"]["Insert"];

// ─────────────────────────────────────────────────────────────────────────────
// Helper
// ─────────────────────────────────────────────────────────────────────────────

export function drawNums(d: Draw): number[] {
  return [d.n1, d.n2, d.n3, d.n4, d.n5, d.n6];
}

// ─────────────────────────────────────────────────────────────────────────────
// Draws
// ─────────────────────────────────────────────────────────────────────────────

export async function getDraws(limit = 100, offset = 0): Promise<Draw[]> {
  const { data } = await getSupabase()
    .from("draws")
    .select("*")
    .order("draw_number", { ascending: false })
    .range(offset, offset + limit - 1);
  return (data ?? []) as Draw[];
}

export async function getAllDrawsAsc(): Promise<Draw[]> {
  const { data } = await getSupabase()
    .from("draws")
    .select("*")
    .order("draw_number", { ascending: true });
  return (data ?? []) as Draw[];
}

export async function getLatestDraw(): Promise<Draw | null> {
  const { data } = await getSupabase()
    .from("draws")
    .select("*")
    .order("draw_number", { ascending: false })
    .limit(1)
    .maybeSingle();
  return data as Draw | null;
}

export async function countDraws(): Promise<number> {
  const { count } = await getSupabase()
    .from("draws")
    .select("*", { count: "exact", head: true });
  return count ?? 0;
}

export async function searchDraws(
  query: string,
  page = 0,
  pageSize = 20
): Promise<{ data: Draw[]; count: number }> {
  let q = getSupabase().from("draws").select("*", { count: "exact" });
  const num = parseInt(query);
  if (!isNaN(num) && query.length > 0) {
    q = q.or(
      `draw_number.eq.${num},n1.eq.${num},n2.eq.${num},n3.eq.${num},n4.eq.${num},n5.eq.${num},n6.eq.${num}`
    );
  }
  const { data, count } = await q
    .order("draw_number", { ascending: false })
    .range(page * pageSize, page * pageSize + pageSize - 1);
  return { data: (data ?? []) as Draw[], count: count ?? 0 };
}

// ─────────────────────────────────────────────────────────────────────────────
// Frequency views
// ─────────────────────────────────────────────────────────────────────────────

export async function getNumberFreq(): Promise<NumberFreq[]> {
  const db = getSupabase();
  const [{ data: freq }, { data: recent }] = await Promise.all([
    db.from("mv_number_freq").select("*").order("number"),
    db.from("mv_number_freq_recent").select("*"),
  ]);
  const recentMap = new Map<number, number>();
  for (const r of recent ?? []) {
    if (r.number != null && r.appearances_recent != null) {
      recentMap.set(r.number, r.appearances_recent);
    }
  }
  return (freq ?? [])
    .filter((f) => f.number != null)
    .map((f) => ({
      number:             f.number as number,
      appearances:        f.appearances as number,
      freq_pct:           f.freq_pct as number,
      rank_hot:           f.rank_hot as number,
      rank_cold:          f.rank_cold as number,
      appearances_recent: recentMap.get(f.number as number) ?? 0,
    }));
}

export async function getPairFreq(limit = 50): Promise<PairFreq[]> {
  const { data } = await getSupabase()
    .from("mv_pair_freq")
    .select("*")
    .order("appearances", { ascending: false })
    .limit(limit);
  return (data ?? [])
    .filter((d) => d.na != null && d.nb != null)
    .map((d) => ({
      na: d.na as number,
      nb: d.nb as number,
      appearances: d.appearances as number,
    }));
}

export async function getTripleFreq(limit = 30): Promise<TripleFreq[]> {
  const { data } = await getSupabase()
    .from("mv_triple_freq")
    .select("*")
    .order("appearances", { ascending: false })
    .limit(limit);
  return (data ?? [])
    .filter((d) => d.n1 != null && d.n2 != null && d.n3 != null)
    .map((d) => ({
      n1: d.n1 as number,
      n2: d.n2 as number,
      n3: d.n3 as number,
      appearances: d.appearances as number,
    }));
}

// ─────────────────────────────────────────────────────────────────────────────
// Refresh
// ─────────────────────────────────────────────────────────────────────────────

export async function refreshViews(): Promise<void> {
  const { error } = await getSupabase().rpc("refresh_all_views");
  if (error) console.warn("Failed to refresh views:", error.message);
}

// ─────────────────────────────────────────────────────────────────────────────
// Insert / upsert
// ─────────────────────────────────────────────────────────────────────────────

export async function insertDraws(
  draws: InsertDraw[]
): Promise<{ inserted: number; error?: string }> {
  if (draws.length === 0) return { inserted: 0 };
  const { data, error } = await getSupabase()
    .from("draws")
    .upsert(draws, { onConflict: "draw_number", ignoreDuplicates: true })
    .select("id");
  if (error) return { inserted: 0, error: error.message };
  return { inserted: data?.length ?? 0 };
}

export async function logScrape(entry: InsertScrapeLog): Promise<void> {
  const { error } = await getSupabase().from("scrape_log").insert(entry);
  if (error) console.warn("Failed to log scrape:", error.message);
}
