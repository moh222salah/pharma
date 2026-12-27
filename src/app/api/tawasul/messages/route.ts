import { requireUser, ok, fail, readJson, handleError, str } from "@/lib/api";
import { q, one, tx } from "@/lib/db";
import { audit } from "@/lib/audit";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const me = await requireUser();
    const url = new URL(req.url);
    const conversationId = url.searchParams.get("conversation") ?? "";
    const after = url.searchParams.get("after");
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(conversationId)) return fail(400, "invalid_conversation");
    const member = await one(
      `select 1 from chat_members where conversation_id=$1 and user_id=$2`,
      [conversationId, me.id],
    );
    if (!member) return fail(404, "conversation_not_found");
    const messages = await q(
      `select m.id,m.sender_id,m.message_type,m.body,m.product_id,m.product_snapshot,m.created_at,
              u.name as sender_name,
              coalesce((select json_agg(json_build_object('user_id',r.user_id,'read_at',r.read_at))
                from chat_message_receipts r where r.message_id=m.id),'[]'::json) as receipts
         from chat_messages m join users u on u.id=m.sender_id
        where m.conversation_id=$1 and m.deleted_at is null
          and ($2::timestamptz is null or m.created_at>$2::timestamptz)
        order by m.created_at desc limit 100`,
      [conversationId, after],
    );
    await tx(async (client) => {
      await client.query(
        `update chat_members cm set last_read_at=(
           select max(m.created_at) from chat_messages m
            where m.conversation_id=$1 and m.sender_id<>$2 and m.deleted_at is null
         ) where cm.conversation_id=$1 and cm.user_id=$2
           and exists (select 1 from chat_messages m where m.conversation_id=$1
             and m.sender_id<>$2 and m.deleted_at is null and m.created_at>cm.last_read_at)`,
        [conversationId, me.id],
      );
      await client.query(
        `update chat_message_receipts r set read_at=coalesce(r.read_at,now())
          from chat_messages m where r.message_id=m.id and m.conversation_id=$1
            and r.user_id=$2 and r.read_at is null and m.sender_id<>$2`,
        [conversationId, me.id],
      );
    });
    return ok({ messages: messages.reverse() });
  } catch (err) {
    return handleError(err);
  }
}

export async function POST(req: Request) {
  try {
    const me = await requireUser();
    const body = await readJson<{ conversation_id?: string; body?: string; message_type?: string; product_id?: string; branch_id?: string }>(req);
    const conversationId = str(body.conversation_id, 36);
    const messageBody = str(body.body, 4000) ?? "";
    const type = body.message_type === "product" ? "product" : body.message_type === "announcement" ? "announcement" : "text";
    if (!conversationId || !/^[0-9a-f-]{36}$/i.test(conversationId)) return fail(400, "invalid_conversation");
    if (!messageBody && type !== "product") return fail(400, "empty_message");
    const member = await one(
      `select 1 from chat_members where conversation_id=$1 and user_id=$2`,
      [conversationId, me.id],
    );
    if (!member) return fail(404, "conversation_not_found");

    let productSnapshot: unknown = null;
    let productId: string | null = null;
    if (type === "product") {
      if (!body.product_id || !/^[0-9a-f-]{36}$/i.test(body.product_id)) return fail(400, "invalid_product");
      if (body.branch_id && !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.branch_id)) return fail(400, "invalid_branch");
      const branchId = me.role === "owner"
        ? body.branch_id ?? me.active_branch_id ?? null
        : me.branch_id;
      if (!branchId) return fail(400, "choose_a_branch_before_sharing_product");
      const allowedBranch = await one(
        `select id from branches where id=$1 and active and not is_test`, [branchId],
      );
      if (!allowedBranch) return fail(400, "invalid_branch");
      const product = await one(
        `select p.id,p.sku,p.name_ar,p.name_en,p.barcode,p.category,p.form,p.unit,$1::uuid as branch_id,
                coalesce(pp.price,0)::text as price,
                coalesce(br.name_ar,'—') as branch_name_ar, coalesce(br.name_en,'—') as branch_name_en,
                coalesce(sum(b.qty_on_hand) filter(where b.expiry_date is null or b.expiry_date >= current_date),0)::int as stock
           from products p
           left join product_prices pp on pp.product_id=p.id and pp.branch_id=$1
           left join batches b on b.product_id=p.id and b.branch_id=$1
           left join branches br on br.id=$1
          where p.id=$2 and p.active
          group by p.id,pp.price,br.name_ar,br.name_en`,
        [branchId, body.product_id],
      );
      if (!product) return fail(404, "product_not_found");
      productId = product.id;
      productSnapshot = product;
    }

    const message = await tx(async (client) => {
      const inserted = await client.query(
        `insert into chat_messages(conversation_id,sender_id,message_type,body,product_id,product_snapshot)
         values($1,$2,$3,$4,$5,$6) returning id,created_at`,
        [conversationId, me.id, type, messageBody, productId, productSnapshot ? JSON.stringify(productSnapshot) : null],
      );
      await client.query(
        `insert into chat_message_receipts(message_id,user_id)
         select $1,user_id from chat_members where conversation_id=$2 and user_id<>$3
         on conflict do nothing`,
        [inserted.rows[0].id, conversationId, me.id],
      );
      await client.query(`update chat_conversations set updated_at=now() where id=$1`, [conversationId]);
      return inserted.rows[0];
    });
    await audit({ user: me, action: "chat.message.send", entity: "chat_message", entityId: message.id });
    return ok({ message: { ...message, sender_id: me.id, sender_name: me.name, message_type: type, body: messageBody, product_snapshot: productSnapshot } });
  } catch (err) {
    return handleError(err);
  }
}
