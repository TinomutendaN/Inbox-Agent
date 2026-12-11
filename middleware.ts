import { NextResponse, type NextRequest } from "next/server";

const VISITOR_COOKIE = "ia_vid";

// Gives every browser an anonymous id so each visitor only sees the
// emails they simulated (plus the shared sample inbox).
export function middleware(req: NextRequest) {
  if (req.cookies.get(VISITOR_COOKIE)) return NextResponse.next();

  const id = crypto.randomUUID();
  const headers = new Headers(req.headers);
  const existing = headers.get("cookie");
  headers.set("cookie", `${existing ? `${existing}; ` : ""}${VISITOR_COOKIE}=${id}`);

  const res = NextResponse.next({ request: { headers } });
  res.cookies.set(VISITOR_COOKIE, id, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24 * 365,
    path: "/",
  });
  return res;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
