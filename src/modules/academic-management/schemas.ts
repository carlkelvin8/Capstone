import { z } from "zod";

export const academicStatusFilterSchema = z
  .enum(["all", "active", "inactive"])
  .optional()
  .default("all");

export const gradeLevelFilterSchema = z.object({
  q: z.string().trim().max(100).optional().default(""),
  status: academicStatusFilterSchema,
});

export const createGradeLevelSchema = z.object({
  code: z
    .string()
    .trim()
    .min(1, "Code is required.")
    .max(16)
    .toUpperCase(),
  name: z.string().trim().min(2, "Name is required.").max(64),
  description: z.string().trim().max(300).optional().default(""),
  sortOrder: z.coerce.number().int().min(1).max(20),
  isActive: z.boolean().default(true),
});

export const updateGradeLevelSchema = createGradeLevelSchema.extend({
  id: z.string().uuid(),
});

export const subjectFilterSchema = z.object({
  q: z.string().trim().max(100).optional().default(""),
  status: academicStatusFilterSchema,
  gradeLevelId: z.string().optional().default("all"),
});

export const createSubjectSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2, "Subject code is required.")
    .max(24)
    .toUpperCase(),
  name: z.string().trim().min(2, "Subject name is required.").max(80),
  description: z.string().trim().max(300).optional().default(""),
  isActive: z.boolean().default(true),
  gradeLevelIds: z.array(z.string().uuid()).default([]),
});

export const updateSubjectSchema = createSubjectSchema.extend({
  id: z.string().uuid(),
});

export const classroomFilterSchema = z.object({
  q: z.string().trim().max(100).optional().default(""),
  status: z.enum(["all", "active", "archived"]).optional().default("all"),
  gradeLevelId: z.string().optional().default("all"),
  subjectId: z.string().optional().default("all"),
});

export const createAdminClassroomSchema = z.object({
  name: z.string().trim().min(2, "Classroom name is required.").max(100),
  joinCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{6,10}$/, "Join code must be 6–10 alphanumeric characters."),
  teacherId: z.string().uuid("Select a valid teacher."),
  gradeLevelId: z.string().uuid("Select a valid grade level."),
  subjectId: z.string().uuid("Select a valid subject."),
  schoolYearId: z.string().uuid("Select a valid school year."),
});

export const updateAdminClassroomSchema = createAdminClassroomSchema.extend({
  id: z.string().uuid(),
  isArchived: z.boolean(),
});

export const enrollStudentSchema = z.object({
  classroomId: z.string().uuid(),
  studentId: z.string().uuid("Select a valid student."),
});

export const worldFilterSchema = z.object({
  q: z.string().trim().max(100).optional().default(""),
  status: academicStatusFilterSchema,
  subjectId: z.string().optional().default("all"),
});

export const createWorldSchema = z.object({
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9-]+$/, "Slug must use lowercase letters, numbers, and hyphens."),
  title: z.string().trim().min(2, "World name is required.").max(100),
  description: z.string().trim().max(400).optional().default(""),
  subjectId: z.string().uuid().nullable().optional(),
  mapTemplate: z.string().trim().min(2).max(60).default("orthogonal-2d"),
  tiledMapPath: z
    .string()
    .trim()
    .startsWith("/", "Map path must start with /")
    .default("/maps/starter-meadow.json"),
  assetsJson: z.record(z.unknown()).default({}),
  spawnX: z.coerce.number().int().min(0).max(500).default(3),
  spawnY: z.coerce.number().int().min(0).max(500).default(5),
  isActive: z.boolean().default(true),
});

export const updateWorldSchema = createWorldSchema.extend({
  id: z.string().uuid(),
});

export type GradeLevelFilterInput = z.infer<typeof gradeLevelFilterSchema>;
export type SubjectFilterInput = z.infer<typeof subjectFilterSchema>;
export type ClassroomFilterInput = z.infer<typeof classroomFilterSchema>;
export type WorldFilterInput = z.infer<typeof worldFilterSchema>;
