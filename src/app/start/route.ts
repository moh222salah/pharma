import { NextResponse } from "next/server";
import { shopSettings } from "@/lib/shop-settings-server";

/** Where a link with no language in it goes: the language the shop chose for itself. */
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const to = url.searchParams.get("to") ?? "/";
  const safe = to.startsWith("/") && !to.startsWith("//") ? to : "/";
  let locale = "ar";
  try {
    locale = (await shopSettings()).profile.basics.locale;
  } catch {
    // The shop's own default is Arabic; a database that cannot be read must not send an Arabic
    // shop to an English screen.
  }
  return NextResponse.redirect(new URL(`/${locale}${safe === "/" ? "" : safe}`, url));
}
