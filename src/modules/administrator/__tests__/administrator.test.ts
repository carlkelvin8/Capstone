import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppError } from "@/shared/errors/app-error";
import {
  createAdminUserAction,
  editAdminUserAction,
  safeDeleteGradeLevelAction,
  toggleUserStatusAction,
} from "../actions";
import { assertAdminAccess, assertNotSelfAccountAction } from "../auth";
import {
  auditLogQuerySchema,
  createAdminUserSchema,
  editAdminUserSchema,
  userFilterSchema,
} from "../schemas";
import {
  getAdminAuditLogsPaginated,
  getAdminOverview,
  getAdminUsersPaginated,
  getSystemHealthStatus,
} from "../service";

const mockRevalidatePath = vi.fn();
vi.mock("next/cache", () => ({
  revalidatePath: (path: string) => mockRevalidatePath(path),
}));

vi.mock("@/shared/config/env", () => ({
  isSupabaseConfigured: () => true,
  getClientEnv: () => ({
    NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
    NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon-key",
    NEXT_PUBLIC_APP_URL: "http://localhost:3000",
  }),
}));

const mockGetCurrentSession = vi.fn();
const mockInviteAndProvisionAccount = vi.fn();
vi.mock("@/modules/authentication/auth", () => ({
  getCurrentSession: () => mockGetCurrentSession(),
}));
vi.mock("@/modules/authentication/db", () => ({
  inviteAndProvisionAccount: (...args: unknown[]) =>
    mockInviteAndProvisionAccount(...args),
}));

const mockRecordSecurityEvent = vi.fn(async (_payload: unknown) => undefined);
vi.mock("@/modules/system-security/service", () => ({
  recordSecurityEvent: (payload: unknown) => mockRecordSecurityEvent(payload),
}));

const mockFetchAdminOverviewStats = vi.fn();
const mockQueryAdminUsers = vi.fn();
const mockFetchPaginatedAuditLogs = vi.fn();
const mockUpdateAdminUserProfile = vi.fn();
const mockSetAdminUserActiveStatus = vi.fn();
const mockDeleteGradeLevelIfUnused = vi.fn();
const mockCheckDatabaseHealth = vi.fn();

vi.mock("../db", () => ({
  fetchAdminOverviewStats: (...args: unknown[]) =>
    mockFetchAdminOverviewStats(...args),
  queryAdminUsers: (...args: unknown[]) => mockQueryAdminUsers(...args),
  fetchAdminUserById: vi.fn(),
  fetchUserAuditHistory: vi.fn(),
  updateAdminUserProfile: (...args: unknown[]) =>
    mockUpdateAdminUserProfile(...args),
  setAdminUserActiveStatus: (...args: unknown[]) =>
    mockSetAdminUserActiveStatus(...args),
  fetchAcademicOverviewCounts: vi.fn(),
  deleteGradeLevelIfUnused: (...args: unknown[]) =>
    mockDeleteGradeLevelIfUnused(...args),
  fetchPaginatedAuditLogs: (...args: unknown[]) =>
    mockFetchPaginatedAuditLogs(...args),
  checkDatabaseHealth: (...args: unknown[]) =>
    mockCheckDatabaseHealth(...args),
}));

const ADMIN_ID = "00000000-0000-4000-8000-000000000001";
const TARGET_ID = "00000000-0000-4000-8000-000000000002";

