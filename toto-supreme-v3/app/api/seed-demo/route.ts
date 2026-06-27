import { NextResponse } from "next/server";
import { getSeedDraws } from "@/lib/scraper";
import { getSupabase, insertDraws, refreshViews } from "@/lib/supabase";

// Public endpoint — no auth required.
// Inserts real draw data sourced from businesslist.my (20 most recent draws).
// For a full history import, use the "Import 3yr history" button in the sidebar
// which calls /api/scrape?mode=history (requires CRON_SECRET).
export async function GET() {
  try {
    const seeds = getSeedDraws();

    const { data: existing } = await getSupabase()
      .from("draws")
      .select("draw_number")
      .in("draw_number", seeds.map((s) => s.draw_number));

    const existingSet = new Set(
      (existing ?? []).map((e: { draw_number: number }) => e.draw_number)
    );
    const newDraws = seeds.filter((s) => !existingSet.has(s.draw_number));

    if (newDraws.length === 0) {
      return NextResponse.json({
        message: "Sample data already loaded. Use \"Import 3yr history\" in the sidebar for more draws.",
        inserted: 0,
        total: seeds.length,
      });
    }

    const { inserted, error } = await insertDraws(newDraws);
    if (error) return NextResponse.json({ error }, { status: 500 });

    await refreshViews();

    return NextResponse.json({
      message: `Loaded ${inserted} real draws from June 2026. Use "Import 3yr history" in the sidebar for full data.`,
      inserted,
      total: seeds.length,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
