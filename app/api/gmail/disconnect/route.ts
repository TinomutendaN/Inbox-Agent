import { db, logActivity } from "@/lib/db";
import { ok, fail, handleError } from "@/lib/api";
import { getViewer } from "@/lib/session";

export const dynamic = "force-dynamic";

export async function POST() {
  try {
    if (!getViewer().isOperator) return fail("Only the operator can disconnect Gmail.", 403);
    await db.googleConnection.deleteMany({});
    await db.email.deleteMany({ where: { source: "GMAIL" } });
    await logActivity(null, "SYSTEM", "Gmail disconnected and imported Gmail messages removed from the app.");
    return ok({ ok: true });
  } catch (err) {
    return handleError(err);
  }
}
