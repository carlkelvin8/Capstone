import { randomBytes, scryptSync } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { ALL_DEFAULT_BOSSES } from "@/modules/bosses/registry";
import { ALL_PLAYABLE_CHARACTERS } from "@/modules/characters/registry";
import { DEFAULT_LEVEL_THRESHOLDS } from "@/modules/gamification/rules";

const DB_INSTANCES = new Map<string, DatabaseSync>();

export function hashLocalPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

export function verifyLocalPassword(password: string, stored: string): boolean {
  const [salt, expected] = stored.split(":");
  if (!salt || !expected) return false;
  const actual = scryptSync(password, salt, 64).toString("hex");
  return actual === expected;
}

export function resolveSqliteDbPath(): string {
  const raw = process.env.SQLITE_DB_PATH?.trim() || "local-questlearn.db";
  return path.isAbsolute(raw) ? raw : path.resolve(process.cwd(), raw);
}

export function getSqliteDb(): DatabaseSync {
  const dbPath = resolveSqliteDbPath();
  const existing = DB_INSTANCES.get(dbPath);
  if (existing) return existing;

  const dir = path.dirname(dbPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  db.exec("PRAGMA busy_timeout = 5000;");
  try {
    db.exec("PRAGMA journal_mode = WAL;");
  } catch {
    // Another worker may already hold the WAL switch lock momentarily
  }
  db.exec("PRAGMA foreign_keys = ON;");

  const hasProfiles = db
    .prepare(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'profiles' LIMIT 1"
    )
    .get() as { name: string } | undefined;

  if (!hasProfiles) {
    initializeSqliteSchema(db);
  }
  seedLocalDevelopmentData(db);

  DB_INSTANCES.set(dbPath, db);
  return db;
}

function initializeSqliteSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS local_auth_users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS profiles (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      full_name TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'student',
      avatar_url TEXT,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS account_invitations (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL,
      full_name TEXT NOT NULL,
      role TEXT NOT NULL,
      invited_by TEXT NOT NULL,
      accepted_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS school_years (
      id TEXT PRIMARY KEY,
      label TEXT NOT NULL UNIQUE,
      starts_on TEXT NOT NULL,
      ends_on TEXT NOT NULL,
      is_current INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS grade_levels (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      description TEXT,
      sort_order INTEGER NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS subjects (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      description TEXT,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS subject_grade_levels (
      id TEXT PRIMARY KEY,
      subject_id TEXT NOT NULL,
      grade_level_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      UNIQUE(subject_id, grade_level_id)
    );

    CREATE TABLE IF NOT EXISTS classrooms (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      join_code TEXT NOT NULL UNIQUE,
      teacher_id TEXT NOT NULL,
      grade_level_id TEXT NOT NULL,
      subject_id TEXT NOT NULL,
      school_year_id TEXT NOT NULL,
      is_archived INTEGER NOT NULL DEFAULT 0,
      allow_teacher_enrollment INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS classroom_enrollments (
      id TEXT PRIMARY KEY,
      classroom_id TEXT NOT NULL,
      student_id TEXT NOT NULL,
      enrolled_at TEXT NOT NULL,
      UNIQUE(classroom_id, student_id)
    );

    CREATE TABLE IF NOT EXISTS game_maps (
      id TEXT PRIMARY KEY,
      slug TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      description TEXT,
      subject_id TEXT,
      tiled_map_path TEXT NOT NULL,
      spawn_x INTEGER NOT NULL DEFAULT 4,
      spawn_y INTEGER NOT NULL DEFAULT 4,
      map_template TEXT NOT NULL DEFAULT 'orthogonal-2d',
      assets_json TEXT NOT NULL DEFAULT '{}',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS learning_modules (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      summary TEXT NOT NULL,
      subject_id TEXT NOT NULL,
      grade_level_id TEXT NOT NULL,
      game_map_id TEXT,
      author_id TEXT NOT NULL,
      objectives TEXT NOT NULL DEFAULT '[]',
      status TEXT NOT NULL DEFAULT 'draft',
      is_published INTEGER NOT NULL DEFAULT 0,
      version INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS lessons (
      id TEXT PRIMARY KEY,
      module_id TEXT NOT NULL,
      title TEXT NOT NULL,
      body_markdown TEXT NOT NULL,
      instructions TEXT,
      image_url TEXT,
      resource_urls TEXT NOT NULL DEFAULT '[]',
      order_index INTEGER NOT NULL DEFAULT 1,
      estimated_minutes INTEGER NOT NULL DEFAULT 10,
      status TEXT NOT NULL DEFAULT 'draft',
      author_id TEXT,
      version INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS mini_games (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      game_type TEXT NOT NULL,
      lesson_id TEXT,
      instructions TEXT,
      passing_score INTEGER NOT NULL DEFAULT 70,
      xp_reward INTEGER NOT NULL DEFAULT 25,
      config_json TEXT NOT NULL DEFAULT '{}',
      status TEXT NOT NULL DEFAULT 'draft',
      created_by TEXT NOT NULL,
      version INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS boss_characters (
      id TEXT PRIMARY KEY,
      slug TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      description TEXT NOT NULL,
      subject_id TEXT,
      game_map_id TEXT,
      portrait_asset TEXT NOT NULL,
      gameplay_asset TEXT NOT NULL,
      animation_config TEXT NOT NULL DEFAULT '{}',
      visual_effect_type TEXT NOT NULL DEFAULT 'blue_math_energy',
      default_visual_health INTEGER NOT NULL DEFAULT 100,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS assessments (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      assessment_type TEXT NOT NULL DEFAULT 'formative',
      classroom_id TEXT,
      quest_id TEXT,
      passing_score INTEGER NOT NULL DEFAULT 70,
      max_attempts INTEGER NOT NULL DEFAULT 3,
      xp_reward INTEGER NOT NULL DEFAULT 50,
      show_explanations INTEGER NOT NULL DEFAULT 1,
      boss_character_id TEXT,
      boss_name TEXT NOT NULL DEFAULT 'Knowledge Guardian',
      boss_max_hp INTEGER NOT NULL DEFAULT 100,
      student_max_hp INTEGER NOT NULL DEFAULT 100,
      instructions TEXT,
      status TEXT NOT NULL DEFAULT 'draft',
      created_by TEXT NOT NULL,
      version INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS assessment_questions (
      id TEXT PRIMARY KEY,
      assessment_id TEXT NOT NULL,
      prompt TEXT NOT NULL,
      question_type TEXT NOT NULL DEFAULT 'multiple_choice',
      options_json TEXT NOT NULL,
      correct_option_index INTEGER NOT NULL,
      points INTEGER NOT NULL DEFAULT 1,
      order_index INTEGER NOT NULL DEFAULT 1,
      explanation TEXT
    );

    CREATE TABLE IF NOT EXISTS quests (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      classroom_id TEXT,
      learning_module_id TEXT,
      game_map_id TEXT,
      created_by TEXT NOT NULL,
      xp_reward INTEGER NOT NULL DEFAULT 100,
      status TEXT NOT NULL DEFAULT 'draft',
      npc_dialogue TEXT,
      instructions TEXT,
      prerequisite_quest_id TEXT,
      required_lesson_ids TEXT NOT NULL DEFAULT '[]',
      mini_game_id TEXT,
      assessment_id TEXT,
      npc_identifier TEXT NOT NULL DEFAULT 'guide_npc',
      npc_name TEXT NOT NULL DEFAULT 'World Mentor',
      npc_completion_dialogue TEXT,
      learning_objectives TEXT NOT NULL DEFAULT '[]',
      badge_id TEXT,
      version INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS quest_objectives (
      id TEXT PRIMARY KEY,
      quest_id TEXT NOT NULL,
      title TEXT NOT NULL,
      objective_type TEXT NOT NULL,
      target_ref_id TEXT,
      order_index INTEGER NOT NULL DEFAULT 1,
      xp_value INTEGER NOT NULL DEFAULT 25
    );

    CREATE TABLE IF NOT EXISTS classroom_assignments (
      id TEXT PRIMARY KEY,
      classroom_id TEXT NOT NULL,
      module_id TEXT,
      quest_id TEXT,
      assessment_id TEXT,
      assigned_by TEXT NOT NULL,
      due_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS content_versions (
      id TEXT PRIMARY KEY,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      version_number INTEGER NOT NULL,
      snapshot_json TEXT NOT NULL,
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL,
      UNIQUE(entity_type, entity_id, version_number)
    );

    CREATE TABLE IF NOT EXISTS student_world_states (
      id TEXT PRIMARY KEY,
      student_id TEXT NOT NULL,
      world_id TEXT NOT NULL,
      player_x INTEGER NOT NULL DEFAULT 96,
      player_y INTEGER NOT NULL DEFAULT 192,
      active_quest_id TEXT,
      updated_at TEXT NOT NULL,
      UNIQUE(student_id, world_id)
    );

    CREATE TABLE IF NOT EXISTS student_quest_progress (
      id TEXT PRIMARY KEY,
      student_id TEXT NOT NULL,
      quest_id TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'not_started',
      xp_earned INTEGER NOT NULL DEFAULT 0,
      mentor_interacted_at TEXT,
      started_at TEXT,
      completed_at TEXT,
      updated_at TEXT NOT NULL,
      UNIQUE(student_id, quest_id)
    );

    CREATE TABLE IF NOT EXISTS student_lesson_completions (
      id TEXT PRIMARY KEY,
      student_id TEXT NOT NULL,
      quest_id TEXT NOT NULL,
      lesson_id TEXT NOT NULL,
      completed_at TEXT NOT NULL,
      UNIQUE(student_id, quest_id, lesson_id)
    );

    CREATE TABLE IF NOT EXISTS student_minigame_attempts (
      id TEXT PRIMARY KEY,
      student_id TEXT NOT NULL,
      quest_id TEXT,
      mini_game_id TEXT NOT NULL,
      score_percent INTEGER NOT NULL DEFAULT 100,
      completed INTEGER NOT NULL DEFAULT 0,
      answers_json TEXT NOT NULL DEFAULT '{}',
      mini_game_version INTEGER NOT NULL DEFAULT 1,
      attempted_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS assessment_sessions (
      id TEXT PRIMARY KEY,
      assessment_id TEXT NOT NULL,
      student_id TEXT NOT NULL,
      quest_id TEXT,
      assessment_version INTEGER NOT NULL DEFAULT 1,
      attempt_number INTEGER NOT NULL DEFAULT 1,
      status TEXT NOT NULL DEFAULT 'in_progress',
      assessment_title_snapshot TEXT NOT NULL DEFAULT 'Assessment',
      passing_score_snapshot INTEGER NOT NULL DEFAULT 70,
      show_explanations_snapshot INTEGER NOT NULL DEFAULT 1,
      boss_name_snapshot TEXT NOT NULL DEFAULT 'Knowledge Guardian',
      character_id_snapshot TEXT,
      character_slug_snapshot TEXT,
      character_name_snapshot TEXT,
      boss_character_id_snapshot TEXT,
      boss_slug_snapshot TEXT,
      boss_asset_snapshot TEXT,
      boss_effect_snapshot TEXT,
      boss_max_hp INTEGER NOT NULL DEFAULT 100,
      boss_hp INTEGER NOT NULL DEFAULT 100,
      student_max_hp INTEGER NOT NULL DEFAULT 100,
      student_hp INTEGER NOT NULL DEFAULT 100,
      questions_snapshot_json TEXT NOT NULL DEFAULT '[]',
      answers_json TEXT NOT NULL DEFAULT '{}',
      question_outcomes_json TEXT NOT NULL DEFAULT '[]',
      current_question_index INTEGER NOT NULL DEFAULT 0,
      started_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      completed_at TEXT
    );

    CREATE TABLE IF NOT EXISTS assessment_submissions (
      id TEXT PRIMARY KEY,
      session_id TEXT UNIQUE,
      assessment_id TEXT NOT NULL,
      student_id TEXT NOT NULL,
      quest_id TEXT,
      assessment_version INTEGER NOT NULL DEFAULT 1,
      attempt_number INTEGER NOT NULL DEFAULT 1,
      answers_json TEXT NOT NULL DEFAULT '[]',
      points_earned INTEGER NOT NULL DEFAULT 0,
      total_points INTEGER NOT NULL DEFAULT 0,
      score_percent INTEGER NOT NULL,
      passed INTEGER NOT NULL,
      boss_hp_remaining INTEGER NOT NULL DEFAULT 100,
      student_hp_remaining INTEGER NOT NULL DEFAULT 100,
      assessment_title_snapshot TEXT,
      passing_score_snapshot INTEGER,
      feedback_snapshot_json TEXT NOT NULL DEFAULT '[]',
      character_slug_snapshot TEXT,
      boss_slug_snapshot TEXT,
      submitted_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS student_xp_ledger (
      id TEXT PRIMARY KEY,
      student_id TEXT NOT NULL,
      source_type TEXT NOT NULL,
      source_id TEXT,
      xp_delta INTEGER NOT NULL,
      idempotency_key TEXT,
      reason TEXT NOT NULL DEFAULT '',
      granted_by TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS badges (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      description TEXT NOT NULL,
      xp_threshold INTEGER NOT NULL DEFAULT 0,
      trigger_type TEXT NOT NULL DEFAULT 'xp_threshold',
      trigger_threshold INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS student_badges (
      id TEXT PRIMARY KEY,
      student_id TEXT NOT NULL,
      badge_id TEXT NOT NULL,
      awarded_at TEXT NOT NULL,
      UNIQUE(student_id, badge_id)
    );

    CREATE TABLE IF NOT EXISTS gamification_settings (
      id INTEGER PRIMARY KEY CHECK(id = 1),
      max_quest_xp INTEGER NOT NULL DEFAULT 500,
      max_mini_game_xp INTEGER NOT NULL DEFAULT 150,
      max_assessment_xp INTEGER NOT NULL DEFAULT 250,
      max_milestone_xp INTEGER NOT NULL DEFAULT 200,
      updated_by TEXT,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS gamification_level_thresholds (
      level INTEGER PRIMARY KEY,
      title TEXT NOT NULL,
      min_xp INTEGER NOT NULL UNIQUE
    );

    CREATE TABLE IF NOT EXISTS security_audit_logs (
      id TEXT PRIMARY KEY,
      actor_id TEXT,
      action TEXT NOT NULL,
      resource_type TEXT NOT NULL,
      resource_id TEXT,
      metadata TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS playable_characters (
      id TEXT PRIMARY KEY,
      slug TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      theme TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL,
      portrait_asset TEXT NOT NULL,
      gameplay_asset TEXT NOT NULL,
      animation_config TEXT NOT NULL DEFAULT '{}',
      display_scale REAL NOT NULL DEFAULT 0.38,
      collision_width INTEGER NOT NULL DEFAULT 24,
      collision_height INTEGER NOT NULL DEFAULT 34,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS student_character_selections (
      student_id TEXT PRIMARY KEY,
      character_id TEXT NOT NULL,
      selected_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);
}

function seedLocalDevelopmentData(db: DatabaseSync): void {
  const existingUsers = db
    .prepare("SELECT COUNT(*) as cnt FROM profiles")
    .get() as { cnt: number };
  if (existingUsers.cnt > 0) return;

  const now = new Date().toISOString();
  const demoPasswordHash = hashLocalPassword("Password123!");

  const ADMIN_ID = "11111111-1111-4111-8111-111111111101";
  const TEACHER_ID = "11111111-1111-4111-8111-111111111102";
  const STUDENT_ID = "11111111-1111-4111-8111-111111111103";

  const users = [
    {
      id: ADMIN_ID,
      email: "admin@questlearn.local",
      fullName: "System Administrator",
      role: "admin",
    },
    {
      id: TEACHER_ID,
      email: "teacher@questlearn.local",
      fullName: "Ms. Elena Reyes",
      role: "teacher",
    },
    {
      id: STUDENT_ID,
      email: "student@questlearn.local",
      fullName: "Alex Explorer",
      role: "student",
    },
  ];

  const insertAuth = db.prepare(
    "INSERT INTO local_auth_users (id, email, password_hash, created_at) VALUES (?, ?, ?, ?)"
  );
  const insertProfile = db.prepare(
    "INSERT INTO profiles (id, email, full_name, role, is_active, created_at, updated_at) VALUES (?, ?, ?, ?, 1, ?, ?)"
  );

  for (const u of users) {
    insertAuth.run(u.id, u.email, demoPasswordHash, now);
    insertProfile.run(u.id, u.email, u.fullName, u.role, now, now);
  }

  // Academic management seed
  const SY_ID = "22222222-2222-4222-8222-222222222201";
  const GRADE_5_ID = "33333333-3333-4333-8333-333333333305";
  const SUBJ_MATH_ID = "44444444-4444-4444-8444-444444444401";
  const SUBJ_SCI_ID = "44444444-4444-4444-8444-444444444402";
  const SUBJ_ENG_ID = "44444444-4444-4444-8444-444444444403";

  db.prepare(
    "INSERT INTO school_years (id, label, starts_on, ends_on, is_current, created_at) VALUES (?, '2025-2026', '2025-08-01', '2026-05-30', 1, ?)"
  ).run(SY_ID, now);

  db.prepare(
    "INSERT INTO grade_levels (id, code, name, description, sort_order, is_active, created_at) VALUES (?, 'G5', 'Grade 5', 'Upper elementary K-12 curriculum', 5, 1, ?)"
  ).run(GRADE_5_ID, now);

  const insertSubj = db.prepare(
    "INSERT INTO subjects (id, code, name, description, is_active, created_at) VALUES (?, ?, ?, ?, 1, ?)"
  );
  insertSubj.run(
    SUBJ_MATH_ID,
    "MATH",
    "Mathematics",
    "Fractions, problem-solving, and numerical reasoning.",
    now
  );
  insertSubj.run(
    SUBJ_SCI_ID,
    "SCI",
    "Science",
    "Ecosystems, matter, energy, and scientific inquiry.",
    now
  );
  insertSubj.run(
    SUBJ_ENG_ID,
    "ENG",
    "English",
    "Reading comprehension, grammar, and vocabulary mastery.",
    now
  );

  // Classroom & Enrollment
  const CLASSROOM_ID = "55555555-5555-4555-8555-555555555501";
  db.prepare(
    "INSERT INTO classrooms (id, name, join_code, teacher_id, grade_level_id, subject_id, school_year_id, is_archived, allow_teacher_enrollment, created_at, updated_at) VALUES (?, 'Grade 5 - Explorer Section A', 'EXPLORER5', ?, ?, ?, ?, 0, 1, ?, ?)"
  ).run(CLASSROOM_ID, TEACHER_ID, GRADE_5_ID, SUBJ_MATH_ID, SY_ID, now, now);

  db.prepare(
    "INSERT INTO classroom_enrollments (id, classroom_id, student_id, enrolled_at) VALUES (?, ?, ?, ?)"
  ).run("55555555-5555-4555-8555-555555555502", CLASSROOM_ID, STUDENT_ID, now);

  // Game Maps (3 Worlds)
  const WORLD_MATH_ID = "66666666-6666-4666-8666-666666666601";
  const WORLD_SCI_ID = "66666666-6666-4666-8666-666666666602";
  const WORLD_ENG_ID = "66666666-6666-4666-8666-666666666603";

  const insertWorld = db.prepare(
    "INSERT INTO game_maps (id, slug, title, description, subject_id, tiled_map_path, spawn_x, spawn_y, map_template, assets_json, is_active, created_at, updated_at) VALUES (?, ?, ?, ?, ?, '/maps/starter-meadow.json', 3, 8, 'orthogonal-2d', '{}', 1, ?, ?)"
  );
  insertWorld.run(
    WORLD_MATH_ID,
    "numberland-valley",
    "Numberland Valley",
    "Explore fraction bridges and face the Knowledge Golem.",
    SUBJ_MATH_ID,
    now,
    now
  );
  insertWorld.run(
    WORLD_SCI_ID,
    "verdant-canopy",
    "Verdant Canopy",
    "Investigate forest ecosystems and meet the Eco Titan.",
    SUBJ_SCI_ID,
    now,
    now
  );
  insertWorld.run(
    WORLD_ENG_ID,
    "lexicon-spire",
    "Lexicon Spire",
    "Master reading and grammar puzzles with the Grammar Wyrm.",
    SUBJ_ENG_ID,
    now,
    now
  );

  // Playable Characters (5)
  const insertChar = db.prepare(
    "INSERT INTO playable_characters (id, slug, name, theme, description, portrait_asset, gameplay_asset, animation_config, display_scale, collision_width, collision_height, is_active, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)"
  );
  ALL_PLAYABLE_CHARACTERS.forEach((char, idx) => {
    insertChar.run(
      `77777777-7777-4777-8777-77777777770${idx + 1}`,
      char.slug,
      char.name,
      char.theme,
      char.description,
      char.portraitPath,
      char.gameplayTexturePath,
      JSON.stringify({
        animationMode: char.animationMode,
        effectColor: char.attackStyle.effectColorHex,
      }),
      char.displayScale,
      char.collision.width,
      char.collision.height,
      now,
      now
    );
  });

  // Boss Characters (3 MVP)
  const BOSS_IDS: Record<string, string> = {
    "knowledge-golem": "88888888-8888-4888-8888-888888888801",
    "eco-titan": "88888888-8888-4888-8888-888888888802",
    "grammar-wyrm": "88888888-8888-4888-8888-888888888803",
  };
  const bossSubjectMap: Record<string, string> = {
    "knowledge-golem": SUBJ_MATH_ID,
    "eco-titan": SUBJ_SCI_ID,
    "grammar-wyrm": SUBJ_ENG_ID,
  };
  const bossWorldMap: Record<string, string> = {
    "knowledge-golem": WORLD_MATH_ID,
    "eco-titan": WORLD_SCI_ID,
    "grammar-wyrm": WORLD_ENG_ID,
  };

  const insertBoss = db.prepare(
    "INSERT INTO boss_characters (id, slug, name, description, subject_id, game_map_id, portrait_asset, gameplay_asset, animation_config, visual_effect_type, default_visual_health, is_active, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)"
  );
  for (const boss of ALL_DEFAULT_BOSSES) {
    insertBoss.run(
      BOSS_IDS[boss.slug]!,
      boss.slug,
      boss.name,
      boss.description,
      bossSubjectMap[boss.slug] ?? SUBJ_MATH_ID,
      bossWorldMap[boss.slug] ?? WORLD_MATH_ID,
      boss.portraitPath,
      boss.gameplayTexturePath,
      JSON.stringify({ animationMode: boss.animationMode, effectColor: boss.effectColorHex }),
      boss.visualEffectType,
      boss.defaultVisualHealth,
      now,
      now
    );
  }

  // Learning Content Seed (Unit -> Lesson -> Mini-Game -> Boss Assessment -> Quest)
  const MODULE_ID = "99999999-9999-4999-8999-999999999901";
  const LESSON_ID = "99999999-9999-4999-8999-999999999902";
  const MINIGAME_ID = "99999999-9999-4999-8999-999999999903";
  const ASSESS_ID = "99999999-9999-4999-8999-999999999904";
  const QUEST_ID = "99999999-9999-4999-8999-999999999905";

  db.prepare(
    "INSERT INTO learning_modules (id, title, summary, subject_id, grade_level_id, game_map_id, author_id, objectives, status, is_published, version, created_at, updated_at) VALUES (?, 'Fractions & Equivalent Parts', 'Learn how numerators, denominators, and equivalent fractions work in everyday problems.', ?, ?, ?, ?, ?, 'published', 1, 1, ?, ?)"
  ).run(
    MODULE_ID,
    SUBJ_MATH_ID,
    GRADE_5_ID,
    WORLD_MATH_ID,
    TEACHER_ID,
    JSON.stringify([
      "Identify numerators and denominators in visual models",
      "Recognize simple equivalent fractions like 1/2 and 2/4",
    ]),
    now,
    now
  );

  db.prepare(
    "INSERT INTO lessons (id, module_id, title, body_markdown, instructions, resource_urls, order_index, estimated_minutes, status, author_id, version, created_at) VALUES (?, ?, 'Understanding Equal Parts', ?, 'Read the fraction guide and tap Complete Lesson when ready.', '[]', 1, 10, 'published', ?, 1, ?)"
  ).run(
    LESSON_ID,
    MODULE_ID,
    "A **fraction** represents equal parts of a whole.\n\n- The **numerator** (top number) counts how many equal parts are selected.\n- The **denominator** (bottom number) shows how many equal parts make one whole.\n\nFor example, **1/2** means 1 out of 2 equal parts, which has the exact same value as **2/4**!",
    TEACHER_ID,
    now
  );

  db.prepare(
    "INSERT INTO mini_games (id, title, game_type, lesson_id, instructions, passing_score, xp_reward, config_json, status, created_by, version, created_at) VALUES (?, 'Fraction Builder Sprint', 'multiple_choice', ?, 'Pick the matching answer for each fraction question.', 70, 30, ?, 'published', ?, 1, ?)"
  ).run(
    MINIGAME_ID,
    LESSON_ID,
    JSON.stringify({
      questions: [
        {
          id: "mg-q1",
          prompt: "Which fraction is equivalent to 1/2?",
          options: ["2/4", "1/3", "3/4", "2/5"],
          correctIndex: 0,
          feedback: "2 out of 4 equal parts covers half of the whole!",
        },
        {
          id: "mg-q2",
          prompt: "In the fraction 3/5, which number is the denominator?",
          options: ["3", "5", "8", "2"],
          correctIndex: 1,
          feedback: "The bottom number (5) is the denominator.",
        },
      ],
    }),
    TEACHER_ID,
    now
  );

  db.prepare(
    "INSERT INTO assessments (id, title, assessment_type, classroom_id, passing_score, max_attempts, xp_reward, show_explanations, boss_character_id, boss_name, boss_max_hp, student_max_hp, instructions, status, created_by, version, created_at) VALUES (?, 'Knowledge Golem Fraction Trial', 'formative', ?, 70, 3, 60, 1, ?, 'Knowledge Golem', 100, 100, 'Answer each fraction challenge carefully to overcome the Knowledge Golem!', 'published', ?, 1, ?)"
  ).run(ASSESS_ID, CLASSROOM_ID, BOSS_IDS["knowledge-golem"]!, TEACHER_ID, now);

  const insertQuestion = db.prepare(
    "INSERT INTO assessment_questions (id, assessment_id, prompt, question_type, options_json, correct_option_index, points, order_index, explanation) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)"
  );
  insertQuestion.run(
    "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa01",
    ASSESS_ID,
    "Which fraction equals half of a whole pizza?",
    "multiple_choice",
    JSON.stringify(["2/4", "1/4", "3/4", "2/3"]),
    0,
    1,
    "2/4 simplifies to 1/2 because 2 is half of 4."
  );
  insertQuestion.run(
    "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa02",
    ASSESS_ID,
    "True or False: In 4/7, the numerator is 4.",
    "true_false",
    JSON.stringify(["True", "False"]),
    0,
    2,
    "True! The top number in a fraction is always the numerator."
  );
  insertQuestion.run(
    "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa03",
    ASSESS_ID,
    "If you share a chocolate bar equally among 4 friends, what fraction does 1 friend get?",
    "multiple_choice",
    JSON.stringify(["1/2", "1/4", "3/4", "4/1"]),
    1,
    3,
    "One piece out of 4 equal pieces is 1/4."
  );

  db.prepare(
    "INSERT INTO quests (id, title, description, classroom_id, learning_module_id, game_map_id, created_by, xp_reward, status, npc_dialogue, instructions, required_lesson_ids, mini_game_id, assessment_id, npc_identifier, npc_name, npc_completion_dialogue, learning_objectives, version, created_at, updated_at) VALUES (?, 'Quest 1: The Fraction Bridge', 'Speak to Guide Maya, study equal parts, practice in the mini-game, and challenge the Knowledge Golem.', ?, ?, ?, ?, 100, 'published', 'Welcome to Numberland Valley! Complete the lesson and warm-up before challenging the Knowledge Golem.', 'Follow the quest checklist with your mentor.', ?, ?, ?, 'guide_npc', 'Guide Maya', 'Magnificent work! You mastered equal parts and earned your reward!', ?, 1, ?, ?)"
  ).run(
    QUEST_ID,
    CLASSROOM_ID,
    MODULE_ID,
    WORLD_MATH_ID,
    TEACHER_ID,
    JSON.stringify([LESSON_ID]),
    MINIGAME_ID,
    ASSESS_ID,
    JSON.stringify(["Master numerator and denominator meanings", "Solve equivalent fraction questions"]),
    now,
    now
  );

  db.prepare(
    "INSERT INTO classroom_assignments (id, classroom_id, module_id, assigned_by, created_at) VALUES (?, ?, ?, ?, ?)"
  ).run("99999999-9999-4999-8999-999999999906", CLASSROOM_ID, MODULE_ID, TEACHER_ID, now);

  // Gamification defaults
  db.prepare(
    "INSERT INTO gamification_settings (id, max_quest_xp, max_mini_game_xp, max_assessment_xp, max_milestone_xp, updated_by, updated_at) VALUES (1, 500, 150, 250, 200, ?, ?)"
  ).run(ADMIN_ID, now);

  const insertThreshold = db.prepare(
    "INSERT INTO gamification_level_thresholds (level, title, min_xp) VALUES (?, ?, ?)"
  );
  for (const t of DEFAULT_LEVEL_THRESHOLDS) {
    insertThreshold.run(t.level, t.title, t.minXp);
  }

  const insertBadge = db.prepare(
    "INSERT INTO badges (id, code, name, description, xp_threshold, trigger_type, trigger_threshold, is_active) VALUES (?, ?, ?, ?, ?, ?, ?, 1)"
  );
  insertBadge.run(
    "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb01",
    "FIRST_QUEST",
    "First Quest Clear",
    "Complete your first learning quest in any world.",
    0,
    "quests_completed",
    1
  );
  insertBadge.run(
    "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb02",
    "BOSS_VICTOR",
    "Boss Challenger",
    "Pass an educational boss battle assessment.",
    0,
    "assessments_passed",
    1
  );
  insertBadge.run(
    "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb03",
    "XP_RISING",
    "XP Explorer",
    "Reach 100 total Experience Points.",
    100,
    "xp_threshold",
    100
  );
}
