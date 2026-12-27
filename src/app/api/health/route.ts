import { NextResponse } from "next/server";
import { one } from "@/lib/db";
import { missingMigrations } from "@/lib/schema-repair";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const row = await one<{ now: string }>("select now()::text as now");
    const schema = (await missingMigrations()).map((m) => m.file);
    return NextResponse.json({ ok: true, schema: schema.length ? schema : "ok", db: "up", time: row?.now, version: process.env.VERCEL_GIT_COMMIT_SHA ?? "dev" });
  } catch (err) {
    return NextResponse.json({ ok: false, db: "down", error: (err as Error).message.slice(0, 120) }, { status: 503 });
  }
}
