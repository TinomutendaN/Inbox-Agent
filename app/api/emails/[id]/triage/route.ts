import { ok, handleError } from "@/lib/api";
import { getViewer } from "@/lib/session";
import { runTriage } from "@/lib/workflow";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(_req: Request, { params }: { params: { id: string } }) {
  try {
    await runTriage(params.id, getViewer());
    return ok({ ok: true });
  } catch (err) {
    return handleError(err);
  }
}
