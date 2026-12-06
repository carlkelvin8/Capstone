create index if not exists assessment_submissions_student_submitted_id_idx
  on public.assessment_submissions (student_id, submitted_at desc, id desc);
