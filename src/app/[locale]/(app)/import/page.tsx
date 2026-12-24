import { requirePage } from "@/lib/guard";
import { isLocale, t, type Locale } from "@/lib/i18n";
import { PageHeader } from "@/components/ui";
import { ImportCatalogue } from "@/components/ImportCatalogue";

export const dynamic = "force-dynamic";

export default async function ImportPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const safe: Locale = isLocale(locale) ? locale : "ar";
  await requirePage(safe, "products.write");
  return (
    <>
      <PageHeader title={t(safe, "import_title")} subtitle={t(safe, "import_hint")} />
      <ImportCatalogue locale={safe} />
    </>
  );
}
