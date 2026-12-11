import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { config } from "@/lib/config";
import { getViewer } from "@/lib/session";
import { connectWithCode } from "@/lib/gmail";
import { logActivity } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const expected = cookies().get("ia_gstate")?.value;
  cookies().delete("ia_gstate");

  if (!getViewer().isOperator) return NextResponse.redirect(`${config.appUrl}/?notice=operator-only`);
  if (!code || !state || state !== expected) return NextResponse.redirect(`${config.appUrl}/?notice=gmail-failed`);

  try {
    const email = await connectWithCode(code);
    await logActivity(null, "SYSTEM", `Gmail connected: ${email}`);
    return NextResponse.redirect(`${config.appUrl}/?notice=gmail-connected`);
  } catch (err) {
    console.error(err);
    return NextResponse.redirect(`${config.appUrl}/?notice=gmail-failed`);
  }
}
