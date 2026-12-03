# School automation features

## Admin CSV user import

Open `/admin/users/import` from User Management. Download the template or provide `full_name,email,role,class_codes`. Role must be `student` or `teacher`; class_codes uses existing class join codes separated by semicolons. Teachers have no student enrollments, so their class_codes must be blank. Class ownership remains managed in the existing class editor.

Validate CSV before clicking Import & Enroll. The server validates the entire batch again before creating anything. Imports allow up to 200 rows and 500 KB, quoted commas, escaped quotes and multiline cells. New accounts use the existing invitation/password setup flow. Existing active accounts with matching roles are reused; existing roles are never silently changed. Enrollment is idempotent. External account provisioning and database enrollment are separate operations: row results identify partial failures and retries reuse existing accounts. No invitations were sent during development checks; tests use an isolated local database.

## Teacher class updates, deadlines and weekly goals

Open My Classes → a class → Announcements & Goals at `/teacher/classes/[id]/announcements`.

- Announcement posts support a start/end visibility window.
- Quest or assessment missions select the teacher's published content, an optional unlock date and an optional due date. Only the class owner or admin can manage updates.
- The server enforces unlock dates for mentor interactions, quest steps/completion, assessment session starts and assessment answer submissions. A mission assigned in multiple enrolled classes is available once any matching schedule is unlocked. Due dates indicate priority and allow late work; they do not automatically close attempts.
- Weekly class goals require a target XP amount and a period no longer than seven days. Progress sums positive verified ledger XP for currently enrolled students, within the goal period and after each enrollment date. Students see the aggregate, not classmates' individual XP. Removing a student changes the current-roster total; historical membership is not reconstructed.
- Student Home shows Due Soon / Class Missions, announcements, active XP events and class goal progress. Teacher Overview shows notices and class updates. Goal counters refresh on the next server page load; they are not a live push subscription.

## Question bank and randomized quiz generation

Open Learning Content → Question Bank & Auto-Quiz Builder (`/teacher/content/question-bank`). Questions belong to the author and have a subject, topic, difficulty, choices, answer index and explanation. The page filters saved questions and supplies a CSV template. The CSV correct_answer field is a 1-based option number; subject_id is a subject UUID. Imports validate all rows before saving.

The builder selects a subject, exact optional topic, difficulty and question count. It creates a draft Assessment or Mini-Game for review and publication, with zero XP until the teacher configures rewards. Assessment generation uses up to four choices per question. Mini-games support the existing multiple-choice format.

Generated assessments retain a bank blueprint. Each new attempt chooses a fresh private snapshot, prioritizing questions absent from the learner's previous attempt when the pool is large enough. Resume uses the existing snapshot. When the pool equals the quiz size, questions necessarily recur.

Generated mini-games receive randomized private practice snapshots. Retry requests a fresh snapshot, and scoring loads that student/game-specific server record. Answer keys are never included in the student payload. Practice snapshots expire after 24 hours. Existing ordinary quizzes retain their current behavior. Generated pools are fixed to bank question IDs at generation time; later new bank questions enter future generated quizzes rather than silently changing existing blueprints.

## Curriculum analytics

Open `/admin/analytics` from the admin sidebar. Subject and module mappings use quest/module/world and assessment/boss relationships. Unlinked standalone assessments remain visible in the assessment/boss table. Completed attempts include retakes. Learner mastery means passing every assessment linked to the row; unfinished learner work is not counted as a failed completed attempt. Drop-off is explicitly a proxy: abandoned sessions or sessions still in progress after seven days. Counts and denominators are shown; no recorded attempts displays no percentage. Analytics reads all sections through admin-only server access and does not expose individual student identities.

## School-wide notices and XP events

Open `/admin/system/announcements` from the sidebar. Admins can post notices or schedule a 1–3x XP event. Dates use Asia/Manila (UTC+8). Remove / disable cancels an event. Overlapping events use the highest active multiplier; 1x does not override a separate 2x event.

The multiplier applies inside the existing idempotent verified reward transaction for new quest, assessment and mini-game rewards. Manual milestone awards are excluded. Existing earned XP is not recalculated. The bonus expires at its end timestamp; no scheduled worker is required.

## Database setup and verification

SQLite creates additive tables on application startup without resetting existing records. Supabase deployments must apply these prepared migrations in order through the normal deployment process:

1. `20261203000003_school_tools.sql` creates class updates, question banks, quiz blueprints and private practice snapshots, with indexes and RLS.
2. `20261203000004_event_xp_multiplier.sql` updates the existing verified reward function to apply school event multipliers.

The existing service-role server credential is required for private question snapshots and scoped aggregate XP queries in Supabase mode. No remote migration, production import or deployment was performed.

Focused integration tests use temporary SQLite fixtures to cover CSV validation/retries, ownership, date gating, private snapshots, event idempotency, goal XP and analytics definitions. Existing assessment, quest, reward and learning-content regression suites remain in place. Typecheck, lint and a production build validate app integration; these do not validate a remote Supabase deployment or email delivery.
