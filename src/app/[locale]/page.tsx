import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { landingPathFor } from "@/lib/shop-settings";
import { shopSettings } from "@/lib/shop-settings-server";

// The landing depends on who is signed in: never prerender it (a build has no database).
export const dynamic = "force-dynamic";

export default async function LocaleHome({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const user = await getSessionUser();
  if (!user) redirect(`/${locale}/login`);
  // The shop's own switch decides where the counter opens, not a hard-coded path.
  const shop = await shopSettings();
  redirect(`/${locale}/${landingPathFor(user, shop.cashierLanding)}`);
}
