# Development Plan

## Phase 1: System Foundation (Completed)

- Next.js 15 + TypeScript + Tailwind CSS + shadcn/ui design system
- Supabase SSR, Middleware, and PostgreSQL schema + RLS migration
- Structured error handling (`AppError`) and Zod environment validation
- Protected role layouts for Administrator, Teacher, and Student
- All 14 independent modules scaffolded with routes, schemas, auth rules, DB layers, services, pages, and unit tests
- Phaser 3 + Tiled JSON starter map (`public/maps/starter-meadow.json`)

## Phase 2: Core Administrative & Academic Workflows

- Administrator user role/activation management UI & server actions
- Academic Management CRUD (School Years, Grade Levels, Subjects)
- Classroom creation, join-code generation, and student enrollment flows

## Phase 3: Curriculum, Quests & Assessments

- Learning Content Management module/lesson editor
- Quest Engine objective builder linked to Tiled map `quest_triggers`
- Assessment question builder, student submission grading, and XP ledger integration

## Phase 4: Interactive 2D Gameplay & Analytics

- Phaser quest beacon interaction, NPC dialogue, and mini-game launcher
- Mini-games (matching, sorting, sequencing, quiz battle)
- Teacher & student progress analytics and badge award automation
