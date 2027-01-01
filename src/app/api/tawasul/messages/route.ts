import { requireUser, ok, fail, readJson, handleError, str } from "@/lib/api";
import { q, one, tx } from "@/lib/db";
import { audit } from "@/lib/audit";
import { MESSAGE_SELECT, UUID, requireMember } from "@/lib/tawasul/server";

export const dynamic = "force-dynamic";

const EMOJI = ["👍", "❤️", "😂", "😮", "😢", "🙏"];
const MEDIA: Record<string, { mimes: string[]; max: number }> = {
  image: { mimes: ["image/jpeg", "image/png", "image/webp"], max: 900_000 },
  audio: { mimes: ["audio/webm", "audio/mp4", "audio/ogg"], max: 1_500_000 },
};
const EDIT_MINUTES = 15;
const DELETE_HOURS = 48;

export async function GET(req: Request) {
  try {
    const me = await requireUser();
    const url = new URL(req.url);
    const conversationId = url.searchParams.get("conversation") ?? "";
    const since = url.searchParams.get("since");
    const search = url.searchParams.get("q")?.trim().slice(0, 80) ?? "";
    const starred = url.searchParams.get("starred") === "1";
    await requireMember(conversationId, me.id);

    // Search and the starred view read only; they mark nothing and move no cursor.
    if (search || starred) {
      const found = await q(
        `${MESSAGE_SELECT} where m.conversation_id=$2 and m.deleted_at is null
           and ($3 = '' or m.body ilike '%' || $3 || '%')
           and (not $4 or exists(select 1 from chat_stars s where s.message_id=m.id and s.user_id=$1))
         order by m.created_at desc limit 60`,
        [me.id, conversationId, search.replace(/[\\%_]/g, "\\$&"), starred],
      );
      return ok({ messages: found.reverse() });
    }

    const cursor = since && !Number.isNaN(Date.parse(since)) ? since : null;
    const state = await one<{ now: Date; last_read_at: Date; typing: string[] | null }>(
      `select clock_timestamp() as now, cm.last_read_at,
              (select json_agg(u.name) from chat_members t join users u on u.id=t.user_id
                where t.conversation_id=$1 and t.user_id<>$2 and t.typing_at > now() - interval '6 seconds') as typing
         from chat_members cm where cm.conversation_id=$1 and cm.user_id=$2`,
      [conversationId, me.id],
    );

    // Reading marks read, and a newly read message counts as changed so its sender's ticks turn.
    const unread = await one(
      `select 1 from chat_message_receipts r join chat_messages m on m.id=r.message_id
        where r.user_id=$2 and m.conversation_id=$1 and r.read_at is null limit 1`,
      [conversationId, me.id],
    );
    if (unread || !cursor) {
      await tx(async (client) => {
        await client.query(`update chat_members set last_read_at=now() where conversation_id=$1 and user_id=$2`, [conversationId, me.id]);
        await client.query(
          `with seen as (
             update chat_message_receipts r set read_at=now() from chat_messages m
              where r.message_id=m.id and m.conversation_id=$1 and r.user_id=$2 and r.read_at is null
              returning r.message_id)
           update chat_messages set changed_at=clock_timestamp() where id in (select message_id from seen)`,
          [conversationId, me.id],
        );
      });
    }

    // The overlap catches a write that was still committing when the last cursor was taken.
    const messages = await q(
      `${MESSAGE_SELECT} where m.conversation_id=$2
         and ($3::timestamptz is null or m.changed_at > $3::timestamptz - interval '5 seconds')
       order by m.created_at desc limit 100`,
      [me.id, conversationId, cursor],
    );
    return ok({
      messages: messages.reverse(), cursor: state?.now, typing: state?.typing ?? [],
      read_mark: cursor ? undefined : state?.last_read_at,
    });
  } catch (err) {
    return handleError(err);
  }
}

type Post = {
  conversation_id?: string; body?: string; message_type?: string; product_id?: string; client_id?: string;
  reply_to?: string; forward_of?: string;
  file?: { data?: string; mime?: string; duration?: number; peaks?: number[]; width?: number; height?: number };
};

