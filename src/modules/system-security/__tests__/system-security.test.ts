import { describe, expect, it } from "vitest";
import {
  assertSecurityAuditReadAccess,
  getRoleHomeRoute,
  isRouteAllowedForRole,
} from "../auth";
import { auditActionSchema } from "../schemas";

describe("system-security authorization", () => {
  it("allows only admin to read audit logs", () => {
    expect(() => assertSecurityAuditReadAccess("admin")).not.toThrow();
    expect(() => assertSecurityAuditReadAccess("teacher")).toThrow();
    expect(() => assertSecurityAuditReadAccess("student")).toThrow();
    expect(() => assertSecurityAuditReadAccess(null)).toThrow();
  });

  it("maps roles to their dedicated home routes", () => {
    expect(getRoleHomeRoute("admin")).toBe("/admin/overview");
    expect(getRoleHomeRoute("teacher")).toBe("/teacher/overview");
    expect(getRoleHomeRoute("student")).toBe("/student/home");
  });

  it("enforces strict role route boundaries", () => {
    expect(isRouteAllowedForRole("/admin/users", "admin")).toBe(true);
    expect(isRouteAllowedForRole("/admin/users", "teacher")).toBe(false);
    expect(isRouteAllowedForRole("/teacher/quests", "teacher")).toBe(true);
    expect(isRouteAllowedForRole("/teacher/quests", "student")).toBe(false);
    expect(isRouteAllowedForRole("/student/world", "student")).toBe(true);
    expect(isRouteAllowedForRole("/student/world", "admin")).toBe(false);
  });

  it("validates audit action payloads", () => {
    const parsed = auditActionSchema.safeParse({
      actorId: null,
      action: "USER_ROLE_UPDATED",
      resourceType: "profile",
      resourceId: "abc",
    });
    expect(parsed.success).toBe(true);
  });
});
