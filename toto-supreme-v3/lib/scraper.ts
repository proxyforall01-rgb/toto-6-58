/**
 * Supreme Toto 6/58 Scraper — Lottolyzer
 * Source: https://en.lottolyzer.com/history/malaysia/supreme-toto/page/{N}/per-page/50/summary-view
 *
 * Page structure (confirmed from live page inspection 2026-06-23):
 *   - Pagination header: "1 / 55" — total pages known from page 1
 *   - Table rows: | 6147 | 2026-06-21 | 3,16,17,21,22,45 | From Last | Sum | ...
 *   - 50 draws per page, ~55 pages total (~2,750 draws from 2009)
 *
 * DISCLAIMER: Statistical analysis only. Lottery results are random.
 * This tool does not predict or guarantee winning numbers.
 */

import type { InsertDraw } from "@/lib/supabase";

const BASE_URL =
  "https://en.lottolyzer.com/history/malaysia/supreme-toto/page/{PAGE}/per-page/50/summary-view";

const HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124 Safari/537.36",
  Accept: "text/html,application/xhtml+xml",
  "Accept-Language": "en-US,en;q=0.9",
  Referer: "https://en.lottolyzer.com/",
};

// ─── Types ────────────────────────────────────────────────────────────────────

export type ScrapedDraw = InsertDraw;

export type PageResult = {
  draws: ScrapedDraw[];
  total_pages: number | null;
  page: number;
  url: string;
  error?: string;
};

export type ScrapeResult = {
  draws: ScrapedDraw[];
  pages_fetched: number;
  pages_failed: number;
  pages_empty: number;
  total_pages: number;
  source: string;
  log: string[];
};

// ─── Parse a single history page ─────────────────────────────────────────────

export function parseLottolyzerPage(html: string, pageNum: number, url: string): PageResult {
  const draws: ScrapedDraw[] = [];

  // ── Total pages ──────────────────────────────────────────────────────────
  // "1 / 55" appears in pagination
  let total_pages: number | null = null;
  const pageCountMatch = html.match(/\b\d+\s*\/\s*(\d+)\b/);
  if (pageCountMatch) {
    total_pages = parseInt(pageCountMatch[1], 10);
  }

  // ── Table rows ───────────────────────────────────────────────────────────
  // The markdown renders as: | 6147 | 2026-06-21 | 3,16,17,21,22,45 | ...
  // Raw HTML is a <tr> with <td> cells. We parse both formats.

  // Strategy 1: Parse the clean markdown table format
  // Row: | 6147 | 2026-06-21 | 3,16,17,21,22,45 |
  const tableRowRe =
    /\|\s*(\d{3,6})\s*\|\s*(\d{4}-\d{2}-\d{2})\s*\|\s*([\d,\s]+?)\s*\|/g;

  let m: RegExpExecArray | null;
  while ((m = tableRowRe.exec(html)) !== null) {
    const draw_number = parseInt(m[1], 10);
    const draw_date = m[2];
    const numStr = m[3];

    // Parse "3,16,17,21,22,45" or "3, 16, 17, 21, 22, 45"
    const nums = numStr
      .split(",")
      .map((s) => parseInt(s.trim(), 10))
      .filter((n) => !isNaN(n) && n >= 1 && n <= 58);

    if (nums.length !== 6) continue;
    if (new Set(nums).size !== 6) continue;
    if (draw_number < 1 || draw_number > 99999) continue;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(draw_date)) continue;

    nums.sort((a, b) => a - b);

    draws.push({
      draw_number,
      draw_date,
      n1: nums[0],
      n2: nums[1],
      n3: nums[2],
      n4: nums[3],
      n5: nums[4],
      n6: nums[5],
      source: url,
    });
  }

  // Strategy 2: Parse raw HTML <td> cells if markdown parse got nothing
  if (draws.length === 0) {
    // <td>6147</td><td>2026-06-21</td><td>3,16,17,21,22,45</td>
    const tdPattern =
      /<td[^>]*>\s*(\d{3,6})\s*<\/td>\s*<td[^>]*>\s*(\d{4}-\d{2}-\d{2})\s*<\/td>\s*<td[^>]*>\s*([\d,\s]+?)\s*<\/td>/gi;

    while ((m = tdPattern.exec(html)) !== null) {
      const draw_number = parseInt(m[1], 10);
      const draw_date = m[2];
      const nums = m[3]
        .split(",")
        .map((s) => parseInt(s.trim(), 10))
        .filter((n) => !isNaN(n) && n >= 1 && n <= 58);

      if (nums.length !== 6 || new Set(nums).size !== 6) continue;
      nums.sort((a, b) => a - b);

      draws.push({
        draw_number,
        draw_date,
        n1: nums[0], n2: nums[1], n3: nums[2],
        n4: nums[3], n5: nums[4], n6: nums[5],
        source: url,
      });
    }
  }

  // Deduplicate within page (shouldn't happen but be safe)
  const seen = new Set<number>();
  const unique = draws.filter((d) => {
    if (seen.has(d.draw_number)) return false;
    seen.add(d.draw_number);
    return true;
  });

  return { draws: unique, total_pages, page: pageNum, url };
}

