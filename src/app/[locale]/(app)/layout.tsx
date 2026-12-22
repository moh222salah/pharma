import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { isLocale, type Locale } from "@/lib/i18n";
import { Shell } from "@/components/Shell";

export const dynamic = "force-dynamic";

export default async function AppLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const safe: Locale = isLocale(locale) ? locale : "ar";
  const user = await getSessionUser();
  if (!user) redirect(`/${safe}/login`);

  // One language in the header: the screen is already in one, and a half-translated label is the
  // first string a reader sees.
  const branchLabel = user.role === "owner"
    ? (safe === "ar" ? user.active_branch_ar : user.active_branch_en) || (safe === "ar" ? "كل الفروع" : "All branches")
    : (safe === "ar" ? user.branch_name_ar : user.branch_name_en) || user.branch_name_ar || user.branch_name_en || "—";

  return (
    <Shell locale={safe} user={{ name: user.name, role: user.role, email: user.email }} branchLabel={branchLabel}>
      {children}
    </Shell>
  );
}
