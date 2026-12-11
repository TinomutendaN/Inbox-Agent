import { cookies } from "next/headers";
import { ok, fail } from "@/lib/api";
import { OPERATOR_COOKIE, operatorToken, passcodeMatches } from "@/lib/session";
import { features } from "@/lib/config";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (!features.operatorLogin()) return fail("Operator access isn't set up. Add ADMIN_PASSCODE.", 503);
  const body = await req.json().catch(() => ({}));
  if (typeof body?.passcode !== "string" || !passcodeMatches(body.passcode)) {
    await new Promise((r) => setTimeout(r, 800));
    return fail("Wrong passcode.", 401);
  }
  cookies().set(OPERATOR_COOKIE, operatorToken(), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24 * 30,
    path: "/",
  });
  return ok({ ok: true });
}

export async function DELETE() {
  cookies().delete(OPERATOR_COOKIE);
  return ok({ ok: true });
}
