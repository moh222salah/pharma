import { NextResponse } from "next/server";
import { HttpError } from "./rbac";
import type { SessionUser } from "./auth";
import { getSessionUser } from "./auth";

export function ok(data: unknown = { ok: true }, init?: ResponseInit) {
  return NextResponse.json(data, init);
}

export function fail(status: number, error: string, extra?: Record<string, unknown>) {
  return NextResponse.json({ error, ...extra }, { status });
}

export function handleError(err: unknown) {
  if (err instanceof HttpError) return fail(err.status, err.message);
  console.error("[api]", err);
  const message = err instanceof Error ? err.message : "server_error";
  return fail(500, "server_error", { detail: message.slice(0, 200) });
}

export async function requireUser(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) throw new HttpError(401, "unauthorized");
  return user;
}

/** The role that may look at everything and change nothing. */
export const VIEWER_ROLE = "viewer";

/**
 * Any route that writes calls this instead of requireUser. The viewer is refused here, on the
 * server, for every write in the product - a sale, a shift, a stock edit, a setting, a chat
 * message, an export: the UI hiding a button is a courtesy, this is the rule.
 */
export async function requireEditor(): Promise<SessionUser> {
  const user = await requireUser();
  if (user.role === VIEWER_ROLE) throw new HttpError(403, "viewer_read_only");
  return user;
}

export async function readJson<T = any>(req: Request): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    throw new HttpError(400, "invalid_json");
  }
}

export function str(value: unknown, max = 500): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length ? trimmed.slice(0, max) : null;
}

export function num(value: unknown, fallback = 0): number {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : fallback;
}
