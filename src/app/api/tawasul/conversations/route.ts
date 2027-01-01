import { requireUser, ok, fail, readJson, handleError, str } from "@/lib/api";
import { q, tx } from "@/lib/db";
import { requireMember } from "@/lib/tawasul/server";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const me = await requireUser();
    // The list is asked for every few seconds while the screen is open, which is what "online" means here.
    await q(
      `insert into chat_presence(user_id) values($1)
       on conflict (user_id) do update set seen_at=now() where chat_presence.seen_at < now() - interval '20 seconds'`,
      [me.id],
    );
    const conversations = await q(
      `select c.id, c.kind, c.title, c.created_at, c.updated_at,
              (cm.pinned_at is not null) as pinned, (cm.archived_at is not null) as archived, cm.muted,
              lm.body as last_message, lm.message_type as last_message_type,
              lm.created_at as last_message_at, lm.sender_id as last_sender_id,
              (select u.name from users u where u.id = lm.sender_id) as last_sender_name,
              (select bool_and(r.read_at is not null) from chat_message_receipts r where r.message_id = lm.id) as last_read,
              (select count(*)::int from chat_messages um
                where um.conversation_id = c.id and um.created_at > cm.last_read_at
                  and um.sender_id <> $1 and um.deleted_at is null) as unread_count,
              (select json_agg(t.name) from chat_members tm join users t on t.id=tm.user_id
                where tm.conversation_id=c.id and tm.user_id<>$1 and tm.typing_at > now() - interval '6 seconds') as typing,
              (select json_agg(json_build_object('id', u.id, 'name', u.name, 'role', u.role,
                    'branch_ar', coalesce(b.name_ar,'—'), 'branch_en', coalesce(b.name_en,'—'),
                    'online', coalesce(p.seen_at > now() - interval '45 seconds', false), 'seen_at', p.seen_at))
                 from chat_members m join users u on u.id=m.user_id
                 left join branches b on b.id=u.branch_id
                 left join chat_presence p on p.user_id=u.id
                where m.conversation_id=c.id and u.active) as participants
         from chat_members cm
         join chat_conversations c on c.id=cm.conversation_id
         left join lateral (
           select id, body, message_type, created_at, sender_id from chat_messages
            where conversation_id=c.id and deleted_at is null
            order by created_at desc limit 1
         ) lm on true
        where cm.user_id=$1
        order by cm.pinned_at desc nulls last, coalesce(lm.created_at,c.updated_at) desc
        limit 100`,
      [me.id],
    );
    return ok({ conversations });
  } catch (err) {
    return handleError(err);
  }
}

/** Pin, mute or archive: each is the reader's own choice and touches only their membership. */
export async function PATCH(req: Request) {
  try {
    const me = await requireUser();
    const body = await readJson<{ conversation_id?: string; pinned?: boolean; muted?: boolean; archived?: boolean }>(req);
    const id = String(body.conversation_id ?? "");
    await requireMember(id, me.id);
    await q(
      `update chat_members set
          pinned_at = case when $3::boolean is null then pinned_at when $3 then now() else null end,
          muted = coalesce($4::boolean, muted),
          archived_at = case when $5::boolean is null then archived_at when $5 then now() else null end
        where conversation_id=$1 and user_id=$2`,
      [id, me.id, body.pinned ?? null, body.muted ?? null, body.archived ?? null],
    );
    return ok();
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
