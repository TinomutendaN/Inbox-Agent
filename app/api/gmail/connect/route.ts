import { randomBytes } from "crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { config, features } from "@/lib/config";
import { getViewer } from "@/lib/session";
import { authUrl } from "@/lib/gmail";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!getViewer().isOperator) return NextResponse.redirect(`${config.appUrl}/?notice=operator-only`);
  if (!features.gmail()) return NextResponse.redirect(`${config.appUrl}/?notice=gmail-not-configured`);
  const state = randomBytes(16).toString("hex");
  cookies().set("ia_gstate", state, { httpOnly: true, sameSite: "lax", maxAge: 600, path: "/" });
  return NextResponse.redirect(authUrl(state));
}
