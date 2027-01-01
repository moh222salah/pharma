import { fail, handleError, ok, readJson, requireEditor, requireUser } from "@/lib/api";
import { one, q } from "@/lib/db";

export const dynamic = "force-dynamic";

/** One reaction per person per message, the way every chat people already use works: tapping the
 *  same emoji again takes it back, tapping another replaces it. */
export async function POST(req: Request) {
  try {
    const me = await requireEditor();
    const body = await readJson<{ message_id?: string; emoji?: string }>(req);
    const messageId = String(body.message_id ?? "");
    const emoji = String(body.emoji ?? "").slice(0, 8);
    if (!/^[0-9a-f-]{36}$/i.test(messageId)) return fail(400, "invalid_message");
    if (!emoji) return fail(400, "invalid_emoji");
    const message = await one<{ conversation_id: string }>(`select conversation_id from chat_messages where id=$1 and deleted_at is null`, [messageId]);
    if (!message) return fail(404, "message_not_found");
    const member = await one(`select 1 from chat_members where conversation_id=$1 and user_id=$2`, [message.conversation_id, me.id]);
    if (!member) return fail(404, "conversation_not_found");

    const existing = await one<{ emoji: string }>(`select emoji from chat_reactions where message_id=$1 and user_id=$2`, [messageId, me.id]);
    if (existing?.emoji === emoji) {
      await q(`delete from chat_reactions where message_id=$1 and user_id=$2`, [messageId, me.id]);
    } else {
      await q(
        `insert into chat_reactions(message_id, user_id, emoji) values ($1,$2,$3)
         on conflict (message_id, user_id) do update set emoji = excluded.emoji, created_at = now()`,
        [messageId, me.id, emoji],
      );
    }
    const reactions = await q<{ emoji: string; user_id: string; name: string }>(
      `select r.emoji, r.user_id, u.name from chat_reactions r join users u on u.id = r.user_id
        where r.message_id = $1 order by r.created_at`,
      [messageId],
    );
    return ok({ reactions });
  } catch (err) {
    return handleError(err);
  }
}
