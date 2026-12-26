import { redirect } from "next/navigation";
import { getImpersonation, getSessionUser } from "@/lib/auth";
import { isLocale, type Locale } from "@/lib/i18n";
import { Shell } from "@/components/Shell";
import { q } from "@/lib/db";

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
  const acting = await getImpersonation();

  // One language in the header: the screen is already in one, and a half-translated label is the
  // first string a reader sees.
  const branchLabel = user.role === "owner"
    ? (safe === "ar" ? user.active_branch_ar : user.active_branch_en) || (safe === "ar" ? "كل الفروع" : "All branches")
    : (safe === "ar" ? user.branch_name_ar : user.branch_name_en) || user.branch_name_ar || user.branch_name_en || "—";

  // The header names the cashier by the branch's own stored code, so it reads «Pharma B1» rather than
  // a sentence, and it follows the branch the moment it changes.
  const branchId = user.role === "owner" ? user.active_branch_id ?? null : user.branch_id ?? null;
  const codeRow = branchId
    ? (await q<{ c: string | null }>(`select coalesce(short_code, code) as c from branches where id = $1`, [branchId]))[0]
    : undefined;
  const branchCode = codeRow?.c ?? null;

  return (
    <Shell locale={safe} user={{ name: user.name, role: user.role, email: user.email, perms: user.perms, role_name_ar: user.role_name_ar, role_name_en: user.role_name_en }} branchLabel={branchLabel} branchCode={branchCode} actingAs={acting ? { actorName: acting.actorName } : null}>
      {children}
    </Shell>
  );
}
