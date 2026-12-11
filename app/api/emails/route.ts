import { db } from "@/lib/db";
import { ok, handleError } from "@/lib/api";
import { getViewer, visibleEmailsWhere } from "@/lib/session";
import { ensureSamples, toListItem } from "@/lib/inbox";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await ensureSamples();
    const viewer = getViewer();
    const emails = await db.email.findMany({
      where: visibleEmailsWhere(viewer),
      orderBy: { receivedAt: "desc" },
      take: 200,
    });
    return ok({ emails: emails.map(toListItem) });
  } catch (err) {
    return handleError(err);
  }
}
