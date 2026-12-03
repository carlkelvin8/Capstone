import { AppError } from "@/shared/errors/app-error";
import { createSupabaseAdminClient } from "@/shared/supabase/admin";
import { createSupabaseServerClient } from "@/shared/supabase/server";
import type { ProfileRow, UserRole } from "@/shared/supabase/types";
import { buildDailyTrend } from "@/shared/utils/activity-trend";
import type { SecurityAuditLogRecord } from "@/modules/system-security/db";
import type { UserFilterInput } from "./schemas";

export interface AdminChartPoint {
  label: string;
  value: number;
}

export interface AdminOverviewStats {
  totalStudents: number;
  totalTeachers: number;
  totalAdmins: number;
  activeClassrooms: number;
  publishedContentCount: number;
  /** Full recent audit feed (newest first); the page paginates 10 per page. */
  recentActivity: SecurityAuditLogRecord[];
  /** Bar chart: user accounts per role. */
  usersByRole: AdminChartPoint[];
  /** Pie chart: learning units by publishing status. */
  contentByStatus: AdminChartPoint[];
  /** Line chart: audit events per day for the last 14 days. */
  activityTrend: AdminChartPoint[];
}

export interface PaginatedUsersResult {
  users: ProfileRow[];
  totalCount: number;
  page: number;
  pageSize: number;
}

export interface AcademicOverviewCounts {
  gradeLevelsCount: number;
  subjectsCount: number;
  activeClassroomsCount: number;
  gameMapsCount: number;
}

export function emptyAdminOverviewStats(): AdminOverviewStats {
  return {
    totalStudents: 0,
    totalTeachers: 0,
    totalAdmins: 0,
    activeClassrooms: 0,
    publishedContentCount: 0,
    recentActivity: [],
    usersByRole: [
      { label: "Students", value: 0 },
      { label: "Teachers", value: 0 },
      { label: "Admins", value: 0 },
    ],
    contentByStatus: [],
    activityTrend: buildDailyTrend([], new Date()),
  };
}

export async function fetchAdminOverviewStats(): Promise<AdminOverviewStats> {
  const supabase = await createSupabaseServerClient();

  const [
    studentsRes,
    teachersRes,
    adminsRes,
    classroomsRes,
    contentRes,
    activityRes,
  ] = await Promise.all([
    supabase
      .from("profiles")
      .select("id", { count: "exact", head: true })
      .eq("role", "student"),
    supabase
      .from("profiles")
      .select("id", { count: "exact", head: true })
      .eq("role", "teacher"),
    supabase
      .from("profiles")
      .select("id", { count: "exact", head: true })
      .eq("role", "admin"),
    supabase
      .from("classrooms")
      .select("id", { count: "exact", head: true })
      .eq("is_archived", false),
    supabase.from("learning_modules").select("id, status"),
    supabase
      .from("security_audit_logs")
      .select("id, actor_id, action, resource_type, resource_id, metadata, created_at")
      .order("created_at", { ascending: false })
      .limit(200),
  ]);

  if (
    studentsRes.error ||
    teachersRes.error ||
    adminsRes.error ||
    classroomsRes.error ||
    contentRes.error ||
    activityRes.error
  ) {
    throw new AppError("DATABASE_ERROR", "Failed to load platform statistics.");
  }

  const modules = (contentRes.data ?? []) as Array<{ id: string; status: string }>;
  const statusCounts = new Map<string, number>();
  for (const m of modules) {
    statusCounts.set(m.status, (statusCounts.get(m.status) ?? 0) + 1);
  }
  const statusLabels: Array<[string, string]> = [
    ["published", "Published"],
    ["draft", "Draft"],
    ["archived", "Archived"],
  ];

  const logs = (activityRes.data ?? []) as SecurityAuditLogRecord[];
  const totalStudents = studentsRes.count ?? 0;
  const totalTeachers = teachersRes.count ?? 0;
  const totalAdmins = adminsRes.count ?? 0;

  return {
    totalStudents,
    totalTeachers,
    totalAdmins,
    activeClassrooms: classroomsRes.count ?? 0,
    publishedContentCount: statusCounts.get("published") ?? 0,
    recentActivity: logs,
    usersByRole: [
      { label: "Students", value: totalStudents },
      { label: "Teachers", value: totalTeachers },
      { label: "Admins", value: totalAdmins },
    ],
    contentByStatus: statusLabels.map(([key, label]) => ({
      label,
      value: statusCounts.get(key) ?? 0,
    })),
    activityTrend: buildDailyTrend(
      logs.map((l) => ({ occurredAt: l.created_at })),
      new Date()
    ),
  };
}

export async function queryAdminUsers(
  filters: UserFilterInput
): Promise<PaginatedUsersResult> {
  const supabase = await createSupabaseServerClient();
  const from = (filters.page - 1) * filters.pageSize;
  const to = from + filters.pageSize - 1;

  let query = supabase
    .from("profiles")
    .select(
      "id, email, full_name, role, avatar_url, is_active, created_at, updated_at",
      { count: "exact" }
    );

  if (filters.q) {
    const escaped = filters.q.replace(/[%_]/g, "\\$&");
    query = query.or(`full_name.ilike.%${escaped}%,email.ilike.%${escaped}%`);
  }

  if (filters.role !== "all") {
    query = query.eq("role", filters.role);
  }

  if (filters.status !== "all") {
    query = query.eq("is_active", filters.status === "active");
  }

  const { data, count, error } = await query
    .order("created_at", { ascending: false })
    .range(from, to);

  if (error) {
    throw new AppError("DATABASE_ERROR", "Failed to load user directory.", {
      cause: error.message,
    });
  }

  return {
    users: (data ?? []) as ProfileRow[],
    totalCount: count ?? 0,
    page: filters.page,
    pageSize: filters.pageSize,
  };
}