describe("administrator module", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetCurrentSession.mockResolvedValue({
      userId: ADMIN_ID,
      email: "admin@school.edu",
      profile: {
        id: ADMIN_ID,
        email: "admin@school.edu",
        full_name: "System Admin",
        role: "admin",
        avatar_url: null,
        is_active: true,
        created_at: "",
        updated_at: "",
      },
    });
  });

  it("enforces administrator-only access control and self-protection", () => {
    expect(() => assertAdminAccess("admin")).not.toThrow();
    expect(() => assertAdminAccess("teacher")).toThrow();
    expect(() => assertAdminAccess("student")).toThrow();
    expect(() => assertAdminAccess(null)).toThrow();

    expect(() =>
      assertNotSelfAccountAction(ADMIN_ID, ADMIN_ID, "Self blocked")
    ).toThrow("Self blocked");
    expect(() =>
      assertNotSelfAccountAction(ADMIN_ID, TARGET_ID, "Self blocked")
    ).not.toThrow();
  });

  it("validates create, edit, filter, and audit log schemas", () => {
    expect(
      createAdminUserSchema.safeParse({
        fullName: "Prof. Cruz",
        email: "cruz@school.edu",
        role: "teacher",
      }).success
    ).toBe(true);

    expect(
      editAdminUserSchema.safeParse({
        userId: TARGET_ID,
        fullName: "Prof. Cruz",
        role: "teacher",
        isActive: true,
      }).success
    ).toBe(true);

    expect(
      userFilterSchema.parse({ q: "cruz", role: "teacher", page: "2" })
    ).toEqual({
      q: "cruz",
      role: "teacher",
      status: "all",
      page: 2,
      pageSize: 10,
    });

    expect(auditLogQuerySchema.parse({ page: "3" })).toEqual({
      action: "",
      page: 3,
      pageSize: 20,
    });
  });

  it("queries paginated users and audit logs with validated filters", async () => {
    mockQueryAdminUsers.mockResolvedValue({
      users: [],
      totalCount: 0,
      page: 2,
      pageSize: 10,
    });

    const usersRes = await getAdminUsersPaginated("admin", {
      q: "ana",
      role: "student",
      status: "active",
      page: 2,
    });
    expect(mockQueryAdminUsers).toHaveBeenCalledWith({
      q: "ana",
      role: "student",
      status: "active",
      page: 2,
      pageSize: 10,
    });
    expect(usersRes.page).toBe(2);

    mockFetchPaginatedAuditLogs.mockResolvedValue({ logs: [], totalCount: 0 });
    const logsRes = await getAdminAuditLogsPaginated("admin", {
      action: "ADMIN_USER",
      page: 1,
    });
    expect(mockFetchPaginatedAuditLogs).toHaveBeenCalledWith(
      1,
      20,
      "ADMIN_USER"
    );
    expect(logsRes.page).toBe(1);
  });

  it("creates, edits, and toggles user status while recording audit logs", async () => {
    mockInviteAndProvisionAccount.mockResolvedValue({
      invitedUserId: TARGET_ID,
    });

    const createFd = new FormData();
    createFd.set("fullName", "New Teacher");
    createFd.set("email", "newteacher@school.edu");
    createFd.set("role", "teacher");

    const createRes = await createAdminUserAction(createFd);
    expect(createRes.ok).toBe(true);
    expect(mockRecordSecurityEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        actorId: ADMIN_ID,
        action: "ADMIN_USER_CREATED",
        resourceId: TARGET_ID,
      })
    );

    const editFd = new FormData();
    editFd.set("userId", TARGET_ID);
    editFd.set("fullName", "Updated Teacher");
    editFd.set("role", "teacher");
    editFd.set("isActive", "true");

    const editRes = await editAdminUserAction(editFd);
    expect(editRes.ok).toBe(true);
    expect(mockUpdateAdminUserProfile).toHaveBeenCalledWith(
      TARGET_ID,
      "Updated Teacher",
      "teacher",
      true
    );
    expect(mockRecordSecurityEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "ADMIN_USER_UPDATED",
        resourceId: TARGET_ID,
      })
    );

    const toggleRes = await toggleUserStatusAction(TARGET_ID, false);
    expect(toggleRes.ok).toBe(true);
    expect(mockSetAdminUserActiveStatus).toHaveBeenCalledWith(TARGET_ID, false);
    expect(mockRecordSecurityEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "ADMIN_USER_DEACTIVATED",
        resourceId: TARGET_ID,
      })
    );
  });

  it("prevents admin self-deactivation, self-demotion, and deletion of dependent academic records", async () => {
    const selfToggle = await toggleUserStatusAction(ADMIN_ID, false);
    expect(selfToggle.ok).toBe(false);
    expect(selfToggle.error?.code).toBe("FORBIDDEN");

    const selfDemoteFd = new FormData();
    selfDemoteFd.set("userId", ADMIN_ID);
    selfDemoteFd.set("fullName", "System Admin");
    selfDemoteFd.set("role", "student");
    selfDemoteFd.set("isActive", "true");

    const selfDemote = await editAdminUserAction(selfDemoteFd);
    expect(selfDemote.ok).toBe(false);
    expect(selfDemote.error?.code).toBe("FORBIDDEN");

    mockDeleteGradeLevelIfUnused.mockRejectedValue(
      new AppError(
        "CONFLICT",
        "Cannot delete grade level because dependent classrooms or learning modules exist."
      )
    );
    const delRes = await safeDeleteGradeLevelAction(TARGET_ID);
    expect(delRes.ok).toBe(false);
    expect(delRes.error?.code).toBe("CONFLICT");
  });

  it("returns overview statistics and system health status", async () => {
    mockFetchAdminOverviewStats.mockResolvedValue({
      totalStudents: 120,
      totalTeachers: 8,
      totalAdmins: 2,
      activeClassrooms: 6,
      publishedContentCount: 14,
      recentActivity: [],
      usersByRole: [
        { label: "Students", value: 120 },
        { label: "Teachers", value: 8 },
        { label: "Admins", value: 2 },
      ],
      contentByStatus: [{ label: "Published", value: 14 }],
      activityTrend: [],
    });
    const overview = await getAdminOverview("admin");
    expect(overview.totalStudents).toBe(120);
    expect(overview.publishedContentCount).toBe(14);

    mockCheckDatabaseHealth.mockResolvedValue({
      connected: true,
      latencyMs: 12,
    });
    const health = await getSystemHealthStatus("admin");
    expect(health.databaseConnected).toBe(true);
    expect(health.rlsEnforced).toBe(true);
  });
});
