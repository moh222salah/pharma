import { requireUser, ok, fail, readJson, handleError, str } from "@/lib/api";
import { q, tx } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const me = await requireUser();
    const conversations = await q(
      `select c.id, c.kind, c.title, c.created_at, c.updated_at,
              lm.body as last_message, lm.message_type as last_message_type,
              lm.created_at as last_message_at, lm.sender_id as last_sender_id,
              (select count(*)::int from chat_messages um
                where um.conversation_id = c.id and um.created_at > cm.last_read_at
                  and um.sender_id <> $1 and um.deleted_at is null) as unread_count,
              (select json_agg(json_build_object('id', u.id, 'name', u.name, 'role', u.role,
                    'branch_ar', coalesce(b.name_ar,'—'), 'branch_en', coalesce(b.name_en,'—')))
                 from chat_members m join users u on u.id=m.user_id
                 left join branches b on b.id=u.branch_id
                where m.conversation_id=c.id and u.active) as participants
         from chat_members cm
         join chat_conversations c on c.id=cm.conversation_id
         left join lateral (
           select body, message_type, created_at, sender_id from chat_messages
            where conversation_id=c.id and deleted_at is null
            order by created_at desc limit 1
         ) lm on true
        where cm.user_id=$1
        order by coalesce(lm.created_at,c.updated_at) desc
        limit 100`,
      [me.id],
    );
    return ok({ conversations });
  } catch (err) {
    return handleError(err);
  }
}

export async function POST(req: Request) {
  try {
    const me = await requireUser();
    const body = await readJson<{ kind?: string; title?: string; participant_ids?: string[] }>(req);
    const kind = body.kind === "group" ? "group" : "direct";
    const ids = [...new Set((Array.isArray(body.participant_ids) ? body.participant_ids : [])
      .filter((id): id is string => typeof id === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id) && id !== me.id))].slice(0, 49);
    if (kind === "direct" && ids.length !== 1) return fail(400, "direct_requires_one_participant");
    if (kind === "group" && ids.length < 2) return fail(400, "group_requires_two_participants");
    const active = await q<{ id: string }>(
      `select id from users where active and id = any($1::uuid[])`, [ids],
    );
    if (active.length !== ids.length) return fail(400, "invalid_participants");

    const sorted = [me.id, ...ids].sort();
    const directKey = kind === "direct" ? sorted.join(":") : null;
    const conversation = await tx(async (client) => {
      if (directKey) {
        const inserted = await client.query(
          `insert into chat_conversations(kind,title,direct_key,created_by)
           values('direct',null,$1,$2)
           on conflict (direct_key) do nothing returning id`,
          [directKey, me.id],
        );
        if (!inserted.rows[0]) {
          const existing = await client.query(
            `select id from chat_conversations where direct_key=$1`, [directKey],
          );
          return existing.rows[0];
        }
        const id = inserted.rows[0].id;
        await client.query(
          `insert into chat_members(conversation_id,user_id,member_role)
           values($1,$2,'owner'),($1,$3,'member') on conflict do nothing`,
          [id, me.id, ids[0]],
        );
        return { id };
      }
      const created = await client.query(
        `insert into chat_conversations(kind,title,created_by)
         values('group',$1,$2) returning id`,
        [str(body.title, 80) ?? "Pharma Team", me.id],
      );
      const id = created.rows[0].id;
      await client.query(
        `insert into chat_members(conversation_id,user_id,member_role)
         values($1,$2,'owner') on conflict do nothing`,
        [id, me.id],
      );
      for (const userId of ids) {
        await client.query(
          `insert into chat_members(conversation_id,user_id,member_role) values($1,$2,'member')`,
          [id, userId],
        );
      }
      return { id };
    });
    return ok({ id: conversation.id });
  } catch (err) {
    return handleError(err);
  }
}