export async function fetchAdminUserById(
  userId: string
): Promise<ProfileRow | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("profiles")
    .select(
      "id, email, full_name, role, avatar_url, is_active, created_at, updated_at"
    )
    .eq("id", userId)
    .maybeSingle();

  if (error) {
    throw new AppError("DATABASE_ERROR", "Failed to load user profile.", {
      cause: error.message,
    });
  }

  return data as ProfileRow | null;
}

export async function fetchUserAuditHistory(
  userId: string
): Promise<SecurityAuditLogRecord[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("security_audit_logs")
    .select("id, actor_id, action, resource_type, resource_id, metadata, created_at")
    .or(`actor_id.eq.${userId},resource_id.eq.${userId}`)
    .order("created_at", { ascending: false })
    .limit(15);

  if (error) {
    throw new AppError("DATABASE_ERROR", "Failed to load user audit history.");
  }

  return (data ?? []) as SecurityAuditLogRecord[];
}

export async function updateAdminUserProfile(
  userId: string,
  fullName: string,
  role: UserRole,
  isActive: boolean
): Promise<void> {
  const admin = createSupabaseAdminClient();
  const { error } = await admin
    .from("profiles")
    .update({
      full_name: fullName,
      role,
      is_active: isActive,
      updated_at: new Date().toISOString(),
    })
    .eq("id", userId);

  if (error) {
    throw new AppError("DATABASE_ERROR", "Failed to update user account.", {
      cause: error.message,
    });
  }
}

export async function setAdminUserActiveStatus(
  userId: string,
  isActive: boolean
): Promise<void> {
  const admin = createSupabaseAdminClient();
  const { error } = await admin
    .from("profiles")
    .update({
      is_active: isActive,
      updated_at: new Date().toISOString(),
    })
    .eq("id", userId);

  if (error) {
    throw new AppError("DATABASE_ERROR", "Failed to update account status.", {
      cause: error.message,
    });
  }
}

export async function fetchAcademicOverviewCounts(): Promise<AcademicOverviewCounts> {
  const supabase = await createSupabaseServerClient();
  const [gradesRes, subjectsRes, classroomsRes, mapsRes] = await Promise.all([
    supabase.from("grade_levels").select("id", { count: "exact", head: true }),
    supabase.from("subjects").select("id", { count: "exact", head: true }),
    supabase
      .from("classrooms")
      .select("id", { count: "exact", head: true })
      .eq("is_archived", false),
    supabase.from("game_maps").select("id", { count: "exact", head: true }),
  ]);

  if (
    gradesRes.error ||
    subjectsRes.error ||
    classroomsRes.error ||
    mapsRes.error
  ) {
    throw new AppError("DATABASE_ERROR", "Failed to load academic summary.");
  }

  return {
    gradeLevelsCount: gradesRes.count ?? 0,
    subjectsCount: subjectsRes.count ?? 0,
    activeClassroomsCount: classroomsRes.count ?? 0,
    gameMapsCount: mapsRes.count ?? 0,
  };
}

export async function countGradeLevelDependencies(
  gradeLevelId: string
): Promise<{ classrooms: number; learningModules: number }> {
  const supabase = await createSupabaseServerClient();
  const [classroomsRes, modulesRes] = await Promise.all([
    supabase
      .from("classrooms")
      .select("id", { count: "exact", head: true })
      .eq("grade_level_id", gradeLevelId),
    supabase
      .from("learning_modules")
      .select("id", { count: "exact", head: true })
      .eq("grade_level_id", gradeLevelId),
  ]);

  if (classroomsRes.error || modulesRes.error) {
    throw new AppError(
      "DATABASE_ERROR",
      "Failed to verify grade level dependencies."
    );
  }

  return {
    classrooms: classroomsRes.count ?? 0,
    learningModules: modulesRes.count ?? 0,
  };
}

export async function deleteGradeLevelIfUnused(
  gradeLevelId: string
): Promise<void> {
  const deps = await countGradeLevelDependencies(gradeLevelId);
  if (deps.classrooms > 0 || deps.learningModules > 0) {
    throw new AppError(
      "CONFLICT",
      "Cannot delete grade level because dependent classrooms or learning modules exist."
    );
  }

  const admin = createSupabaseAdminClient();
  const { error } = await admin
    .from("grade_levels")
    .delete()
    .eq("id", gradeLevelId);

  if (error) {
    throw new AppError("DATABASE_ERROR", "Failed to delete grade level.");
  }
}

export async function fetchPaginatedAuditLogs(
  page: number,
  pageSize: number,
  actionFilter?: string
): Promise<{ logs: SecurityAuditLogRecord[]; totalCount: number }> {
  const supabase = await createSupabaseServerClient();
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  let query = supabase
    .from("security_audit_logs")
    .select(
      "id, actor_id, action, resource_type, resource_id, metadata, created_at",
      { count: "exact" }
    );

  if (actionFilter) {
    query = query.ilike("action", `%${actionFilter}%`);
  }

  const { data, count, error } = await query
    .order("created_at", { ascending: false })
    .range(from, to);

  if (error) {
    throw new AppError("DATABASE_ERROR", "Failed to load audit logs.");
  }

  return {
    logs: (data ?? []) as SecurityAuditLogRecord[],
    totalCount: count ?? 0,
  };
}

export async function checkDatabaseHealth(): Promise<{
  connected: boolean;
  latencyMs: number;
}> {
  const start = Date.now();
  try {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase
      .from("profiles")
      .select("id", { count: "exact", head: true });
    return {
      connected: !error,
      latencyMs: Date.now() - start,
    };
  } catch {
    return {
      connected: false,
      latencyMs: Date.now() - start,
    };
  }
}