export async function POST(req: Request) {
  try {
    const me = await requireUser();
    const body = await readJson<Post>(req);
    const conversationId = str(body.conversation_id, 36) ?? "";
    await requireMember(conversationId, me.id);

    let type = ["product", "announcement", "image", "audio"].includes(body.message_type ?? "") ? body.message_type! : "text";
    let messageBody = str(body.body, 4000) ?? "";
    let productSnapshot: unknown = null;
    let productId: string | null = null;
    let file: { mime: string; data: Buffer; meta: object } | null = null;
    let copyFrom: string | null = null;

    if (body.forward_of) {
      if (!UUID.test(body.forward_of)) return fail(400, "invalid_message");
      // Only what the sender can already read may be passed on.
      const source = await one<{ message_type: string; body: string; product_id: string | null; product_snapshot: unknown }>(
        `select m.message_type, m.body, m.product_id, m.product_snapshot from chat_messages m
           join chat_members c on c.conversation_id=m.conversation_id and c.user_id=$2
          where m.id=$1 and m.deleted_at is null`,
        [body.forward_of, me.id],
      );
      if (!source) return fail(404, "message_not_found");
      type = source.message_type === "announcement" ? "text" : source.message_type;
      messageBody = source.body; productId = source.product_id; productSnapshot = source.product_snapshot;
      copyFrom = body.forward_of;
    } else if (type === "product") {
      if (!body.product_id || !UUID.test(body.product_id)) return fail(400, "invalid_product");
      const product = await one(
        `select p.id,p.sku,p.name_ar,p.name_en,p.barcode,p.category,p.form,p.unit,
                pp.price::text as price,
                coalesce(sum(b.qty_on_hand) filter(where b.expiry_date >= current_date),0)::int as stock
           from products p
           left join product_prices pp on pp.product_id=p.id
             and pp.branch_id=coalesce($1::uuid, (select id from branches where active and not is_test order by code limit 1))
           left join batches b on b.product_id=p.id and b.branch_id=pp.branch_id
          where p.id=$2 and p.active
          group by p.id,pp.price`,
        [me.active_branch_id ?? me.branch_id, body.product_id],
      );
      if (!product) return fail(404, "product_not_found");
      productId = product.id;
      productSnapshot = product;
    } else if (type === "image" || type === "audio") {
      const rule = MEDIA[type];
      const mime = String(body.file?.mime ?? "").split(";")[0];
      const data = Buffer.from(String(body.file?.data ?? ""), "base64");
      if (!rule.mimes.includes(mime) || !data.length) return fail(400, "invalid_file");
      if (data.length > rule.max) return fail(413, "file_too_large");
      const size = (n: unknown, max: number) => (Number.isFinite(Number(n)) ? Math.max(0, Math.min(max, Number(n))) : 0);
      file = {
        mime, data,
        meta: type === "audio"
          ? { duration: size(body.file?.duration, 600), peaks: (body.file?.peaks ?? []).slice(0, 48).map((p) => size(p, 100)) }
          : { width: size(body.file?.width, 4000), height: size(body.file?.height, 4000) },
      };
    }
    if (!messageBody && (type === "text" || type === "announcement")) return fail(400, "empty_message");

    const replyTo = body.reply_to && UUID.test(body.reply_to) ? body.reply_to : null;
    // The device names each message, so a resend after a lost answer finds the first one.
    const clientId = UUID.test(body.client_id ?? "") ? body.client_id! : null;
    const id = await tx(async (client) => {
      if (clientId) {
        await client.query(`select pg_advisory_xact_lock(hashtext($1))`, [clientId]);
        const prior = await client.query(`select id from chat_messages where client_id = $1 and sender_id = $2`, [clientId, me.id]);
        if (prior.rows[0]) return prior.rows[0].id as string;
      }
      const inserted = await client.query(
        `insert into chat_messages(conversation_id,sender_id,message_type,body,product_id,product_snapshot,client_id,reply_to,forwarded)
         values($1,$2,$3,$4,$5,$6,$7,(select id from chat_messages where id=$8 and conversation_id=$1),$9) returning id`,
        [conversationId, me.id, type, messageBody, productId, productSnapshot ? JSON.stringify(productSnapshot) : null, clientId, replyTo, !!copyFrom],
      );
      const messageId = inserted.rows[0].id as string;
      if (file) {
        await client.query(
          `insert into chat_attachments(message_id,file_name,mime_type,storage_key,size_bytes,data,meta) values($1,$2,$3,'db',$4,$5,$6)`,
          [messageId, type, file.mime, file.data.length, file.data, JSON.stringify(file.meta)],
        );
      } else if (copyFrom) {
        await client.query(
          `insert into chat_attachments(message_id,file_name,mime_type,storage_key,size_bytes,data,meta)
           select $1,file_name,mime_type,storage_key,size_bytes,data,meta from chat_attachments where message_id=$2`,
          [messageId, copyFrom],
        );
      }
      await client.query(
        `insert into chat_message_receipts(message_id,user_id)
         select $1,user_id from chat_members where conversation_id=$2 and user_id<>$3
         on conflict do nothing`,
        [messageId, conversationId, me.id],
      );
      await client.query(`update chat_conversations set updated_at=now() where id=$1`, [conversationId]);
      await client.query(`update chat_members set typing_at=null where conversation_id=$1 and user_id=$2`, [conversationId, me.id]);
      return messageId;
    });
    await audit({ user: me, action: "chat.message.send", entity: "chat_message", entityId: id });
    const message = await one(`${MESSAGE_SELECT} where m.id=$2`, [me.id, id]);
    return ok({ message });
  } catch (err) {
    return handleError(err);
  }
}

