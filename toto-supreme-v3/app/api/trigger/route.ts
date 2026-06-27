/**
 * /api/trigger — public endpoint for browser-initiated scrape/import.
 *
 * Why separate from /api/scrape:
 *   - /api/scrape is called by Vercel cron with CRON_SECRET in Authorization header
 *   - Browser buttons cannot safely hold secrets (visible in JS bundle / DevTools)
 *   - This endpoint is intentionally public — it only reads from an external site
 *     and upserts into Supabase, causing no data loss or destructive action
 *
 * Rate-limiting is handled by the 600ms delay between page requests in the scraper.
 */

import { NextResponse } from "next/server";
import { scrapeDraws, scrapeAllPages } from "@/lib/scraper";
import { getSupabase, insertDraws, refreshViews, logScrape } from "@/lib/supabase";

export const maxDuration = 300;

export async function POST(req: Request) {
  const { searchParams } = new URL(req.url);
  const mode    = searchParams.get("mode");              // "history" | null
  const pages   = Math.min(parseInt(searchParams.get("pages") ?? "60", 10), 60);
  const delayMs = Math.max(parseInt(searchParams.get("delay") ?? "600", 10), 400);

  const log: string[] = [];
  log.push(`[trigger] mode=${mode ?? "latest"} pages=${pages} delay=${delayMs}ms`);

  try {
    // ── Scrape ──────────────────────────────────────────────────────────
    let scrapedDraws: Awaited<ReturnType<typeof scrapeDraws>>["draws"] = [];
    let source = "";

    if (mode === "history") {
      // Get latest existing draw so we can stop early
      const { data: newest } = await getSupabase()
        .from("draws")
        .select("draw_number")
        .order("draw_number", { ascending: false })
        .limit(1);
      const stopAt = newest?.[0]?.draw_number ?? 0;
      log.push(`[trigger] Full history import — stopping at draw #${stopAt}`);

      const result = await scrapeAllPages(pages, delayMs, stopAt > 0 ? stopAt : undefined);
      scrapedDraws = result.draws;
      source = result.source;
      log.push(...result.log);
    } else {
      const result = await scrapeDraws();
      scrapedDraws = result.draws;
      source = result.source;
      log.push(...result.log);

      if (result.error) {
        log.push(`[trigger] Scrape error: ${result.error}`);
        return NextResponse.json({
          ok: false,
          message: result.error,
          draws_found: 0, inserted: 0, skipped: 0,
          log,
        });
      }
    }

    log.push(`[trigger] Scraped ${scrapedDraws.length} draws`);

    if (scrapedDraws.length === 0) {
      return NextResponse.json({
        ok: true,
        message: "No draws found on source page. The site may be temporarily unavailable.",
        draws_found: 0, inserted: 0, skipped: 0,
        log,
      });
    }

    // ── Dedup ────────────────────────────────────────────────────────────
    const { data: existing } = await getSupabase()
      .from("draws")
      .select("draw_number")
      .in("draw_number", scrapedDraws.map((d) => d.draw_number));

    const existingSet = new Set(
      (existing ?? []).map((e: { draw_number: number }) => e.draw_number)
    );
    const newDraws = scrapedDraws.filter((d) => !existingSet.has(d.draw_number));
    const skipped  = scrapedDraws.length - newDraws.length;

    log.push(`[trigger] New: ${newDraws.length} · Duplicates skipped: ${skipped}`);

    // ── Insert in batches ─────────────────────────────────────────────────
    let totalInserted = 0;
    const BATCH = 200;

    for (let i = 0; i < newDraws.length; i += BATCH) {
      const { inserted, error } = await insertDraws(newDraws.slice(i, i + BATCH));
      if (error) {
        log.push(`[trigger] Insert error: ${error}`);
        return NextResponse.json({ ok: false, error, log }, { status: 500 });
      }
      totalInserted += inserted;
      log.push(`[trigger] Batch ${Math.floor(i / BATCH) + 1}: +${inserted}`);
    }

    // ── Refresh views ─────────────────────────────────────────────────────
    if (totalInserted > 0) {
      await refreshViews();
      log.push(`[trigger] Materialized views refreshed`);
    }

    await logScrape({
      source,
      draws_found: scrapedDraws.length,
      draws_inserted: totalInserted,
      status: "ok",
    });

    const message = totalInserted > 0
      ? `✅ Inserted ${totalInserted} new draw(s). Skipped ${skipped} duplicates.`
      : `ℹ️ Already up to date — ${skipped} draws already in database.`;

    log.push(`[trigger] ${message}`);

    return NextResponse.json({
      ok: true,
      message,
      source,
      draws_found: scrapedDraws.length,
      inserted: totalInserted,
      skipped,
      log,
    });

  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    log.push(`[trigger] Fatal: ${msg}`);
    return NextResponse.json({ ok: false, error: msg, log }, { status: 500 });
  }
}

// Allow GET for easy manual testing in browser
export async function GET(req: Request) {
  return POST(req);
}
