import { z } from "zod";

export const userFilterSchema = z.object({
  q: z.string().trim().max(100).catch(""),
  role: z.enum(["all", "admin", "teacher", "student"]).catch("all"),
  status: z.enum(["all", "active", "inactive"]).catch("all"),
  page: z.coerce.number().int().min(1).catch(1),
  pageSize: z.coerce.number().int().min(5).max(50).catch(10),
});

export const createAdminUserSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "Full name must be at least 2 characters.")
    .max(100, "Full name must be 100 characters or fewer."),
  email: z.string().trim().email("Enter a valid email address.").toLowerCase(),
  role: z.enum(["admin", "teacher", "student"]),
});

export const editAdminUserSchema = z.object({
  userId: z.string().uuid("Invalid user identifier."),
  fullName: z
    .string()
    .trim()
    .min(2, "Full name must be at least 2 characters.")
    .max(100, "Full name must be 100 characters or fewer."),
  role: z.enum(["admin", "teacher", "student"]),
  isActive: z.boolean(),
});

export const toggleUserStatusSchema = z.object({
  userId: z.string().uuid("Invalid user identifier."),
  isActive: z.boolean(),
});

export const auditLogQuerySchema = z.object({
  action: z.string().trim().max(80).catch(""),
  page: z.coerce.number().int().min(1).catch(1),
  pageSize: z.coerce.number().int().min(10).max(100).catch(20),
});

export type UserFilterInput = z.infer<typeof userFilterSchema>;
export type CreateAdminUserInput = z.infer<typeof createAdminUserSchema>;
export type EditAdminUserInput = z.infer<typeof editAdminUserSchema>;
export type ToggleUserStatusInput = z.infer<typeof toggleUserStatusSchema>;
export type AuditLogQueryInput = z.infer<typeof auditLogQuerySchema>;
