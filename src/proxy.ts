import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifySession } from "@/server/auth/jwt";

/**
 * Coarse route gating only (signature + role). The authoritative check — user still
 * active, token not revoked — runs on the server for every page, action and API call.
 */
export async function proxy(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  const session = await verifySession(req.cookies.get(SESSION_COOKIE)?.value);

  const isAdminArea = pathname.startsWith("/admin") || pathname.startsWith("/mobile/admin");
  const isStaffArea = pathname.startsWith("/staff");

  if (pathname === "/login") {
    if (session) {
      const next = req.nextUrl.searchParams.get("next");
      const home = session.role === "ADMIN" ? (next?.startsWith("/mobile/admin") ? "/mobile/admin" : "/admin") : "/staff";
      // Only bounce away from /login when the token is still valid — server checks may still reject it.
      if (!req.nextUrl.searchParams.has("expired")) return NextResponse.redirect(new URL(home, req.url));
    }
    return NextResponse.next();
  }

  if (isAdminArea || isStaffArea) {
    if (!session) {
      const url = new URL("/login", req.url);
      url.searchParams.set("next", pathname + search);
      return NextResponse.redirect(url);
    }
    if (isAdminArea && session.role !== "ADMIN") return NextResponse.redirect(new URL("/staff", req.url));
    if (isStaffArea && session.role !== "STAFF") return NextResponse.redirect(new URL("/admin", req.url));
  }

  if (pathname === "/") {
    return NextResponse.redirect(new URL(session ? (session.role === "ADMIN" ? "/admin" : "/staff") : "/login", req.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/", "/login", "/admin/:path*", "/staff/:path*", "/mobile/:path*"],
};
