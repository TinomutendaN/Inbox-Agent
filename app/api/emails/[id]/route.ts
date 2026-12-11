import { db } from "@/lib/db";
import { ok, fail, handleError } from "@/lib/api";
import { canSee, getViewer } from "@/lib/session";
import { planDelivery } from "@/lib/workflow";
import { contactUrl } from "@/lib/hubspot";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: { id: string } }) {
  try {
    const viewer = getViewer();
    const email = await db.email.findUnique({
      where: { id: params.id },
      include: { activities: { orderBy: { createdAt: "asc" } } },
    });
    if (!email || !canSee(viewer, email)) return fail("Email not found.", 404);

    const plan = email.status === "AWAITING_APPROVAL" || email.status === "FAILED" ? await planDelivery(email, viewer) : null;
    const { activities, visitorId: _v, ...rest } = email;

    return ok({
      email: rest,
      activities: activities.map((a: { id: string; kind: string; message: string; createdAt: Date }) => ({ id: a.id, kind: a.kind, message: a.message, createdAt: a.createdAt })),
      plan,
      hubspotUrl: await contactUrl(email.hubspotContactId),
    });
  } catch (err) {
    return handleError(err);
  }
}