/** react and star are open to any member; edit and delete belong to the sender, for a while. */
export async function PATCH(req: Request) {
  try {
    const me = await requireUser();
    const body = await readJson<{ id?: string; action?: string; body?: string; emoji?: string }>(req);
    if (!body.id || !UUID.test(body.id)) return fail(400, "invalid_message");
    const target = await one<{ sender_id: string; body: string; message_type: string; age_minutes: number }>(
      `select m.sender_id, m.body, m.message_type, extract(epoch from now()-m.created_at)/60 as age_minutes
         from chat_messages m join chat_members c on c.conversation_id=m.conversation_id and c.user_id=$2
        where m.id=$1 and m.deleted_at is null`,
      [body.id, me.id],
    );
    if (!target) return fail(404, "message_not_found");
    const mine = target.sender_id === me.id;

    if (body.action === "react") {
      if (body.emoji && !EMOJI.includes(body.emoji)) return fail(400, "invalid_emoji");
      if (body.emoji) {
        await q(`insert into chat_reactions(message_id,user_id,emoji) values($1,$2,$3)
                 on conflict (message_id,user_id) do update set emoji=excluded.emoji`, [body.id, me.id, body.emoji]);
      } else {
        await q(`delete from chat_reactions where message_id=$1 and user_id=$2`, [body.id, me.id]);
      }
    } else if (body.action === "star" || body.action === "unstar") {
      if (body.action === "star") await q(`insert into chat_stars(user_id,message_id) values($1,$2) on conflict do nothing`, [me.id, body.id]);
      else await q(`delete from chat_stars where user_id=$1 and message_id=$2`, [me.id, body.id]);
    } else if (body.action === "edit") {
      const next = str(body.body, 4000);
      if (!next) return fail(400, "empty_message");
      if (!mine || !["text", "announcement"].includes(target.message_type)) return fail(403, "not_allowed");
      if (Number(target.age_minutes) > EDIT_MINUTES) return fail(403, "too_old");
      await q(`update chat_messages set body=$2, edited_at=now() where id=$1`, [body.id, next]);
      await audit({ user: me, action: "chat.message.edit", entity: "chat_message", entityId: body.id, summary: target.body.slice(0, 500) });
    } else if (body.action === "delete") {
      if (!mine) return fail(403, "not_allowed");
      if (Number(target.age_minutes) > DELETE_HOURS * 60) return fail(403, "too_old");
      // The row stays, and the audit log keeps what was written: an instruction cannot vanish without trace.
      await audit({ user: me, action: "chat.message.delete", entity: "chat_message", entityId: body.id, summary: target.body.slice(0, 500) });
      await tx(async (client) => {
        await client.query(`update chat_messages set deleted_at=now(), body='', product_snapshot=null, product_id=null where id=$1`, [body.id]);
        await client.query(`delete from chat_attachments where message_id=$1`, [body.id]);
        await client.query(`delete from chat_reactions where message_id=$1`, [body.id]);
      });
    } else {
      return fail(400, "invalid_action");
    }
    await q(`update chat_messages set changed_at=clock_timestamp() where id=$1`, [body.id]);
    const message = await one(`${MESSAGE_SELECT} where m.id=$2`, [me.id, body.id]);
    return ok({ message });
  } catch (err) {
    return handleError(err);
  }
}
