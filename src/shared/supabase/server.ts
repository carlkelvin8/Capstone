import { createServerClient, type CookieOptions } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { getClientEnv, isSqliteMode } from "@/shared/config/env";
import { createSqliteCompatClient } from "@/shared/sqlite/client";

export async function createSupabaseServerClient(): Promise<SupabaseClient> {
  if (isSqliteMode()) {
    return createSqliteCompatClient() as unknown as SupabaseClient;
  }

  const env = getClientEnv();
  const cookieStore = await cookies();

  return createServerClient(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(
          cookiesToSet: Array<{
            name: string;
            value: string;
            options: CookieOptions;
          }>
        ) {
          try {
            cookiesToSet.forEach(({ name, value, options }) => {
              cookieStore.set(name, value, options);
            });
          } catch {
            // Safe to ignore in Server Components when middleware handles refresh
          }
        },
      },
    }
  ) as unknown as SupabaseClient;
}
