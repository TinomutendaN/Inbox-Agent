import { z } from "zod";
import { ok, fail, handleError } from "@/lib/api";
import { getViewer } from "@/lib/session";
import { approve } from "@/lib/workflow";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const Body = z.object({
  subject: z.string().max(300).default(""),
  body: z.string().max(10000).default(""),
  contact: z.record(z.string()).default({}),
  sendReply: z.boolean(),
});

export async function POST(req: Request, { params }: { params: { id: string } }) {
  try {
    const parsed = Body.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return fail("Invalid approval request.");
    await approve(params.id, getViewer(), parsed.data);
    return ok({ ok: true });
  } catch (err) {
    return handleError(err);
  }
}
