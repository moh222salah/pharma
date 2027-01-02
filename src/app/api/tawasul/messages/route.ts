import { fail, handleError, ok, readJson, requireEditor, requireUser, str } from "@/lib/api";
import { q, one, tx } from "@/lib/db";
import { audit } from "@/lib/audit";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** What a link in a message looks like when the chat shows it: the page's own title, its own
 *  description and its own picture, fetched once when the message is sent. A page that does not
 *  answer in time is simply a link, not a broken message. */
async function preview(url: string) {
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 2500);
    const res = await fetch(url, {
      signal: ctrl.signal,
      redirect: "follow",
      headers: { "user-agent": "Mozilla/5.0 (compatible; PharmaChat/1.0)", accept: "text/html" },
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const type = res.headers.get("content-type") ?? "";
    if (!type.includes("html")) return null;
    const html = (await res.text()).slice(0, 200_000);
    const pick = (name: string) => {
      const patterns = [
        new RegExp(`<meta[^>]+property=["']${name}["'][^>]+content=["']([^"']+)["']`, "i"),
        new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+property=["']${name}["']`, "i"),
        new RegExp(`<meta[^>]+name=["']${name}["'][^>]+content=["']([^"']+)["']`, "i"),
      ];
      for (const re of patterns) {
        const m = html.match(re);
        if (m?.[1]) return m[1].trim().slice(0, 300);
      }
      return null;
    };
    const title = pick("og:title") ?? html.match(/<title[^>]*>([^<]{1,200})<\/title>/i)?.[1]?.trim() ?? null;
    const description = pick("og:description") ?? pick("description");
    const image = pick("og:image");
    const site = pick("og:site_name") ?? new URL(url).hostname.replace(/^www\./, "");
    if (!title && !description) return null;
    return { url, title, description, image: image && /^https?:\/\//i.test(image) ? image : null, site };
  } catch {
    return null;
  }
}

export async function GET(req: Request) {
  try {
    const me = await requireUser();
    const url = new URL(req.url);
    const conversationId = url.searchParams.get("conversation") ?? "";
    const after = url.searchParams.get("after");
    if (!UUID.test(conversationId)) return fail(400, "invalid_conversation");
    const member = await one(`select 1 from chat_members where conversation_id=$1 and user_id=$2`, [conversationId, me.id]);
    if (!member) return fail(404, "conversation_not_found");

    const messages = await q(
      `select m.id, m.sender_id, m.message_type, m.body, m.product_id, m.product_snapshot, m.created_at,
              m.reply_to_id, m.link_preview,
              u.name as sender_name,
              coalesce((select json_agg(json_build_object('user_id',r.user_id,'read_at',r.read_at))
                from chat_message_receipts r where r.message_id=m.id),'[]'::json) as receipts,
              coalesce((select json_agg(json_build_object('emoji',x.emoji,'user_id',x.user_id,'name',xu.name) order by x.created_at)
                from chat_reactions x join users xu on xu.id=x.user_id where x.message_id=m.id),'[]'::json) as reactions,
              coalesce((select json_agg(json_build_object('id',a.id,'mime',a.mime_type,'name',a.file_name,
                        'size',a.size_bytes,'duration_ms',a.duration_ms,'peaks',a.peaks,'width',a.width,'height',a.height)
                        order by a.created_at)
                from chat_attachments a where a.message_id=m.id),'[]'::json) as attachments,
              case when m.reply_to_id is null then null else (
                select json_build_object('id', rm.id, 'body', rm.body, 'message_type', rm.message_type,
                                          'sender_name', ru.name, 'deleted', rm.deleted_at is not null)
                  from chat_messages rm join users ru on ru.id=rm.sender_id where rm.id = m.reply_to_id
              ) end as reply_to
         from chat_messages m join users u on u.id=m.sender_id
        where m.conversation_id=$1 and m.deleted_at is null
          and ($2::timestamptz is null or m.created_at>$2::timestamptz)
        order by m.created_at desc limit 100`,
      [conversationId, after],
    );

    const typing = await q<{ user_id: string; name: string }>(
      `select p.user_id, u.name from chat_presence p join users u on u.id = p.user_id
        where p.conversation_id = $1 and p.user_id <> $2
          and p.typing_at is not null and p.typing_at > now() - interval '6 seconds'`,
      [conversationId, me.id],
    );

    await tx(async (client) => {
      await client.query(`update chat_members set last_read_at=now() where conversation_id=$1 and user_id=$2`, [conversationId, me.id]);
      await client.query(
        `update chat_message_receipts r set read_at=coalesce(r.read_at,now())
          from chat_messages m where r.message_id=m.id and m.conversation_id=$1
            and r.user_id=$2 and m.sender_id<>$2`,
        [conversationId, me.id],
      );
      await client.query(
        `insert into chat_presence(conversation_id, user_id, seen_at) values ($1,$2,now())
         on conflict (conversation_id, user_id) do update set seen_at = now()`,
        [conversationId, me.id],
      );
    });
    return ok({ messages: messages.reverse(), typing });
  } catch (err) {
    return handleError(err);
  }
}

/** The bundled stickers, by id: five packs drawn for this product (see ASSETS.md). */
const STICKER = /^p[1-5]-(?:[1-9]|1[0-2])$/;

export async function POST(req: Request) {
  try {
    const me = await requireEditor();
    const body = await readJson<{
      conversation_id?: string; body?: string; message_type?: string; product_id?: string;
      client_id?: string; reply_to_id?: string; attachment_id?: string; attachment_ids?: string[];
    }>(req);
    const conversationId = str(body.conversation_id, 36) ?? "";
    const messageBody = str(body.body, 4000) ?? "";
    const requested = String(body.message_type ?? "text");
    const type = ["product", "announcement", "voice", "photo", "file", "sticker"].includes(requested) ? requested : "text";
    if (!UUID.test(conversationId)) return fail(400, "invalid_conversation");
    if (!messageBody && type !== "product" && type !== "voice" && type !== "photo") return fail(400, "empty_message");
    // A sticker carries the id of the sticker as its body, and that id is checked against the
    // bundled set so the thread can never be asked to draw something we do not ship.
    if (type === "sticker" && !STICKER.test(messageBody)) return fail(400, "invalid_sticker");
    const member = await one(`select 1 from chat_members where conversation_id=$1 and user_id=$2`, [conversationId, me.id]);
    if (!member) return fail(404, "conversation_not_found");

    let productSnapshot: unknown = null;
    let productId: string | null = null;
    if (type === "product") {
      if (!body.product_id || !/^[0-9a-f-]{36}$/i.test(body.product_id)) return fail(400, "invalid_product");
      const product = await one(
        `select p.id,p.sku,p.name_ar,p.name_en,p.barcode,p.category,p.form,p.unit,
                pp.price::text as price,
                coalesce(sum(b.qty_on_hand) filter(where b.expiry_date >= current_date),0)::int as stock
           from products p
           left join product_prices pp on pp.product_id=p.id
             and pp.branch_id=coalesce($1::uuid, (select id from branches where active and not is_test order by sort_index, code limit 1))
           left join batches b on b.product_id=p.id and b.branch_id=pp.branch_id
          where p.id=$2 and p.active
          group by p.id,pp.price`,
        [me.active_branch_id ?? me.branch_id, body.product_id],
      );
      if (!product) return fail(404, "product_not_found");
      productId = product.id;
      productSnapshot = product;
    }

    const replyToId = UUID.test(String(body.reply_to_id ?? "")) ? String(body.reply_to_id) : null;
    if (replyToId) {
      const parent = await one(`select 1 from chat_messages where id=$1 and conversation_id=$2 and deleted_at is null`, [replyToId, conversationId]);
      if (!parent) return fail(400, "invalid_reply");
    }
    const attachmentId = UUID.test(String(body.attachment_id ?? "")) ? String(body.attachment_id) : null;
    // Several pictures are one message, not several: the composer uploads them together and names
    // them all here, so a set arrives as a set and the thread can lay it out as one block.
    const attachmentIds = Array.isArray(body.attachment_ids)
      ? body.attachment_ids.filter((v) => UUID.test(String(v))).map(String).slice(0, 10)
      : (attachmentId ? [attachmentId] : []);

    // A link in a plain message becomes a card, once, at the moment it is sent.
    let link: Awaited<ReturnType<typeof preview>> = null;
    if (type === "text" && messageBody) {
      const found = messageBody.match(/https?:\/\/[^\s<>"']+/i);
      if (found) link = await preview(found[0].replace(/[.,;:)]+$/, ""));
    }

    const clientId = /^[0-9a-f-]{36}$/i.test(body.client_id ?? "") ? body.client_id! : null;
    const message = await tx(async (client) => {
      if (clientId) {
        await client.query(`select pg_advisory_xact_lock(hashtext($1))`, [clientId]);
        const prior = await client.query(`select id, created_at from chat_messages where client_id = $1 and sender_id = $2`, [clientId, me.id]);
        if (prior.rows[0]) return prior.rows[0];
      }
      const inserted = await client.query(
        `insert into chat_messages(conversation_id,sender_id,message_type,body,product_id,product_snapshot,client_id,reply_to_id,link_preview)
         values($1,$2,$3,$4,$5,$6,$7,$8,$9) returning id,created_at`,
        [conversationId, me.id, type, messageBody, productId,
          productSnapshot ? JSON.stringify(productSnapshot) : null, clientId, replyToId,
          link ? JSON.stringify(link) : null],
      );
      if (attachmentIds.length) {
        await client.query(`update chat_attachments set message_id=$1 where id = any($2::uuid[]) and message_id is null`, [inserted.rows[0].id, attachmentIds]);
      }
      await client.query(
        `insert into chat_message_receipts(message_id,user_id)
         select $1,user_id from chat_members where conversation_id=$2 and user_id<>$3
         on conflict do nothing`,
        [inserted.rows[0].id, conversationId, me.id],
      );
      await client.query(`update chat_conversations set updated_at=now() where id=$1`, [conversationId]);
      await client.query(`update chat_presence set typing_at=null where conversation_id=$1 and user_id=$2`, [conversationId, me.id]);
      return inserted.rows[0];
    });
    await audit({ user: me, action: "chat.message.send", entity: "chat_message", entityId: message.id });
    const attachments = attachmentIds.length
      ? await q(`select id, mime_type as mime, file_name as name, size_bytes as size,
                   duration_ms, peaks, width, height
                   from chat_attachments where message_id=$1 order by created_at`, [message.id])
      : [];
    return ok({
      message: {
        ...message, sender_id: me.id, sender_name: me.name, message_type: type, body: messageBody,
        product_snapshot: productSnapshot, reply_to_id: replyToId, link_preview: link,
        reactions: [], attachments,
      },
    });
  } catch (err) {
    return handleError(err);
  }
}

/** Taking a message back: it leaves every screen and every count, and the row stays as a record. */
export async function DELETE(req: Request) {
  try {
    const me = await requireEditor();
    const body = await readJson<{ id?: string }>(req);
    const id = String(body.id ?? "");
    if (!UUID.test(id)) return fail(400, "invalid_message");
    const row = await one<{ conversation_id: string }>(
      `select conversation_id from chat_messages where id=$1 and sender_id=$2 and deleted_at is null`,
      [id, me.id],
    );
    if (!row) return fail(404, "message_not_found");
    await q(`update chat_messages set deleted_at=now(), body='' where id=$1`, [id]);
    await q(`update chat_conversations set updated_at=now() where id=$1`, [row.conversation_id]);
    await audit({ user: me, action: "chat.message.delete", entity: "chat_message", entityId: id });
    return ok();
  } catch (err) {
    return handleError(err);
  }
}
