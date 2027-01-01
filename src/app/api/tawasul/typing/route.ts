import { fail, handleError, ok, readJson, requireEditor, requireUser } from "@/lib/api";
import { one, q } from "@/lib/db";

export const dynamic = "force-dynamic";

/** Typing is a heartbeat, not a message: it is written at most every few seconds and it expires on
 *  its own, so a closed tab or a dead phone leaves nothing behind to mislead anyone. */
export async function POST(req: Request) {
  try {
    const me = await requireEditor();
    const body = await readJson<{ conversation_id?: string; stop?: boolean }>(req);
    const conversationId = String(body.conversation_id ?? "");
    if (!/^[0-9a-f-]{36}$/i.test(conversationId)) return fail(400, "invalid_conversation");
    const member = await one(`select 1 from chat_members where conversation_id=$1 and user_id=$2`, [conversationId, me.id]);
    if (!member) return fail(404, "conversation_not_found");
    await q(
      `insert into chat_presence(conversation_id, user_id, typing_at, seen_at)
       values ($1,$2, case when $3 then null else now() end, now())
       on conflict (conversation_id, user_id)
       do update set typing_at = case when $3 then null else now() end, seen_at = now()`,
      [conversationId, me.id, Boolean(body.stop)],
    );
    return ok();
  } catch (err) {
    return handleError(err);
  }
}