// ─── Fetch one page ───────────────────────────────────────────────────────────

async function fetchPage(pageNum: number): Promise<PageResult> {
  const url = BASE_URL.replace("{PAGE}", String(pageNum));
  try {
    const res = await fetch(url, {
      headers: HEADERS,
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) {
      return { draws: [], total_pages: null, page: pageNum, url, error: `HTTP ${res.status}` };
    }
    const html = await res.text();
    return parseLottolyzerPage(html, pageNum, url);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return { draws: [], total_pages: null, page: pageNum, url, error: msg };
  }
}

// ─── Main public API ──────────────────────────────────────────────────────────

/**
 * Scrape just the first page (latest 50 draws).
 * Used for the daily cron / "Fetch latest" button.
 */
export async function scrapeDraws(): Promise<{
  draws: ScrapedDraw[];
  source: string;
  log: string[];
  error?: string;
}> {
  const log: string[] = [];
  const url = BASE_URL.replace("{PAGE}", "1");
  log.push(`[scraper] Fetching page 1: ${url}`);

  const result = await fetchPage(1);
  if (result.error) {
    log.push(`[scraper] ERROR: ${result.error}`);
    return { draws: [], source: url, log, error: result.error };
  }

  log.push(`[scraper] Found ${result.draws.length} draws on page 1 (total pages: ${result.total_pages ?? "unknown"})`);
  return { draws: result.draws, source: url, log };
}

/**
 * Scrape all pages from Lottolyzer.
 * Starts at page 1, reads total pages, then fetches all remaining pages.
 * Stops early if stopAtDrawNumber is encountered (all existing already in DB).
 *
 * @param maxPages      Safety cap (default 60 — covers all ~55 pages)
 * @param delayMs       Delay between requests in ms (default 500ms)
 * @param stopAtDrawNumber  Stop if we see this draw number or older
 */
export async function scrapeAllPages(
  maxPages = 60,
  delayMs = 500,
  stopAtDrawNumber?: number
): Promise<ScrapeResult> {
  const log: string[] = [];
  const allDraws: ScrapedDraw[] = [];
  let pages_fetched = 0;
  let pages_failed = 0;
  let pages_empty = 0;
  let total_pages = maxPages;
  const seen = new Set<number>();

  log.push(`[scraper] Starting full history import from Lottolyzer`);
  log.push(`[scraper] URL pattern: ${BASE_URL}`);

  for (let pageNum = 1; pageNum <= total_pages && pageNum <= maxPages; pageNum++) {
    log.push(`[scraper] Page ${pageNum}/${total_pages}…`);

    const result = await fetchPage(pageNum);

    if (result.error) {
      log.push(`[scraper]   ✗ Failed: ${result.error}`);
      pages_failed++;
      // After 3 consecutive failures, abort
      if (pages_failed >= 3 && pages_fetched === 0) {
        log.push(`[scraper]   Aborting — too many failures with no successful fetches`);
        break;
      }
      await delay(delayMs);
      continue;
    }

    pages_fetched++;

    // Update total pages from first successful response
    if (result.total_pages && result.total_pages > 0 && pageNum === 1) {
      total_pages = Math.min(result.total_pages, maxPages);
      log.push(`[scraper]   Total pages detected: ${result.total_pages} (capped at ${total_pages})`);
    }

    if (result.draws.length === 0) {
      log.push(`[scraper]   Empty page — stopping`);
      pages_empty++;
      break;
    }

    log.push(`[scraper]   ✓ ${result.draws.length} draws found`);

    let stopped = false;
    for (const draw of result.draws) {
      if (seen.has(draw.draw_number)) continue;
      seen.add(draw.draw_number);

      if (stopAtDrawNumber !== undefined && draw.draw_number <= stopAtDrawNumber) {
        log.push(`[scraper]   Reached draw #${draw.draw_number} (≤ stopAt ${stopAtDrawNumber}) — stopping early`);
        stopped = true;
        break;
      }

      allDraws.push(draw);
    }

    if (stopped) break;

    // Polite delay between requests
    if (pageNum < total_pages) {
      await delay(delayMs);
    }
  }

  log.push(
    `[scraper] Complete: ${allDraws.length} draws collected, ` +
    `${pages_fetched} pages OK, ${pages_failed} failed, ${pages_empty} empty`
  );

  return {
    draws: allDraws,
    pages_fetched,
    pages_failed,
    pages_empty,
    total_pages,
    source: BASE_URL,
    log,
  };
}

function delay(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

// ─── Seed data (real draws from Lottolyzer page 1, June 2026) ────────────────
// Used by /api/seed-demo as a quick-start without needing auth.
// These are REAL results verified from en.lottolyzer.com on 2026-06-23.

export function getSeedDraws(): InsertDraw[] {
  return [
    { draw_number:6147, draw_date:"2026-06-21", n1:3,  n2:16, n3:17, n4:21, n5:22, n6:45, source:"lottolyzer.com" },
    { draw_number:6146, draw_date:"2026-06-20", n1:7,  n2:15, n3:19, n4:30, n5:36, n6:52, source:"lottolyzer.com" },
    { draw_number:6145, draw_date:"2026-06-17", n1:6,  n2:27, n3:38, n4:43, n5:45, n6:57, source:"lottolyzer.com" },
    { draw_number:6144, draw_date:"2026-06-14", n1:6,  n2:7,  n3:13, n4:25, n5:48, n6:54, source:"lottolyzer.com" },
    { draw_number:6143, draw_date:"2026-06-13", n1:3,  n2:6,  n3:14, n4:26, n5:44, n6:53, source:"lottolyzer.com" },
    { draw_number:6142, draw_date:"2026-06-10", n1:8,  n2:38, n3:45, n4:51, n5:53, n6:56, source:"lottolyzer.com" },
    { draw_number:6141, draw_date:"2026-06-07", n1:12, n2:13, n3:16, n4:17, n5:42, n6:48, source:"lottolyzer.com" },
    { draw_number:6140, draw_date:"2026-06-06", n1:34, n2:35, n3:41, n4:43, n5:46, n6:55, source:"lottolyzer.com" },
    { draw_number:6139, draw_date:"2026-06-03", n1:13, n2:15, n3:21, n4:30, n5:33, n6:43, source:"lottolyzer.com" },
    { draw_number:6138, draw_date:"2026-05-31", n1:6,  n2:25, n3:36, n4:38, n5:49, n6:50, source:"lottolyzer.com" },
    { draw_number:6137, draw_date:"2026-05-30", n1:14, n2:26, n3:29, n4:34, n5:38, n6:45, source:"lottolyzer.com" },
    { draw_number:6136, draw_date:"2026-05-27", n1:3,  n2:7,  n3:10, n4:38, n5:42, n6:52, source:"lottolyzer.com" },
    { draw_number:6135, draw_date:"2026-05-24", n1:11, n2:19, n3:25, n4:34, n5:50, n6:53, source:"lottolyzer.com" },
    { draw_number:6134, draw_date:"2026-05-23", n1:21, n2:27, n3:32, n4:45, n5:46, n6:52, source:"lottolyzer.com" },
    { draw_number:6133, draw_date:"2026-05-20", n1:7,  n2:8,  n3:14, n4:27, n5:34, n6:54, source:"lottolyzer.com" },
    { draw_number:6132, draw_date:"2026-05-17", n1:1,  n2:4,  n3:6,  n4:18, n5:37, n6:58, source:"lottolyzer.com" },
    { draw_number:6131, draw_date:"2026-05-16", n1:8,  n2:12, n3:23, n4:26, n5:38, n6:42, source:"lottolyzer.com" },
    { draw_number:6130, draw_date:"2026-05-13", n1:5,  n2:12, n3:29, n4:31, n5:42, n6:44, source:"lottolyzer.com" },
    { draw_number:6129, draw_date:"2026-05-10", n1:8,  n2:16, n3:17, n4:28, n5:33, n6:41, source:"lottolyzer.com" },
    { draw_number:6128, draw_date:"2026-05-09", n1:19, n2:27, n3:43, n4:44, n5:50, n6:55, source:"lottolyzer.com" },
    { draw_number:6127, draw_date:"2026-05-06", n1:2,  n2:3,  n3:11, n4:12, n5:18, n6:43, source:"lottolyzer.com" },
    { draw_number:6126, draw_date:"2026-05-03", n1:11, n2:15, n3:17, n4:22, n5:37, n6:42, source:"lottolyzer.com" },
    { draw_number:6125, draw_date:"2026-05-02", n1:3,  n2:16, n3:24, n4:38, n5:45, n6:48, source:"lottolyzer.com" },
    { draw_number:6124, draw_date:"2026-04-29", n1:33, n2:36, n3:41, n4:44, n5:52, n6:55, source:"lottolyzer.com" },
    { draw_number:6123, draw_date:"2026-04-26", n1:8,  n2:11, n3:18, n4:25, n5:39, n6:58, source:"lottolyzer.com" },
    { draw_number:6122, draw_date:"2026-04-25", n1:17, n2:21, n3:27, n4:33, n5:38, n6:42, source:"lottolyzer.com" },
    { draw_number:6121, draw_date:"2026-04-22", n1:9,  n2:12, n3:16, n4:42, n5:46, n6:58, source:"lottolyzer.com" },
    { draw_number:6120, draw_date:"2026-04-19", n1:9,  n2:17, n3:26, n4:44, n5:54, n6:58, source:"lottolyzer.com" },
    { draw_number:6119, draw_date:"2026-04-18", n1:6,  n2:8,  n3:27, n4:33, n5:34, n6:56, source:"lottolyzer.com" },
    { draw_number:6118, draw_date:"2026-04-15", n1:5,  n2:6,  n3:10, n4:20, n5:24, n6:50, source:"lottolyzer.com" },
    { draw_number:6117, draw_date:"2026-04-12", n1:1,  n2:29, n3:35, n4:40, n5:43, n6:52, source:"lottolyzer.com" },
    { draw_number:6116, draw_date:"2026-04-11", n1:14, n2:21, n3:22, n4:40, n5:52, n6:58, source:"lottolyzer.com" },
    { draw_number:6115, draw_date:"2026-04-08", n1:7,  n2:8,  n3:11, n4:14, n5:42, n6:48, source:"lottolyzer.com" },
    { draw_number:6114, draw_date:"2026-04-07", n1:3,  n2:11, n3:27, n4:33, n5:51, n6:53, source:"lottolyzer.com" },
    { draw_number:6113, draw_date:"2026-04-05", n1:1,  n2:11, n3:20, n4:31, n5:54, n6:57, source:"lottolyzer.com" },
    { draw_number:6112, draw_date:"2026-04-04", n1:16, n2:18, n3:34, n4:49, n5:53, n6:54, source:"lottolyzer.com" },
    { draw_number:6111, draw_date:"2026-04-01", n1:7,  n2:10, n3:34, n4:40, n5:46, n6:53, source:"lottolyzer.com" },
    { draw_number:6110, draw_date:"2026-03-29", n1:10, n2:14, n3:21, n4:32, n5:36, n6:58, source:"lottolyzer.com" },
    { draw_number:6109, draw_date:"2026-03-28", n1:9,  n2:34, n3:35, n4:45, n5:47, n6:50, source:"lottolyzer.com" },
    { draw_number:6108, draw_date:"2026-03-25", n1:15, n2:17, n3:19, n4:29, n5:39, n6:55, source:"lottolyzer.com" },
    { draw_number:6107, draw_date:"2026-03-22", n1:27, n2:28, n3:30, n4:31, n5:49, n6:57, source:"lottolyzer.com" },
    { draw_number:6106, draw_date:"2026-03-21", n1:15, n2:19, n3:27, n4:30, n5:32, n6:52, source:"lottolyzer.com" },
    { draw_number:6105, draw_date:"2026-03-18", n1:22, n2:24, n3:34, n4:35, n5:36, n6:41, source:"lottolyzer.com" },
    { draw_number:6104, draw_date:"2026-03-15", n1:18, n2:19, n3:29, n4:30, n5:36, n6:54, source:"lottolyzer.com" },
    { draw_number:6103, draw_date:"2026-03-14", n1:3,  n2:15, n3:31, n4:50, n5:54, n6:58, source:"lottolyzer.com" },
    { draw_number:6102, draw_date:"2026-03-11", n1:2,  n2:16, n3:20, n4:33, n5:34, n6:49, source:"lottolyzer.com" },
    { draw_number:6101, draw_date:"2026-03-08", n1:8,  n2:16, n3:22, n4:33, n5:53, n6:56, source:"lottolyzer.com" },
    { draw_number:6100, draw_date:"2026-03-07", n1:4,  n2:5,  n3:13, n4:17, n5:22, n6:54, source:"lottolyzer.com" },
    { draw_number:6099, draw_date:"2026-03-04", n1:7,  n2:10, n3:18, n4:23, n5:26, n6:41, source:"lottolyzer.com" },
    { draw_number:6098, draw_date:"2026-03-01", n1:26, n2:34, n3:39, n4:46, n5:47, n6:49, source:"lottolyzer.com" },
  ];
}
