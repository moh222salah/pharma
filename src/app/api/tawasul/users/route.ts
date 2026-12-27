import { requireUser, ok, handleError } from "@/lib/api";
import { q } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const me = await requireUser();
    const term = new URL(req.url).searchParams.get("q")?.trim().slice(0, 80) ?? "";
    const users = await q(
      `select u.id, u.name, u.email, u.role, u.branch_id,
              coalesce(b.name_ar, '—') as branch_name_ar,
              coalesce(b.name_en, '—') as branch_name_en
         from users u left join branches b on b.id = u.branch_id
        where u.active and u.id <> $1
          and ($2 = '' or u.name ilike '%' || $2 || '%' or u.email ilike '%' || $2 || '%'
               or b.name_ar ilike '%' || $2 || '%' or b.name_en ilike '%' || $2 || '%')
        order by b.code nulls first, u.name
        limit 60`,
      [me.id, term],
    );
    return ok({ users });
  } catch (err) {
    return handleError(err);
  }
}
