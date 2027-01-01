import { requireUser, fail, handleError } from "@/lib/api";
import { one } from "@/lib/db";
import { UUID } from "@/lib/tawasul/server";

export const dynamic = "force-dynamic";

/** A picture or a voice note, only for a member of the conversation it was sent to. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const me = await requireUser();
    const { id } = await params;
    if (!UUID.test(id)) return fail(404, "not_found");
    const row = await one<{ mime_type: string; data: Buffer }>(
      `select a.mime_type, a.data from chat_attachments a
         join chat_messages m on m.id = a.message_id and m.deleted_at is null
         join chat_members c on c.conversation_id = m.conversation_id and c.user_id = $2
        where a.id = $1`,
      [id, me.id],
    );
    if (!row?.data) return fail(404, "not_found");
    const bytes = new Uint8Array(row.data);
    const headers: Record<string, string> = {
      "Content-Type": row.mime_type, "Cache-Control": "private, max-age=3600", "Accept-Ranges": "bytes",
    };
    // iPhone only plays audio from a server that answers byte ranges.
    const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get("range") ?? "");
    if (range && (range[1] || range[2])) {
      const start = range[1] ? Number(range[1]) : Math.max(0, bytes.length - Number(range[2]));
      const end = range[1] && range[2] ? Math.min(Number(range[2]), bytes.length - 1) : bytes.length - 1;
      if (start > end) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${bytes.length}` } });
      return new Response(bytes.slice(start, end + 1), {
        status: 206, headers: { ...headers, "Content-Range": `bytes ${start}-${end}/${bytes.length}` },
      });
    }
    return new Response(bytes, { headers });
  } catch (err) {
    return handleError(err);
  }
}
