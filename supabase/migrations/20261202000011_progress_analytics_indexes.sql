-- Progress Monitoring & Educational Analytics Indexes

create index if not exists idx_classrooms_teacher_filters
on public.classrooms (teacher_id, is_archived, grade_level_id, subject_id);

create index if not exists idx_enrollments_student_classroom
on public.classroom_enrollments (student_id, classroom_id);

create index if not exists idx_quest_progress_student_status_completed
on public.student_quest_progress (student_id, status, completed_at desc);

create index if not exists idx_assessment_submissions_assessment_submitted
on public.assessment_submissions (assessment_id, submitted_at desc);

create index if not exists idx_minigame_attempts_student_completed
on public.student_minigame_attempts (student_id, completed, attempted_at desc);

create index if not exists idx_lesson_completions_student_completed
on public.student_lesson_completions (student_id, completed_at desc);
