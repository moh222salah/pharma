import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";

export default async function LocaleHome({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const user = await getSessionUser();
  redirect(user ? `/${locale}/today` : `/${locale}/login`);
}
