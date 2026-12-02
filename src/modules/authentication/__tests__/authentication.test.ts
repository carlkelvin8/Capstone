import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  assertAuthenticated,
  assertAuthorizedProvisioning,
  getCurrentSession,
  requireAuthenticatedSession,
  requireRole,
} from "../auth";
import {
  assertAuthRateLimit,
  resetRateLimitStore,
} from "../rate-limit";
import {
  forgotPasswordSchema,
  inviteAccountSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  updateOwnProfileSchema,
} from "../schemas";
import {
  forgotPasswordAction,
  inviteAccountAction,
  loginAction,
  resetPasswordAction,
} from "../service";

const mockRedirect = vi.fn((url: string) => {
  throw new Error(`NEXT_REDIRECT:${url}`);
});

vi.mock("next/navigation", () => ({
  redirect: (url: string) => mockRedirect(url),
}));

const mockGetUser = vi.fn();
const mockSignInWithPassword = vi.fn();
const mockSignOutSession = vi.fn();
const mockGetProfileByUserId = vi.fn();
const mockSendPasswordResetEmail = vi.fn();
const mockUpdateAuthenticatedPassword = vi.fn();
const mockInviteAndProvisionAccount = vi.fn();

vi.mock("@/shared/config/env", () => ({
  isSupabaseConfigured: () => true,
  getClientEnv: () => ({
    NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
    NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon-key",
    NEXT_PUBLIC_APP_URL: "http://localhost:3000",
  }),
}));

vi.mock("@/shared/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    auth: {
      getUser: mockGetUser,
    },
  }),
}));

vi.mock("@/modules/system-security/service", () => ({
  recordSecurityEvent: vi.fn(async () => undefined),
}));

vi.mock("../db", () => ({
  getProfileByUserId: (...args: unknown[]) => mockGetProfileByUserId(...args),
  signInWithPassword: (...args: unknown[]) => mockSignInWithPassword(...args),
  signOutSession: (...args: unknown[]) => mockSignOutSession(...args),
  signUpWithEmail: vi.fn(),
  sendPasswordResetEmail: (...args: unknown[]) =>
    mockSendPasswordResetEmail(...args),
  updateAuthenticatedPassword: (...args: unknown[]) =>
    mockUpdateAuthenticatedPassword(...args),
  resendVerificationEmail: vi.fn(),
  updateOwnProfileName: vi.fn(),
  inviteAndProvisionAccount: (...args: unknown[]) =>
    mockInviteAndProvisionAccount(...args),
}));

