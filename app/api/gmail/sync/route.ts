import { db, logActivity } from "@/lib/db";
import { ok, fail, handleError } from "@/lib/api";
import { config } from "@/lib/config";
import { getViewer } from "@/lib/session";
import { fetchRecentInbox, getConnection } from "@/lib/gmail";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Imports recent Gmail messages. Triage then runs per email from the browser,
// so a slow batch never hits the function time limit.
export async function POST() {
  try {
    if (!getViewer().isOperator) return fail("Only the operator can sync Gmail.", 403);
    const conn = await getConnection();
    if (!conn) return fail("Connect Gmail first.", 400);

    const messages = await fetchRecentInbox(config.limits.gmailSyncCount);
    let imported = 0;
    for (const m of messages) {
      if (m.fromEmail === conn.email.toLowerCase()) continue;
      const exists = await db.email.findUnique({ where: { externalId: m.externalId } });
      if (exists) continue;
      const email = await db.email.create({ data: { source: "GMAIL", ...m } });
      await logActivity(email.id, "SYSTEM", `Imported from Gmail (${conn.email}).`);
      imported++;
    }
    return ok({ imported });
  } catch (err) {
    return handleError(err);
  }
}
