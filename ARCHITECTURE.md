# System Architecture

## Feature-Based Modular Design

QuestLearn is structured around **16 independent feature modules** under `src/modules/` plus reusable Phaser battle/animation game systems under `src/game/`. Each module owns its own:

- `routes.ts`: Route constants
- `schemas.ts`: Zod validation schemas
- `auth.ts`: Module-specific authorization guards
- `db.ts`: Supabase database queries and mutations
- `service.ts`: Business logic and structured `AppError` handling
- `components/`: Module-scoped UI components
- `pages/`: Server/Client page views consumed by Next.js App Router entrypoints
- `__tests__/`: Automated Vitest test suites

## Route Groups & Protected Layouts

- `src/app/(auth)/`: Public authentication routes (`/login`, `/register`, `/auth/callback`)
- `src/app/(admin)/`: Administrator portal (`/admin/*`), guarded by `requireRole(["admin"])`
- `src/app/(teacher)/`: Teacher portal (`/teacher/*`), guarded by `requireRole(["teacher", "admin"])`
- `src/app/(student)/`: Student portal (`/student/*`), guarded by `requireRole(["student"])`

## Shared Infrastructure (`src/shared/`)

Only genuinely cross-cutting infrastructure lives in `src/shared/`:

- `config/env.ts`: Zod-validated environment configuration
- `errors/app-error.ts`: Typed `AppError` and `ActionResult<T>` helpers
- `supabase/`: Browser, SSR Server, Middleware, and Service-Role Admin clients
- `ui/`: Centralized minimalist design system (shadcn/ui primitives + `AppShell`, `PageHeader`, `EmptyState`, `ErrorState`, `LoadingState`)
