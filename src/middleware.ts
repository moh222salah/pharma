import { NextResponse, type NextRequest } from "next/server";
import { isLocale } from "@/lib/i18n";

const SAFE = new Set(["GET", "HEAD", "OPTIONS"]);

/** The session cookie is SameSite=lax; this is the second lock. A browser names the page that sent
    every write, and a write from any page but our own is refused. */
function crossSiteWrite(req: NextRequest) {
  if (SAFE.has(req.method)) return false;
  const origin = req.headers.get("origin");
  if (!origin) return false;
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  try {
    return new URL(origin).host !== host;
  } catch {
    return true;
  }
}

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (pathname.startsWith("/api/")) {
    return crossSiteWrite(req) ? NextResponse.json({ error: "bad_origin" }, { status: 403 }) : NextResponse.next();
  }
  const first = pathname.split("/")[1];
  if (first && isLocale(first)) return NextResponse.next();
  const url = req.nextUrl.clone();
  url.pathname = `/en${pathname === "/" ? "" : pathname}`;
  return NextResponse.redirect(url);
}

export const config = {
  // The pack reader's own text-recognition files are static assets served from /tess, like the
  // icons and stickers: they are not pages, so the locale router must leave them alone - a
  // sticker redirected into a locale folder simply 404s, and the message draws nothing.
  matcher: ["/api/:path*", "/((?!api|_next|tess|stickers|sw.js|manifest.webmanifest|manifest-ar.webmanifest|icons|favicon.ico).*)"],
};
