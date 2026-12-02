# Security Architecture

## Authentication & Session Management

- Supabase SSR cookie-based authentication (`@supabase/ssr`) with PKCE callback exchange (`/auth/callback`).
- Dedicated auth pages: `/login`, `/forgot-password`, `/reset-password`, `/verify-email`, and `/account`.
- Edge middleware (`src/middleware.ts`) refreshes sessions, blocks disabled accounts (`is_active = false`), redirects expired sessions to `/login?reason=session_expired`, and enforces role-based route boundaries (`/admin`, `/teacher`, `/student`, `/account`).
- Server-side `requireAuthenticatedSession()` and `requireRole()` guards in every protected layout and page.
- Sliding-window rate limiting (`src/modules/authentication/rate-limit.ts`) on login, registration, password recovery, password reset, and verification resend actions.
- Safe, non-enumerating error messages for login failures and password recovery requests.

## Authorization & Data Access

- Every module enforces its own authorization assertions (`src/modules/*/auth.ts`) prior to database access.
- PostgreSQL Row-Level Security (RLS) enforces tenant and role isolation at the database layer across all 24 tables (including direct enrollment lockdown in `20261202000012_security_hardening_audit.sql` via `join_classroom_by_code`).
- Confidential answer keys (`assessment_questions`, `assessment_sessions`, `mini_games`) are restricted from direct student client `SELECT` queries via RLS and served only as sanitized payloads after authorization checks.
- Educational file uploads (`uploadEducationalAssetAction`) verify MIME type, extension, 5 MB limit, and binary magic bytes (`assertMagicBytesMatchMime`).
- Lesson URLs (`isSafeHttpUrl`) allow only `http://`, `https://`, or safe relative asset paths to prevent script injection (`javascript:` / `data:`).
- `SUPABASE_SERVICE_ROLE_KEY` is restricted to `src/shared/supabase/admin.ts` and server-side privileged operations, never exposed to client bundles.

## HTTP Security Headers

Configured in `next.config.ts`:
- `X-Frame-Options: DENY`
- `X-Content-Type-Options: nosniff`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `Permissions-Policy: camera=(), microphone=(), geolocation=()`

## Audit Logging

Security-sensitive events (sign-ins, registrations, role changes) are recorded in `security_audit_logs` via `src/modules/system-security/service.ts` and viewable only by administrators.
