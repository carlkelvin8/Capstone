import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getServerEnv, isSqliteMode } from "@/shared/config/env";
import { AppError } from "@/shared/errors/app-error";
import { createSqliteCompatClient } from "@/shared/sqlite/client";

export function createSupabaseAdminClient(): SupabaseClient {
  if (isSqliteMode()) {
    return createSqliteCompatClient() as unknown as SupabaseClient;
  }

  const env = getServerEnv();
  if (!env.SUPABASE_SERVICE_ROLE_KEY) {
    throw new AppError(
      "CONFIGURATION_ERROR",
      "SUPABASE_SERVICE_ROLE_KEY is required for administrative operations."
    );
  }

  return createClient(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.SUPABASE_SERVICE_ROLE_KEY,
    {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    }
  );
}
