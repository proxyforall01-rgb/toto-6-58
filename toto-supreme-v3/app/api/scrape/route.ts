import { NextResponse } from "next/server";
import { scrapeDraws, scrapeAllPages } from "@/lib/scraper";
import { getSupabase, insertDraws, logScrape, refreshViews } from "@/lib/supabase";

export const maxDuration = 300; // Vercel Pro: 5 min for full history import

function isAuthorized(req: Request): boolean {
  return req.headers.get("authorization") === `Bearer ${process.env.CRON_SECRET}`;
}

async function handle(req: Request) {
  if (!isAuthorized(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const mode    = searchParams.get("mode");   // "history" = full import
  const maxPagesParam = parseInt(searchParams.get("pages") ?? "60", 10);
  const delayMs = parseInt(searchParams.get("delay") ?? "600", 10);

  // ── Get existing draw numbers for dedup + stop-marker ───────────────────
  const { data: existingRows } = await getSupabase()
    .from("draws")
    .select("draw_number")
    .order("draw_number", { ascending: false })
    .limit(1);

  const latestExisting = existingRows?.[0]?.draw_number ?? 0;

  // ── Scrape ──────────────────────────────────────────────────────────────
  let scrapedDraws: Awaited<ReturnType<typeof scrapeDraws>>["draws"] = [];
  let source = "";
  let scrapeLog: string[] = [];
  let scrapeError: string | undefined;

  if (mode === "history") {
    scrapeLog.push(`[route] Full history import — max ${maxPagesParam} pages, ${delayMs}ms delay`);
    scrapeLog.push(`[route] Latest existing draw in DB: #${latestExisting}`);

    const result = await scrapeAllPages(
      Math.min(maxPagesParam, 60),
      delayMs,
      latestExisting > 0 ? latestExisting : undefined
    );
    scrapedDraws = result.draws;
    source = result.source;
    scrapeLog = [...scrapeLog, ...result.log];
    scrapeLog.push(
      `[route] Scrape summary: ${result.draws.length} draws, ` +
      `${result.pages_fetched} pages fetched, ` +
      `${result.pages_failed} failed, ` +
      `${result.pages_empty} empty`
    );
  } else {
    scrapeLog.push(`[route] Fetching latest draws (page 1 only)`);
    const result = await scrapeDraws();
    scrapedDraws = result.draws;
    source = result.source;
    scrapeLog = [...scrapeLog, ...result.log];
    scrapeError = result.error;
  }

  // Log to console for Vercel logs
  console.log("[scrape]", scrapeLog.join("\n"));

  if (scrapeError && scrapedDraws.length === 0) {
    await logScrape({ source, draws_found: 0, draws_inserted: 0, status: "fail", error_msg: scrapeError });
    return NextResponse.json({
      ok: false, message: scrapeError, log: scrapeLog,
      draws_found: 0, inserted: 0, skipped: 0,
    });
  }

  // ── Dedup against ALL existing draw numbers ──────────────────────────────
  const { data: allExisting } = await getSupabase()
    .from("draws")
    .select("draw_number")
    .in("draw_number", scrapedDraws.map((d) => d.draw_number));

  const existingSet = new Set(
    (allExisting ?? []).map((e: { draw_number: number }) => e.draw_number)
  );

  const newDraws   = scrapedDraws.filter((d) => !existingSet.has(d.draw_number));
  const skipped    = scrapedDraws.length - newDraws.length;

  scrapeLog.push(`[route] draws_found=${scrapedDraws.length} new=${newDraws.length} skipped_duplicates=${skipped}`);

  // ── Insert in batches of 200 to avoid payload limits ────────────────────
  let totalInserted = 0;
  const BATCH = 200;

  for (let i = 0; i < newDraws.length; i += BATCH) {
    const batch = newDraws.slice(i, i + BATCH);
    const { inserted, error: insertError } = await insertDraws(batch);

    if (insertError) {
      scrapeLog.push(`[route] Insert error at batch ${i}: ${insertError}`);
      await logScrape({ source, draws_found: scrapedDraws.length, draws_inserted: totalInserted, status: "fail", error_msg: insertError });
      return NextResponse.json({ ok: false, error: insertError, log: scrapeLog }, { status: 500 });
    }
    totalInserted += inserted;
    scrapeLog.push(`[route] Batch ${Math.floor(i/BATCH)+1}: inserted ${inserted}`);
  }

  // ── Refresh views ────────────────────────────────────────────────────────
  if (totalInserted > 0) {
    scrapeLog.push(`[route] Refreshing materialized views…`);
    await refreshViews();
    scrapeLog.push(`[route] Views refreshed`);
  }

  await logScrape({ source, draws_found: scrapedDraws.length, draws_inserted: totalInserted, status: "ok" });

  const message = totalInserted > 0
    ? `✅ Inserted ${totalInserted} new draw(s). Skipped ${skipped} duplicates.`
    : `ℹ️ No new draws (${scrapedDraws.length} found, ${skipped} already in database).`;

  scrapeLog.push(`[route] ${message}`);

  return NextResponse.json({
    ok: true,
    message,
    source,
    draws_found: scrapedDraws.length,
    inserted: totalInserted,
    skipped,
    log: scrapeLog,
  });
}

export const GET  = handle;
export const POST = handle;
