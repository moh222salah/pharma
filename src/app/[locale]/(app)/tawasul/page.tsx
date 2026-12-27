import { requirePage } from "@/lib/guard";
import { isLocale, type Locale } from "@/lib/i18n";
import { TawasulApp } from "@/components/TawasulApp";

export const dynamic = "force-dynamic";

export default async function TawasulPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const safe: Locale = isLocale(locale) ? locale : "ar";
  const user = await requirePage(safe, "chat.view");
  return <TawasulApp locale={safe} meId={user.id} meName={user.name} />;
}
