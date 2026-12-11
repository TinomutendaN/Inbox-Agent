import { ok, handleError } from "@/lib/api";
import { seedSamples } from "@/lib/inbox";

export const dynamic = "force-dynamic";

// Restores the shared sample inbox. Never touches HubSpot, Gmail or anyone's test emails.
export async function POST() {
  try {
    await seedSamples();
    return ok({ ok: true });
  } catch (err) {
    return handleError(err);
  }
}
