import { NextResponse } from "next/server";
import { getSeedDraws } from "@/lib/scraper";
import { getSupabase, insertDraws, refreshViews } from "@/lib/supabase";

export async function POST(req: Request) {
  const auth = req.headers.get("authorization");
  if (auth !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const seeds = getSeedDraws();

  // getSupabase() called lazily inside handler — safe during build
  const { data: existing } = await getSupabase()
    .from("draws")
    .select("draw_number")
    .in("draw_number", seeds.map((s) => s.draw_number));

  const existingSet = new Set((existing ?? []).map((e: { draw_number: number }) => e.draw_number));
  const newDraws = seeds.filter((s) => !existingSet.has(s.draw_number));

  if (newDraws.length === 0) {
    return NextResponse.json({ message: "Sample data already loaded", inserted: 0 });
  }

  const { inserted, error } = await insertDraws(newDraws);
  if (error) return NextResponse.json({ error }, { status: 500 });

  await refreshViews();

  return NextResponse.json({ message: `Seeded ${inserted} sample draws`, inserted });
}

export async function GET(req: Request) {
  return POST(req);
}
