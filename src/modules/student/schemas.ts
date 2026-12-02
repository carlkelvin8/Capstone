import { z } from "zod";

export const studentDashboardQuerySchema = z.object({
  studentId: z.string().uuid(),
});

export type StudentDashboardQuery = z.infer<typeof studentDashboardQuerySchema>;
