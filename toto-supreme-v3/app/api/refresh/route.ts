import { NextResponse } from "next/server";
import { refreshViews } from "@/lib/supabase";

export async function POST(req: Request) {
  const auth = req.headers.get("authorization");
  if (auth !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  await refreshViews();
  return NextResponse.json({ message: "Views refreshed" });
}
