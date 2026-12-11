import { db } from "@/lib/db";
import { ok, handleError } from "@/lib/api";
import { getViewer, visibleEmailsWhere } from "@/lib/session";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const viewer = getViewer();
    const rows = await db.activity.findMany({
      where: viewer.isOperator ? {} : { email: { is: visibleEmailsWhere(viewer) } },
      orderBy: { createdAt: "desc" },
      take: 100,
      include: { email: { select: { id: true, subject: true, fromName: true } } },
    });
    return ok({
      activity: rows.map((r) => ({
        id: r.id,
        kind: r.kind,
        message: r.message,
        createdAt: r.createdAt,
        email: r.email ? { id: r.email.id, subject: r.email.subject, fromName: r.email.fromName } : null,
      })),
    });
  } catch (err) {
    return handleError(err);
  }
}