describe("authentication & authorization module", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetRateLimitStore();
  });

  describe("validation schemas & privilege escalation prevention", () => {
    it("accepts valid login credentials and rejects invalid ones", () => {
      expect(
        loginSchema.safeParse({
          email: "teacher@school.edu",
          password: "Password123",
        }).success
      ).toBe(true);

      expect(
        loginSchema.safeParse({
          email: "teacher@school.edu",
          password: "short",
        }).success
      ).toBe(false);
    });

    it("enforces password complexity and confirmation match on reset", () => {
      expect(
        resetPasswordSchema.safeParse({
          password: "Password123",
          confirmPassword: "Password123",
        }).success
      ).toBe(true);

      expect(
        resetPasswordSchema.safeParse({
          password: "Password123",
          confirmPassword: "Mismatch123",
        }).success
      ).toBe(false);

      expect(
        resetPasswordSchema.safeParse({
          password: "onlyletters",
          confirmPassword: "onlyletters",
        }).success
      ).toBe(false);
    });

    it("prevents self-assigned privileged roles in registration and profile updates", () => {
      const reg = registerSchema.parse({
        fullName: "Student User",
        email: "student@school.edu",
        password: "Password123",
        role: "admin",
      });
      expect("role" in reg).toBe(false);

      const profile = updateOwnProfileSchema.parse({
        fullName: "Updated Name",
        role: "admin",
        is_active: false,
      });
      expect(Object.keys(profile)).toEqual(["fullName"]);
    });

    it("validates invitation and forgot-password schemas", () => {
      expect(
        inviteAccountSchema.safeParse({
          fullName: "Teacher One",
          email: "t1@school.edu",
          role: "teacher",
        }).success
      ).toBe(true);
      expect(
        forgotPasswordSchema.safeParse({ email: "user@school.edu" }).success
      ).toBe(true);
    });
  });

  describe("authorization, role isolation & session expiration", () => {
    it("rejects unauthorized access when session is missing", () => {
      expect(() => assertAuthenticated(null)).toThrow("You must be signed in");
      expect(() => assertAuthorizedProvisioning(null, "teacher")).toThrow();
    });

    it("blocks non-admin privilege escalation on account provisioning", async () => {
      expect(() => assertAuthorizedProvisioning("student", "admin")).toThrow();
      expect(() => assertAuthorizedProvisioning("teacher", "admin")).toThrow();
      expect(() =>
        assertAuthorizedProvisioning("admin", "teacher")
      ).not.toThrow();

      mockGetUser.mockResolvedValue({
        data: { user: { id: "u-teacher", email: "t@school.edu" } },
        error: null,
      });
      mockGetProfileByUserId.mockResolvedValue({
        id: "u-teacher",
        email: "t@school.edu",
        full_name: "Teacher",
        role: "teacher",
        avatar_url: null,
        is_active: true,
        created_at: "",
        updated_at: "",
      });

      const fd = new FormData();
      fd.set("fullName", "New Admin");
      fd.set("email", "newadmin@school.edu");
      fd.set("role", "admin");

      const res = await inviteAccountAction(fd);
      expect(res.ok).toBe(false);
      expect(res.error?.code).toBe("FORBIDDEN");
      expect(mockInviteAndProvisionAccount).not.toHaveBeenCalled();
    });

    it("redirects expired sessions to login with session_expired reason", async () => {
      mockGetUser.mockResolvedValue({
        data: { user: null },
        error: { message: "JWT expired" },
      });

      await expect(requireAuthenticatedSession()).rejects.toThrow(
        "NEXT_REDIRECT:/login?reason=session_expired"
      );
    });

    it("enforces role isolation by redirecting mismatched roles to their home portal", async () => {
      mockGetUser.mockResolvedValue({
        data: { user: { id: "u-student", email: "s@school.edu" } },
        error: null,
      });
      mockGetProfileByUserId.mockResolvedValue({
        id: "u-student",
        email: "s@school.edu",
        full_name: "Student",
        role: "student",
        avatar_url: null,
        is_active: true,
        created_at: "",
        updated_at: "",
      });

      await expect(requireRole(["admin"])).rejects.toThrow(
        "NEXT_REDIRECT:/student"
      );
      await expect(requireRole(["teacher", "admin"])).rejects.toThrow(
        "NEXT_REDIRECT:/student"
      );
    });
  });

  describe("invalid credentials, disabled accounts, recovery & rate limiting", () => {
    it("returns a safe error message for invalid credentials", async () => {
      mockSignInWithPassword.mockResolvedValue({
        data: { user: null },
        error: { message: "Invalid login credentials" },
      });

      const fd = new FormData();
      fd.set("email", "nobody@school.edu");
      fd.set("password", "WrongPass123");

      const res = await loginAction(fd);
      expect(res.ok).toBe(false);
      expect(res.error?.code).toBe("UNAUTHORIZED");
      expect(res.error?.message).toBe("Invalid email or password.");
    });

    it("blocks disabled accounts on login and invalidates active sessions", async () => {
      mockSignInWithPassword.mockResolvedValue({
        data: { user: { id: "u-disabled", email: "d@school.edu" } },
        error: null,
      });
      mockGetProfileByUserId.mockResolvedValue({
        id: "u-disabled",
        email: "d@school.edu",
        full_name: "Disabled User",
        role: "student",
        avatar_url: null,
        is_active: false,
        created_at: "",
        updated_at: "",
      });

      const fd = new FormData();
      fd.set("email", "d@school.edu");
      fd.set("password", "Password123");

      const res = await loginAction(fd);
      expect(res.ok).toBe(false);
      expect(res.error?.code).toBe("FORBIDDEN");
      expect(mockSignOutSession).toHaveBeenCalled();

      mockGetUser.mockResolvedValue({
        data: { user: { id: "u-disabled", email: "d@school.edu" } },
        error: null,
      });
      const session = await getCurrentSession();
      expect(session).toBeNull();
    });

    it("redirects authenticated users by role after login", async () => {
      mockSignInWithPassword.mockResolvedValue({
        data: { user: { id: "u-teacher", email: "t@school.edu" } },
        error: null,
      });
      mockGetProfileByUserId.mockResolvedValue({
        id: "u-teacher",
        email: "t@school.edu",
        full_name: "Teacher",
        role: "teacher",
        avatar_url: null,
        is_active: true,
        created_at: "",
        updated_at: "",
      });

      const fd = new FormData();
      fd.set("email", "t@school.edu");
      fd.set("password", "Password123");

      const res = await loginAction(fd);
      expect(res.ok).toBe(true);
      expect(res.data?.redirectTo).toBe("/teacher/overview");
    });

    it("handles password recovery safely and requires valid session to reset", async () => {
      mockSendPasswordResetEmail.mockResolvedValue({ error: null });
      const forgotFd = new FormData();
      forgotFd.set("email", "student@school.edu");

      const forgotRes = await forgotPasswordAction(forgotFd);
      expect(forgotRes.ok).toBe(true);
      expect(forgotRes.data?.message).toContain("If an account exists");

      // Expired/missing session cannot reset password
      mockGetUser.mockResolvedValue({ data: { user: null }, error: null });
      const resetFd = new FormData();
      resetFd.set("password", "NewPass123");
      resetFd.set("confirmPassword", "NewPass123");

      const expiredRes = await resetPasswordAction(resetFd);
      expect(expiredRes.ok).toBe(false);
      expect(expiredRes.error?.code).toBe("UNAUTHORIZED");

      // Valid recovery session succeeds
      mockGetUser.mockResolvedValue({
        data: { user: { id: "u-student", email: "s@school.edu" } },
        error: null,
      });
      mockGetProfileByUserId.mockResolvedValue({
        id: "u-student",
        email: "s@school.edu",
        full_name: "Student",
        role: "student",
        avatar_url: null,
        is_active: true,
        created_at: "",
        updated_at: "",
      });
      mockUpdateAuthenticatedPassword.mockResolvedValue({ error: null });

      const validResetRes = await resetPasswordAction(resetFd);
      expect(validResetRes.ok).toBe(true);
    });

    it("enforces rate limiting on repeated auth attempts", () => {
      for (let i = 0; i < 3; i++) {
        expect(() =>
          assertAuthRateLimit("login", "brute@school.edu", {
            maxAttempts: 3,
            windowMs: 60_000,
          })
        ).not.toThrow();
      }
      expect(() =>
        assertAuthRateLimit("login", "brute@school.edu", {
          maxAttempts: 3,
          windowMs: 60_000,
        })
      ).toThrow("Too many attempts");
    });
  });
});
