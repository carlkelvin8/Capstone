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
2. Apply the database migration in `supabase/migrations/20261202000001_initial_foundation.sql` to your Supabase project.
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

## Documentation Index

- [ARCHITECTURE.md](./ARCHITECTURE.md)
- [DEVELOPMENT_PLAN.md](./DEVELOPMENT_PLAN.md)
- [MODULE_STATUS.md](./MODULE_STATUS.md)
- [DATABASE_SCHEMA.md](./DATABASE_SCHEMA.md)
- [SECURITY.md](./SECURITY.md)
- [TESTING.md](./TESTING.md)
