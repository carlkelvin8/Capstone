export type UserRole = "admin" | "teacher" | "student";
export type QuestStatus = "draft" | "published" | "archived";
export type QuestProgressStatus = "not_started" | "in_progress" | "completed";
export type AssessmentType = "diagnostic" | "formative" | "summative";
export type MiniGameType =
  | "multiple_choice"
  | "matching"
  | "sorting"
  | "sequencing"
  | "quiz_battle";

export interface ProfileRow {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  avatar_url: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface ClassroomRow {
  id: string;
  name: string;
  join_code: string;
  teacher_id: string;
  grade_level_id: string;
  subject_id: string;
  school_year_id: string;
  is_archived: boolean;
  created_at: string;
  updated_at: string;
}

export interface QuestRow {
  id: string;
  title: string;
  description: string;
  classroom_id: string | null;
  learning_module_id: string | null;
  game_map_id: string | null;
  created_by: string;
  xp_reward: number;
  status: QuestStatus;
  created_at: string;
  updated_at: string;
}
