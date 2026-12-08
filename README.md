# QuestLearn K–12

A web-based 2D gamified interactive learning platform using quest-based learning for K–12 students and teachers.

## Technology Stack

- **Framework**: Next.js 15 (App Router), React 19, TypeScript
- **Styling & UI**: Tailwind CSS, shadcn/ui (Radix UI primitives), Lucide icons
- **2D Game Engine**: Phaser 3 + Tiled Map Editor JSON tilemaps
- **Backend & Database**: Supabase (Auth, PostgreSQL, Row-Level Security)
- **Validation**: Zod
- **Testing**: Vitest, React Testing Library, jsdom

## Getting Started

1. Copy `.env.example` to `.env.local` and provide your Supabase credentials:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
2. Apply **every** SQL file in `supabase/migrations/` in filename order. This includes `20261203000005_break_classroom_rls_recursion.sql`, which is required for student classroom access.
3. Install dependencies and run the development server:

```bash
pnpm install
pnpm dev
```

## Verification Commands

```bash
pnpm typecheck
pnpm test
pnpm lint
pnpm build
```

## Supabase demo accounts

The login quick-fill buttons are enabled for SQLite development and can be enabled on an isolated Vercel Preview/demo deployment with `NEXT_PUBLIC_ENABLE_TEST_ACCOUNTS=true`. They use shared demo credentials and must not be enabled on a public production project.

To create or repair the three Supabase demo users and their profile roles, set `QUESTLEARN_ALLOW_DEMO_ACCOUNT_PROVISIONING=true` in a trusted local shell with the target Supabase URL and service-role key loaded, then run:

```bash
pnpm seed:supabase-demo-accounts
```

The script updates only the three `@questlearn.local` demo identities, confirms their email addresses, aligns their roles, and can be rerun safely. Use a disposable test Supabase project; do not point this script at production data. `pnpm seed:supabase-demo-accounts -- --dry-run` lists the target accounts without connecting to Supabase.

## Documentation Index

- [ARCHITECTURE.md](./ARCHITECTURE.md)
- [DEVELOPMENT_PLAN.md](./DEVELOPMENT_PLAN.md)
- [MODULE_STATUS.md](./MODULE_STATUS.md)
- [DATABASE_SCHEMA.md](./DATABASE_SCHEMA.md)
- [SECURITY.md](./SECURITY.md)
- [TESTING.md](./TESTING.md)

## Authentication rate limiting

Local development uses an in-memory limiter. For multiple server instances, configure
`AUTH_RATE_LIMIT_REDIS_URL` (HTTPS Redis REST endpoint) and
`AUTH_RATE_LIMIT_REDIS_TOKEN`, then set `AUTH_RATE_LIMIT_REQUIRE_SHARED=true`.
The shared limiter uses an atomic Redis script and hashed identifiers; unavailable or
incomplete shared configuration blocks the auth action instead of bypassing the limit.
No Redis service is provisioned by the application.

## Attendance CSV exports

The teacher attendance report uses database keyset pagination and database-computed
summary counts. In Supabase deployments, CSV exports are queued and written to a
private `attendance-exports` bucket in 500-row chunks. Jobs with more chunks go
back behind waiting jobs. Teachers can reopen **Export history** on their report
page to check progress or download a ready export from another tab.
Configure `CRON_SECRET` in
Vercel so the scheduled `/api/cron/attendance-exports` worker can process jobs;
Vercel Cron invokes production deployments, and a schedule every minute requires a
plan that supports per-minute cron precision. Export files expire after 24 hours.
SQLite development mode generates the same CSV directly for local data.

Unsaved editor navigation uses the browser Navigation API to cancel history traversal
before the URL changes when supported. Internal links, explicit sign-out, and browser
reload/close also have guards. Browsers without the Navigation API cannot cancel same-document
history traversal with this guard; validate that flow in each supported browser.
