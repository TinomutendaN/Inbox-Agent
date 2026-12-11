import { db } from "@/lib/db";
import { ok, handleError } from "@/lib/api";
import { config, features } from "@/lib/config";
import { getViewer, visibleEmailsWhere } from "@/lib/session";
import { getConnection } from "@/lib/gmail";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const viewer = getViewer();
    const where = visibleEmailsWhere(viewer);
    const grouped = await db.email.groupBy({ by: ["status"], where, _count: true });
    const counts = Object.fromEntries(grouped.map((g) => [g.status, g._count]));
    const gmail = viewer.isOperator ? await getConnection() : null;

    return ok({
      appName: config.appName,
      businessName: config.business.name,
      isOperator: viewer.isOperator,
      operatorLogin: features.operatorLogin(),
      services: {
        ai: features.ai(),
        hubspot: features.hubspot(),
        email: features.resend(),
        gmailConfigured: features.gmail(),
        gmailConnected: gmail ? gmail.email : null,
      },
      counts,
    });
  } catch (err) {
    return handleError(err);
  }
}
