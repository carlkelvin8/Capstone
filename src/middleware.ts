import { NextResponse, type NextRequest } from "next/server";
import { isSupabaseConfigured } from "@/shared/config/env";
import { updateSession } from "@/shared/supabase/middleware";
import {
  getRoleHomeRoute,
  isRouteAllowedForRole,
} from "@/modules/system-security/auth";
import type { UserRole } from "@/shared/supabase/types";

const PROTECTED_PREFIXES = ["/admin", "/teacher", "/student", "/account"];
const AUTH_ROUTES = ["/login", "/register", "/forgot-password"];

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (!isSupabaseConfigured()) {
    return NextResponse.next();
  }

  const { response, user, role, isActive } = await updateSession(request);

  const isProtected = PROTECTED_PREFIXES.some((prefix) =>
    pathname.startsWith(prefix)
  );
  const isAuthPage = AUTH_ROUTES.some((route) => pathname.startsWith(route));

  if (isProtected && (!user || !isActive)) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("reason", user && !isActive ? "disabled" : "session_expired");
    loginUrl.searchParams.set("redirect", pathname);
    return NextResponse.redirect(loginUrl);
  }

  if (user && isActive && role) {
    const typedRole = role as UserRole;
    if (isAuthPage) {
      return NextResponse.redirect(
        new URL(getRoleHomeRoute(typedRole), request.url)
      );
    }
    if (isProtected && !isRouteAllowedForRole(pathname, typedRole)) {
      return NextResponse.redirect(
        new URL(getRoleHomeRoute(typedRole), request.url)
      );
    }
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|maps/|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
