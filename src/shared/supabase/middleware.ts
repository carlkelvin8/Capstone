import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isSqliteMode, isSupabaseConfigured } from "@/shared/config/env";
import {
  LOCAL_SESSION_COOKIE,
  verifyLocalSessionToken,
} from "@/shared/sqlite/session";

export async function updateSession(request: NextRequest) {
  const response = NextResponse.next({ request });

  if (isSqliteMode()) {
    const rawCookie = request.cookies.get(LOCAL_SESSION_COOKIE)?.value;
    const payload = await verifyLocalSessionToken(rawCookie);
    return {
      response,
      user: payload ? { id: payload.userId, email: payload.email } : null,
      role: payload?.role ?? null,
      isActive: Boolean(payload?.isActive),
    };
  }

  if (!isSupabaseConfigured()) {
    return { response, user: null, role: null, isActive: false };
  }

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(
          cookiesToSet: Array<{
            name: string;
            value: string;
            options: CookieOptions;
          }>
        ) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  let role: string | null = null;
  let isActive = false;
  if (user) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("role, is_active")
      .eq("id", user.id)
      .maybeSingle();
    role = profile?.role ?? null;
    isActive = Boolean(profile?.is_active);
  }

  return { response, user, role, isActive };
}
