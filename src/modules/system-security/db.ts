import { createSupabaseServerClient } from "@/shared/supabase/server";
import { createSupabaseAdminClient } from "@/shared/supabase/admin";
import { AppError } from "@/shared/errors/app-error";
import type { AuditActionInput } from "./schemas";

export interface SecurityAuditLogRecord {
  id: string;
  actor_id: string | null;
  action: string;
  resource_type: string;
  resource_id: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

export async function insertAuditLog(input: AuditActionInput): Promise<void> {
  const admin = createSupabaseAdminClient();
  const { error } = await admin.from("security_audit_logs").insert({
    actor_id: input.actorId,
    action: input.action,
    resource_type: input.resourceType,
    resource_id: input.resourceId ?? null,
    metadata: input.metadata,
  });

  if (error) {
    throw new AppError("DATABASE_ERROR", "Failed to record security audit log.", {
      cause: error.message,
    });
  }
}

export async function listAuditLogs(
  limit: number,
  actionFilter?: string
): Promise<SecurityAuditLogRecord[]> {
  const supabase = await createSupabaseServerClient();
  let query = supabase
    .from("security_audit_logs")
    .select("id, actor_id, action, resource_type, resource_id, metadata, created_at")
    .order("created_at", { ascending: false })
    .limit(limit);

  if (actionFilter) {
    query = query.eq("action", actionFilter);
  }

  const { data, error } = await query;
  if (error) {
    throw new AppError("DATABASE_ERROR", "Failed to load security audit logs.", {
      cause: error.message,
    });
  }

  return (data ?? []) as SecurityAuditLogRecord[];
}
