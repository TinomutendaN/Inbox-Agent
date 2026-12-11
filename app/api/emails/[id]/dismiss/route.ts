import { ok, handleError } from "@/lib/api";
import { getViewer } from "@/lib/session";
import { dismiss } from "@/lib/workflow";

export const dynamic = "force-dynamic";

export async function POST(_req: Request, { params }: { params: { id: string } }) {
  try {
    await dismiss(params.id, getViewer());
    return ok({ ok: true });
  } catch (err) {
    return handleError(err);
  }
}
