import { assertBranch, assertCan } from "@/lib/rbac";
import { fail, handleError, ok, readJson, requireEditor, requireUser, str } from "@/lib/api";
import { releaseInvoiceNo, takeInvoiceNo } from "@/lib/invoice-no";

export const dynamic = "force-dynamic";

/* The number the payment sheet shows, taken the moment the sheet opens.

   POST with no body takes the next number for the caller's branch today and returns it.
   POST with {"release":{"seq":3,"day":"2026-12-26"}} gives back a number whose sheet was closed
   without a sale, so a change of mind does not leave a hole in the day's sequence. */
export async function POST(req: Request) {
  try {
    const user = await requireEditor();
    assertCan(user, "pos.sell");
    const body = await readJson(req).catch(() => ({} as any));
    const branchId = str(body?.branch_id, 64) ?? user.branch_id ?? user.active_branch_id ?? null;
    if (!branchId) return fail(400, "no_branch");
    assertBranch(user, branchId);

    const release = body?.release;
    if (release && typeof release === "object") {
      const seq = Number(release.seq);
      const day = str(release.day, 20);
      if (!Number.isFinite(seq) || !day) return fail(400, "bad_release");
      const released = await releaseInvoiceNo(null, branchId, day, seq);
      return ok({ released });
    }

    const taken = await takeInvoiceNo(null, branchId);
    return ok({ receipt_no: taken.no, seq: taken.seq, day: taken.day });
  } catch (err) {
    return handleError(err);
  }
}
