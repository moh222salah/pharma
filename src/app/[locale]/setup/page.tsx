import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { isLocale, type Locale } from "@/lib/i18n";
import { PharmacySetupWizard } from "@/components/PharmacySetupWizard";

export const dynamic = "force-dynamic";

export default async function SetupPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const safe: Locale = isLocale(locale) ? locale : "ar";
  if (await getSessionUser()) redirect(`/${safe}/today`);
  return <main className="min-h-screen px-4 py-8 sm:px-6 lg:px-8"><div className="mx-auto flex min-h-[calc(100vh-4rem)] max-w-5xl items-center justify-center"><PharmacySetupWizard locale={safe} /></div></main>;
}
