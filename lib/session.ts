import { createHmac, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";
import { config } from "./config";

export const VISITOR_COOKIE = "ia_vid";
export const OPERATOR_COOKIE = "ia_op";

export function operatorToken() {
  return createHmac("sha256", config.security.sessionSecret)
    .update(`operator:${config.security.adminPasscode}`)
    .digest("hex");
}

export function passcodeMatches(input: string) {
  const expected = config.security.adminPasscode;
  if (!expected) return false;
  const a = Buffer.from(input);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export type Viewer = { visitorId: string; isOperator: boolean };

export function getViewer(): Viewer {
  const jar = cookies();
  const visitorId = jar.get(VISITOR_COOKIE)?.value || "anonymous";
  const op = jar.get(OPERATOR_COOKIE)?.value;
  const isOperator = Boolean(config.security.adminPasscode && op && op === operatorToken());
  return { visitorId, isOperator };
}

/** Prisma filter for the emails a viewer is allowed to see. */
export function visibleEmailsWhere(viewer: Viewer) {
  if (viewer.isOperator) return {};
  return {
    OR: [{ source: "SAMPLE" }, { source: "SIMULATED", visitorId: viewer.visitorId }],
  };
}

export function canSee(viewer: Viewer, email: { source: string; visitorId: string | null }) {
  if (viewer.isOperator) return true;
  if (email.source === "SAMPLE") return true;
  return email.source === "SIMULATED" && email.visitorId === viewer.visitorId;
}
