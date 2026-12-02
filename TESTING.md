# Testing Guide

## Test Runner

Automated tests use **Vitest** with `jsdom` and `@testing-library/react`.

Configuration: `vitest.config.ts`  
Setup: `src/test/setup.ts`

## Running Tests

```bash
pnpm test
```

## Module Coverage

Every module under `src/modules/<module>/__tests__/` includes automated tests covering:
- Zod validation schemas
- Role-based authorization rules (`auth.ts`)
- Pure business logic (e.g., assessment scoring, XP level calculation, Tiled map JSON validation)
