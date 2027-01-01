import { fail, handleError, ok, readJson, requireEditor, requireUser } from "@/lib/api";
import { q, one, tx } from "@/lib/db";
import { audit } from "@/lib/audit";

export const dynamic = "force-dynamic";

const MAX_BYTES = 4 * 1024 * 1024;

/** A photograph or a voice note is bytes, not a URL: the shop has no bucket, so the row keeps them.
 *  Only a member of the conversation may read one back, which is the same rule as the message. */
export async function POST(req: Request) {
  try {
    const me = await requireEditor();
    const body = await readJson<{
      conversation_id?: string; kind?: string; data?: string; mime?: string; name?: string;
      duration_ms?: number; peaks?: number[]; width?: number; height?: number;
    }>(req);
    const conversationId = String(body.conversation_id ?? "");
    if (!/^[0-9a-f-]{36}$/i.test(conversationId)) return fail(400, "invalid_conversation");
    const member = await one(`select 1 from chat_members where conversation_id=$1 and user_id=$2`, [conversationId, me.id]);
    if (!member) return fail(404, "conversation_not_found");

    const kind = body.kind === "voice" ? "voice" : "photo";
    const mime = String(body.mime ?? (kind === "voice" ? "audio/webm" : "image/jpeg")).slice(0, 80);
    const raw = String(body.data ?? "");
    const base64 = raw.includes(",") ? raw.slice(raw.indexOf(",") + 1) : raw;
    if (!/^[A-Za-z0-9+/=\s]+$/.test(base64)) return fail(400, "invalid_data");
    const bytes = Buffer.from(base64, "base64");
    if (!bytes.length) return fail(400, "empty_file");
    if (bytes.length > MAX_BYTES) return fail(413, "file_too_large");

    const id = await tx(async (c) => {
      const row = await c.query(
        `insert into chat_attachments(message_id, file_name, mime_type, storage_key, size_bytes,
                                     bytes, duration_ms, peaks, width, height)
         values (null, $1, $2, 'inline', $3, $4, $5, $6, $7, $8) returning id`,
        [
          String(body.name ?? (kind === "voice" ? "voice.webm" : "photo.jpg")).slice(0, 120),
          mime, bytes.length, bytes,
          kind === "voice" ? Math.max(0, Math.round(Number(body.duration_ms ?? 0))) : null,
          kind === "voice" && Array.isArray(body.peaks)
            ? JSON.stringify(body.peaks.slice(0, 64).map((n) => Math.max(0, Math.min(1, Number(n) || 0))))
            : null,
          kind === "photo" ? Math.round(Number(body.width ?? 0)) || null : null,
          kind === "photo" ? Math.round(Number(body.height ?? 0)) || null : null,
        ],
      );
      return row.rows[0].id as string;
    });
    await audit({ user: me, action: `chat.${kind}.upload`, entity: "chat_attachment", entityId: id });
    return ok({ id });
  } catch (err) {
    return handleError(err);
  }
}

/** The bytes back, to whoever is in the conversation the message belongs to. */
export async function GET(req: Request) {
  try {
    const me = await requireUser();
    const id = new URL(req.url).searchParams.get("id") ?? "";
    if (!/^[0-9a-f-]{36}$/i.test(id)) return fail(400, "invalid_id");
    const row = await one<{ mime_type: string; bytes: Buffer | null; file_name: string; conversation_id: string | null }>(
      `select a.mime_type, a.bytes, a.file_name, m.conversation_id
         from chat_attachments a
         left join chat_messages m on m.id = a.message_id
        where a.id = $1`,
      [id],
    );
    if (!row?.bytes) return fail(404, "not_found");
    if (row.conversation_id) {
      const member = await one(`select 1 from chat_members where conversation_id=$1 and user_id=$2`, [row.conversation_id, me.id]);
      if (!member) return fail(404, "not_found");
    }
    const body = new Uint8Array(row.bytes);
    return new Response(body, {
      headers: {
        "content-type": row.mime_type,
        "content-length": String(body.byteLength),
        "cache-control": "private, max-age=31536000, immutable",
      },
    });
  } catch (err) {
    return handleError(err);
  }
}

/** Attaching an upload to the message that carries it, once the message exists. */
export async function PATCH(req: Request) {
  try {
    const me = await requireEditor();
    const body = await readJson<{ id?: string; message_id?: string }>(req);
    const id = String(body.id ?? "");
    const messageId = String(body.message_id ?? "");
    if (!/^[0-9a-f-]{36}$/i.test(id) || !/^[0-9a-f-]{36}$/i.test(messageId)) return fail(400, "invalid_id");
    const own = await one<{ conversation_id: string }>(`select conversation_id from chat_messages where id=$1 and sender_id=$2`, [messageId, me.id]);
    if (!own) return fail(404, "message_not_found");
    await q(`update chat_attachments set message_id=$1 where id=$2`, [messageId, id]);
    return ok();
  } catch (err) {
    return handleError(err);
  }
}
