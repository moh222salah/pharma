import { fail, handleError, ok, readJson, requireEditor, requireUser, str } from "@/lib/api";
import { q, tx } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const me = await requireUser();
    // A search runs over the conversations this person is in and over what was said inside them:
    // finding a conversation is half the job, finding the line in it is the other half.
    const term = str(new URL(req.url).searchParams.get("q"), 60);
    const like = term ? `%${term.replace(/[%_]/g, (m) => "\\" + m)}%` : null;
    const conversations = await q(
      `select c.id, c.kind, c.title, c.created_at, c.updated_at,
              cm.pinned_at, cm.archived_at, cm.favourite,
              lm.body as last_message, lm.message_type as last_message_type,
              lm.created_at as last_message_at, lm.sender_id as last_sender_id,
              lu.name as last_sender_name,
              (select count(*)::int from chat_messages um
                where um.conversation_id = c.id and um.created_at > cm.last_read_at
                  and um.sender_id <> $1 and um.deleted_at is null) as unread_count,
              (select json_agg(json_build_object('id', u.id, 'name', u.name, 'role', u.role, 'avatar_url', u.avatar_url,
                    'branch_ar', coalesce(b.name_ar,'—'), 'branch_en', coalesce(b.name_en,'—')))
                 from chat_members m join users u on u.id=m.user_id
                 left join branches b on b.id=u.branch_id
                where m.conversation_id=c.id and u.active) as participants,
              -- The one line that matched, so a hit reads as a message and not as a conversation
              -- that merely contains the word somewhere.
              case when $2::text is null then null else (
                select json_build_object('id', mm.id, 'body', mm.body, 'message_type', mm.message_type,
                                          'created_at', mm.created_at, 'sender_name', mu.name)
                  from chat_messages mm join users mu on mu.id = mm.sender_id
                 where mm.conversation_id = c.id and mm.deleted_at is null
                   and (mm.body ilike $2 or coalesce(c.title,'') ilike $2)
                 order by mm.created_at desc limit 1
              ) end as match
         from chat_members cm
         join chat_conversations c on c.id=cm.conversation_id
         left join lateral (
           select body, message_type, created_at, sender_id from chat_messages
            where conversation_id=c.id and deleted_at is null
            order by created_at desc limit 1
         ) lm on true
         left join users lu on lu.id = lm.sender_id
        where cm.user_id=$1
          and ($2::text is null
               or coalesce(c.title,'') ilike $2
               -- A search is for a topic, not only for a line: a chat with the person whose name
               -- matches is a hit too, and so is anything said inside it.
               or exists (select 1 from chat_members pm join users pu on pu.id = pm.user_id
                           where pm.conversation_id = c.id and pu.active and pu.name ilike $2)
               or exists (select 1 from chat_messages sm
                           where sm.conversation_id = c.id and sm.deleted_at is null and sm.body ilike $2))
        order by (cm.pinned_at is not null) desc, coalesce(lm.created_at,c.updated_at) desc
        limit 100`,
      [me.id, like],
    );
    // The archive row's count is its own question: archived conversations are out of the list until
    // the shop asks for them, so the row has to say how many are waiting there.
    const archived = await q<{ n: number }>(
      `select count(*)::int as n from chat_members cm
        where cm.user_id=$1 and cm.archived_at is not null`, [me.id],
    );
    return ok({ conversations, archived_count: archived[0]?.n ?? 0 });
  } catch (err) {
    return handleError(err);
  }
}

/** Pin, favourite or archive one conversation for this person alone. */
export async function PATCH(req: Request) {
  try {
    const me = await requireEditor();
    const body = await readJson<{ id?: string; pinned?: boolean; favourite?: boolean; archived?: boolean }>(req);
    const id = str(body.id, 64);
    if (!id) return fail(400, "missing_id");
    const sets: string[] = [];
    const vals: unknown[] = [id, me.id];
    if (typeof body.pinned === "boolean") { vals.push(body.pinned); sets.push(`pinned_at = case when $${vals.length} then now() else null end`); }
    if (typeof body.favourite === "boolean") { vals.push(body.favourite); sets.push(`favourite = $${vals.length}`); }
    if (typeof body.archived === "boolean") { vals.push(body.archived); sets.push(`archived_at = case when $${vals.length} then now() else null end`); }
    if (!sets.length) return fail(400, "nothing_to_change");
    const rows = await q(
      `update chat_members set ${sets.join(", ")}
        where conversation_id = $1 and user_id = $2
        returning conversation_id, pinned_at, archived_at, favourite`, vals,
    );
    if (!rows.length) return fail(404, "not_a_member");
    return ok({ conversation: rows[0] });
  } catch (err) {
    return handleError(err);
  }
}

export async function POST(req: Request) {
  try {
    const me = await requireEditor();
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
           on conflict (org_id, direct_key) do nothing returning id`,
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
