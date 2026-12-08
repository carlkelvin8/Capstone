import { z } from "zod";
import { isSupabaseConfigured } from "@/shared/config/env";
import { AppError } from "@/shared/errors/app-error";
import type { ProfileRow, UserRole } from "@/shared/supabase/types";
import type { SecurityAuditLogRecord } from "@/modules/system-security/db";
import { assertAdminAccess } from "./auth";
import {
  checkDatabaseHealth,
  emptyAdminOverviewStats,
  fetchAcademicOverviewCounts,
  fetchAdminOverviewStats,
  fetchAdminUserById,
  fetchPaginatedAuditLogs,
  fetchUserAuditHistory,
  queryAdminUsers,
  type AcademicOverviewCounts,
  type AdminOverviewStats,
  type PaginatedUsersResult,
} from "./db";
import {
  auditLogQuerySchema,
  userFilterSchema,
  type AuditLogQueryInput,
  type UserFilterInput,
} from "./schemas";

export interface SystemHealthStatus {
  supabaseConfigured: boolean;
  databaseConnected: boolean;
  databaseLatencyMs: number;
  nodeEnv: string;
  rateLimitingEnabled: boolean;
  rlsEnforced: boolean;
}

export async function getAdminOverview(
  actorRole: UserRole | null
): Promise<AdminOverviewStats> {
  assertAdminAccess(actorRole);
  if (!isSupabaseConfigured()) {
    return emptyAdminOverviewStats();
  }
  return fetchAdminOverviewStats();
}

export async function getAdminUsersPaginated(
  actorRole: UserRole | null,
  rawFilters: Partial<UserFilterInput>
): Promise<PaginatedUsersResult> {
  assertAdminAccess(actorRole);
  const filters = userFilterSchema.parse(rawFilters);
  if (!isSupabaseConfigured()) {
    return {
      users: [],
      totalCount: 0,
      page: filters.page,
      pageSize: filters.pageSize,
    };
  }
  return queryAdminUsers(filters);
}

export async function getAdminUserDetail(
  actorRole: UserRole | null,
  userId: string
): Promise<{ user: ProfileRow; auditHistory: SecurityAuditLogRecord[] }> {
  assertAdminAccess(actorRole);
  if (!z.string().uuid().safeParse(userId).success) {
    throw new AppError("NOT_FOUND", "User account not found.");
  }
  if (!isSupabaseConfigured()) {
    throw new AppError(
      "CONFIGURATION_ERROR",
      "Supabase is not configured in this environment."
    );
  }

  const [user, auditHistory] = await Promise.all([
    fetchAdminUserById(userId),
    fetchUserAuditHistory(userId),
  ]);

  if (!user) {
    throw new AppError("NOT_FOUND", "User account not found.");
  }

  return { user, auditHistory };
}

export async function getAcademicOverviewSummary(
  actorRole: UserRole | null
): Promise<AcademicOverviewCounts> {
  assertAdminAccess(actorRole);
  if (!isSupabaseConfigured()) {
    return {
      gradeLevelsCount: 0,
      subjectsCount: 0,
      activeClassroomsCount: 0,
      gameMapsCount: 0,
      bossesCount: 0,
    };
  }
  return fetchAcademicOverviewCounts();
}

export async function getAdminAuditLogsPaginated(
  actorRole: UserRole | null,
  rawQuery: Partial<AuditLogQueryInput>
): Promise<{
  logs: SecurityAuditLogRecord[];
  totalCount: number;
  page: number;
  pageSize: number;
}> {
  assertAdminAccess(actorRole);
  const parsed = auditLogQuerySchema.parse(rawQuery);
  if (!isSupabaseConfigured()) {
    return {
      logs: [],
      totalCount: 0,
      page: parsed.page,
      pageSize: parsed.pageSize,
    };
  }

  const result = await fetchPaginatedAuditLogs(
    parsed.page,
    parsed.pageSize,
    parsed.action || undefined
  );
  return {
    ...result,
    page: parsed.page,
    pageSize: parsed.pageSize,
  };
}

export async function getSystemHealthStatus(
  actorRole: UserRole | null
): Promise<SystemHealthStatus> {
  assertAdminAccess(actorRole);
  const configured = isSupabaseConfigured();
  const dbHealth = configured
    ? await checkDatabaseHealth()
    : { connected: false, latencyMs: 0 };

  return {
    supabaseConfigured: configured,
    databaseConnected: dbHealth.connected,
    databaseLatencyMs: dbHealth.latencyMs,
    nodeEnv: process.env.NODE_ENV ?? "development",
    rateLimitingEnabled: true,
    rlsEnforced: true,
  };
}
