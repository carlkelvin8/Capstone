import { NextResponse, type NextRequest } from "next/server";
import { isSupabaseConfigured } from "@/shared/config/env";
import { createSupabaseServerClient } from "@/shared/supabase/server";

const ALLOWED_CALLBACK_PATHS = new Set(["/", "/reset-password", "/account"]);

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const nextParam = searchParams.get("next") ?? "/";
  const safeNext = ALLOWED_CALLBACK_PATHS.has(nextParam) ? nextParam : "/";

  if (code && isSupabaseConfigured()) {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) {
      return NextResponse.redirect(`${origin}/login?reason=session_expired`);
    }
  }

  return NextResponse.redirect(`${origin}${safeNext}`);
}
