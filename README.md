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
