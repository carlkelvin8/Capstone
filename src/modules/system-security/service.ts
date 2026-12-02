import { isSupabaseConfigured } from "@/shared/config/env";
import { AppError } from "@/shared/errors/app-error";
import type { UserRole } from "@/shared/supabase/types";
import { assertSecurityAuditReadAccess } from "./auth";
import { insertAuditLog, listAuditLogs, type SecurityAuditLogRecord } from "./db";
import {
  auditActionSchema,
  auditFilterSchema,
  type AuditActionInput,
  type AuditFilterInput,
} from "./schemas";

export async function recordSecurityEvent(input: AuditActionInput): Promise<void> {
  const parsed = auditActionSchema.safeParse(input);
  if (!parsed.success) {
    throw new AppError("VALIDATION_ERROR", "Invalid security audit payload.");
  }

  if (!isSupabaseConfigured()) {
    return;
  }

  await insertAuditLog(parsed.data);
}

export async function getSecurityAuditLogs(
  role: UserRole | null,
  filter: Partial<AuditFilterInput> = {}
): Promise<SecurityAuditLogRecord[]> {
  assertSecurityAuditReadAccess(role);

  const parsed = auditFilterSchema.parse(filter);
  if (!isSupabaseConfigured()) {
    return [];
  }

  return listAuditLogs(parsed.limit, parsed.action);
}
