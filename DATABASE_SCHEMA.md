# Database Schema

Migration files:
- `supabase/migrations/20261202000001_initial_foundation.sql`
- `supabase/migrations/20261202000002_auth_hardening.sql`
- `supabase/migrations/20261202000003_academic_management.sql`
- `supabase/migrations/20261202000004_teacher_classroom_management.sql`
- `supabase/migrations/20261202000005_learning_cms.sql`
- `supabase/migrations/20261202000006_game_engine_state.sql`
- `supabase/migrations/20261202000007_quest_engine.sql`
- `supabase/migrations/20261202000008_mini_game_engine.sql`
- `supabase/migrations/20261202000009_assessment_engine.sql`
- `supabase/migrations/20261202000010_gamification_engine.sql`
- `supabase/migrations/20261202000011_progress_analytics_indexes.sql`
- `supabase/migrations/20261202000012_security_hardening_audit.sql`
- `supabase/migrations/20261202000013_characters_and_bosses.sql`

## Tables

1. **Identity & Security**: `profiles`, `account_invitations`, `security_audit_logs`
2. **Academic Management**: `school_years`, `grade_levels`, `subjects`, `subject_grade_levels`
3. **Classroom Management**: `classrooms`, `classroom_enrollments`, `classroom_assignments`
4. **Learning Content & Versioning**: `learning_modules`, `lessons`, `content_versions`
5. **Game & Quest Engine**: `game_maps`, `student_world_states`, `quests`, `quest_objectives`, `student_lesson_completions`, `student_minigame_attempts`
6. **Characters, Bosses, Mini-Games & Assessments**: `playable_characters`, `student_character_selections`, `boss_characters`, `mini_games`, `assessments`, `assessment_questions`, `assessment_sessions`, `assessment_submissions`
7. **Progress & Gamification**: `student_quest_progress`, `student_xp_ledger`, `badges`, `student_badges`, `gamification_settings`, `gamification_level_thresholds`

## Row-Level Security (RLS)

- RLS is enabled on all 27 tables.
- `public.current_user_role()` (`SECURITY DEFINER`) resolves the authenticated user's role from `profiles` without recursive RLS evaluation.
- `handle_new_user()` trigger provisions a `student` profile automatically on `auth.users` insert.
- `prevent_self_privilege_escalation()` trigger blocks non-admin users from modifying `profiles.role` or `profiles.is_active`.
