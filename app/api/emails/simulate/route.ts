import { z } from "zod";
import { db, logActivity } from "@/lib/db";
import { ok, fail, handleError } from "@/lib/api";
import { getViewer } from "@/lib/session";
import { toListItem } from "@/lib/inbox";

export const dynamic = "force-dynamic";

const Body = z.object({
  fromName: z.string().trim().min(1).max(100),
  fromEmail: z.string().trim().toLowerCase().email().max(200),
  subject: z.string().trim().min(1).max(200),
  body: z.string().trim().min(1).max(4000),
});

const MAX_OPEN_PER_VISITOR = 15;

export async function POST(req: Request) {
  try {
    const parsed = Body.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return fail("Please fill in a name, a valid email address, a subject and a message.");
    const viewer = getViewer();

    const open = await db.email.count({ where: { source: "SIMULATED", visitorId: viewer.visitorId, status: { in: ["NEW", "AWAITING_APPROVAL"] } } });
    if (!viewer.isOperator && open >= MAX_OPEN_PER_VISITOR) {
      return fail("You have a lot of open test emails. Approve or dismiss some first.", 429);
    }

    const email = await db.email.create({
      data: { source: "SIMULATED", visitorId: viewer.visitorId, ...parsed.data },
    });
    await logActivity(email.id, "SYSTEM", "Test email received.");
    return ok({ email: toListItem(email) });
  } catch (err) {
    return handleError(err);
  }
}
