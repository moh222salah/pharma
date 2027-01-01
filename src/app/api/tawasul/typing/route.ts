import { requireUser, ok, readJson, handleError } from "@/lib/api";
import { q } from "@/lib/db";
import { requireMember } from "@/lib/tawasul/server";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const me = await requireUser();
    const body = await readJson<{ conversation_id?: string; typing?: boolean }>(req);
    const id = String(body.conversation_id ?? "");
    await requireMember(id, me.id);
    await q(`update chat_members set typing_at = case when $3 then now() else null end where conversation_id=$1 and user_id=$2`,
      [id, me.id, body.typing !== false]);
    return ok();
  } catch (err) {
    return handleError(err);
  }
}
