import { NextResponse } from "next/server";
import { one } from "@/lib/db";
import { missingMigrations } from "@/lib/schema-repair";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const started = Date.now();
    const row = await one<{ now: string }>("select now()::text as now");
    // One small query timed from the function: a large number means the database is far from it.
    const db_ms = Date.now() - started;
    const schema = (await missingMigrations()).map((m) => m.file);
    // Never cached: a watcher comparing this to the newest commit must see the deployment that is
    // answering now, not the one the edge happened to keep.
    const noStore = { "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0" };
    return NextResponse.json({ ok: true, schema: schema.length ? schema : "ok", db: "up", db_ms, region: process.env.VERCEL_REGION ?? "local", time: row?.now, version: process.env.VERCEL_GIT_COMMIT_SHA ?? "dev" }, { headers: noStore });
  } catch (err) {
    return NextResponse.json({ ok: false, db: "down", error: (err as Error).message.slice(0, 120) }, { status: 503 });
  }
}
