import { z } from "zod";

export const teacherProfileUpdateSchema = z.object({
  fullName: z.string().trim().min(2).max(100),
});

export type TeacherProfileUpdateInput = z.infer<typeof teacherProfileUpdateSchema>;
