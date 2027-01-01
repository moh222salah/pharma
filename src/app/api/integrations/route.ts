import { q, one } from "@/lib/db";
import { assertCan } from "@/lib/rbac";
import { fail, handleError, ok, readJson, requireEditor, requireUser, str } from "@/lib/api";
import { audit, clientIp } from "@/lib/audit";
import { channelMode, drain, setChannelMode, type Channel, type Mode } from "@/lib/integrations";

export const dynamic = "force-dynamic";

const CHANNELS: Channel[] = ["einvoice", "tracking"];

async function state() {
  const channels = [];
  for (const channel of CHANNELS) {
    const mode = await channelMode(channel);
    const counts = await q<{ status: string; n: number }>(
      `select status, count(*)::int as n from integration_queue where channel = $1 group by status`,
      [channel],
    );
    const by = Object.fromEntries(counts.map((c) => [c.status, c.n]));
    const latest = await q<any>(
      `select q.id, q.ref_id, q.status, q.attempts, q.last_error, q.external_id, q.created_at, q.sent_at,
              s.serial_no, s.total::text
         from integration_queue q
         left join sales s on s.id::text = q.ref_id
        where q.channel = $1
        order by q.created_at desc limit 20`,
      [channel],
    );
    const lastRun = await one<any>(
      `select mode, started_at, finished_at, sent, failed, note from integration_runs
        where channel = $1 order by started_at desc limit 1`,
      [channel],
    );
    channels.push({ channel, mode, queued: by.queued ?? 0, sent: by.sent ?? 0, failed: by.failed ?? 0, latest, lastRun });
  }
  return { channels };
}

export async function GET() {
  try {
    const user = await requireUser();
    // What the shop sends to the outside world is a settings screen, not a catalogue: reading it
    // is the integrations permission, and a cashier's till has no business knowing the queue.
    assertCan(user, "integrations.view");
    return ok(await state());
  } catch (err) {
    return handleError(err);
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireEditor();
    const body = await readJson(req);
    const channel = str(body.channel, 20) as Channel;
    if (!CHANNELS.includes(channel)) return fail(400, "unknown_channel");
    const action = str(body.action, 20);

    if (action === "mode") {
      assertCan(user, "settings.manage");
      const mode = str(body.mode, 20) as Mode;
      if (!["off", "sandbox", "live"].includes(mode)) return fail(400, "unknown_mode");
      await setChannelMode(channel, mode);
      await audit({
        user, action: "integration.mode", entity: "integration", entityId: channel,
        summary: mode, ip: clientIp(req),
      });
      return ok({ channel, mode, ...(await state()) });
    }

    if (action === "drain") {
      assertCan(user, "settings.manage");
      const result = await drain(channel);
      await audit({
        user, action: "integration.drain", entity: "integration", entityId: channel,
        summary: `${result.mode}: ${result.sent} sent, ${result.failed} failed, ${result.remaining} queued`,
        ip: clientIp(req),
      });
      return ok({ result, ...(await state()) });
    }

    return fail(400, "unknown_action");
  } catch (err) {
    return handleError(err);
  }
}
