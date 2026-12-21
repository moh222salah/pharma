import { redirect } from "next/navigation";
import { getSessionUser, type SessionUser } from "./auth";
import { can, type Permission } from "./rbac";

/**
 * Page-level guard: a screen is only rendered for a role that holds the permission,
 * so hiding a link in the navigation is never the only control.
 */
export async function requirePage(locale: string, permission: Permission): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect(`/${locale}/login`);
  if (!can(user.role, permission)) redirect(`/${locale}/today`);
  return user;
}
