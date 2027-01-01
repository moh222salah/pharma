import { one } from "@/lib/db";
import { HttpError } from "@/lib/rbac";

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function requireMember(conversationId: string, userId: string) {
  if (!UUID.test(conversationId)) throw new HttpError(400, "invalid_conversation");
  const member = await one(`select 1 from chat_members where conversation_id=$1 and user_id=$2`, [conversationId, userId]);
  if (!member) throw new HttpError(404, "conversation_not_found");
}


/** One message as the screen reads it. $1 is always the reader. */
export const MESSAGE_SELECT = `
  select m.id, m.conversation_id, m.sender_id, m.message_type, m.body, m.product_snapshot, m.created_at,
         m.edited_at, (m.deleted_at is not null) as deleted, m.forwarded, u.name as sender_name,
         case when rm.id is null then null else json_build_object('id', rm.id, 'sender_name', ru.name,
              'message_type', rm.message_type, 'body', left(rm.body, 160), 'deleted', rm.deleted_at is not null) end as reply,
         coalesce((select json_agg(json_build_object('user_id', r.user_id, 'name', x.name, 'read_at', r.read_at))
             from chat_message_receipts r join users x on x.id = r.user_id where r.message_id = m.id), '[]'::json) as receipts,
         coalesce((select json_agg(json_build_object('emoji', re.emoji, 'user_id', re.user_id, 'name', x.name) order by re.created_at)
             from chat_reactions re join users x on x.id = re.user_id where re.message_id = m.id), '[]'::json) as reactions,
         exists(select 1 from chat_stars s where s.message_id = m.id and s.user_id = $1) as starred,
         (select json_build_object('id', a.id, 'mime', a.mime_type, 'meta', a.meta)
             from chat_attachments a where a.message_id = m.id limit 1) as file
    from chat_messages m
    join users u on u.id = m.sender_id
    left join chat_messages rm on rm.id = m.reply_to
    left join users ru on ru.id = rm.sender_id`;
