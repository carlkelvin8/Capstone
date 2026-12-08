import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { SQLInputValue } from "node:sqlite";
import { computeLevelFromXp } from "@/modules/gamification/rules";
import {
  getSqliteDb,
  hashLocalPassword,
  verifyLocalPassword,
} from "./schema-and-seed";
import {
  LOCAL_SESSION_COOKIE,
  signLocalSessionToken,
  verifyLocalSessionToken,
} from "./session";

const VALID_TABLES = new Set([
  "practice_sessions",
  "class_updates",
  "question_bank",
  "quiz_blueprints",
  "local_auth_users",
  "profiles",
  "account_invitations",
  "school_years",
  "grade_levels",
  "subjects",
  "subject_grade_levels",
  "classrooms",
  "classroom_enrollments",
  "classroom_assignments",
  "attendance_records",
  "attendance_record_history",
  "learning_modules",
  "lessons",
  "content_versions",
  "game_maps",
  "student_world_states",
  "quests",
  "quest_objectives",
  "mini_games",
  "assessments",
  "assessment_questions",
  "assessment_sessions",
  "assessment_submissions",
  "student_quest_progress",
  "student_lesson_completions",
  "student_minigame_attempts",
  "student_xp_ledger",
  "badges",
  "student_badges",
  "gamification_settings",
  "gamification_level_thresholds",
  "security_audit_logs",
  "playable_characters",
  "student_character_selections",
  "boss_characters",
]);

const JSON_COLUMNS = new Set([
  "question_ids",
  "options_json",
  "answers_json",
  "feedback_snapshot_json",
  "questions_snapshot_json",
  "question_outcomes_json",
  "required_lesson_ids",
  "config_json",
  "assets_json",
  "objectives",
  "learning_objectives",
  "resource_urls",
  "animation_config",
  "snapshot_json",
  "metadata",
]);

const BOOL_COLUMNS = new Set([
  "is_active",
  "is_published",
  "is_archived",
  "is_current",
  "allow_teacher_enrollment",
  "passed",
  "completed",
  "show_explanations",
  "show_explanations_snapshot",
]);

const FOREIGN_KEY_MAP: Record<
  string,
  Record<string, { table: string; fkCol: string }>
> = {
  classrooms: {
    teacher: { table: "profiles", fkCol: "teacher_id" },
    grade_level: { table: "grade_levels", fkCol: "grade_level_id" },
    subject: { table: "subjects", fkCol: "subject_id" },
    school_year: { table: "school_years", fkCol: "school_year_id" },
  },
  classroom_enrollments: {
    classroom: { table: "classrooms", fkCol: "classroom_id" },
    student: { table: "profiles", fkCol: "student_id" },
  },
  classroom_assignments: {
    classroom: { table: "classrooms", fkCol: "classroom_id" },
    learning_module: { table: "learning_modules", fkCol: "module_id" },
    quest: { table: "quests", fkCol: "quest_id" },
    assessment: { table: "assessments", fkCol: "assessment_id" },
  },
  attendance_records: {
    classroom: { table: "classrooms", fkCol: "classroom_id" },
    student: { table: "profiles", fkCol: "student_id" },
    marker: { table: "profiles", fkCol: "marked_by" },
  },
  attendance_record_history: {
    attendance_record: { table: "attendance_records", fkCol: "attendance_record_id" },
    classroom: { table: "classrooms", fkCol: "classroom_id" },
    student: { table: "profiles", fkCol: "student_id" },
    changer: { table: "profiles", fkCol: "changed_by" },
  },
  game_maps: {
    subject: { table: "subjects", fkCol: "subject_id" },
  },
  quests: {
    game_map: { table: "game_maps", fkCol: "game_map_id" },
    mini_game: { table: "mini_games", fkCol: "mini_game_id" },
    assessment: { table: "assessments", fkCol: "assessment_id" },
    learning_module: { table: "learning_modules", fkCol: "learning_module_id" },
  },
  boss_characters: {
    subject: { table: "subjects", fkCol: "subject_id" },
    game_map: { table: "game_maps", fkCol: "game_map_id" },
  },
  student_badges: {
    badge: { table: "badges", fkCol: "badge_id" },
  },
  student_quest_progress: {
    quest: { table: "quests", fkCol: "quest_id" },
    student: { table: "profiles", fkCol: "student_id" },
  },
  student_character_selections: {
    character: { table: "playable_characters", fkCol: "character_id" },
  },
  assessment_submissions: {
    assessment: { table: "assessments", fkCol: "assessment_id" },
    student: { table: "profiles", fkCol: "student_id" },
  },
};

function assertSafeIdent(ident: string): string {
  if (!/^[a-zA-Z0-9_]+$/.test(ident)) {
    throw new Error(`Unsafe SQL identifier: ${ident}`);
  }
  return ident;
}

function serializeValue(col: string, val: unknown): SQLInputValue {
  if (val === undefined || val === null) return null;
  if (JSON_COLUMNS.has(col)) {
    return typeof val === "string" ? val : JSON.stringify(val);
  }
  if (BOOL_COLUMNS.has(col)) {
    return val ? 1 : 0;
  }
  if (typeof val === "boolean") return val ? 1 : 0;
  if (typeof val === "object") return JSON.stringify(val);
  return val as SQLInputValue;
}

function deserializeRow(row: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(row)) {
    if (v === null || v === undefined) {
      out[k] = v;
      continue;
    }
    if (JSON_COLUMNS.has(k) && typeof v === "string") {
      try {
        out[k] = JSON.parse(v);
      } catch {
        out[k] = v;
      }
    } else if (BOOL_COLUMNS.has(k)) {
      out[k] = Boolean(v);
    } else {
      out[k] = v;
    }
  }
  return out;
}

function splitTopLevelCommas(input: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let current = "";
  for (const ch of input) {
    if (ch === "(") depth += 1;
    else if (ch === ")") depth = Math.max(0, depth - 1);
    if (ch === "," && depth === 0) {
      if (current.trim()) parts.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  if (current.trim()) parts.push(current.trim());
  return parts;
}

interface ParsedSelect {
  scalarCols: string[] | "*";
  relations: Array<{
    alias: string;
    table: string;
    innerSelect: string;
  }>;
}

function parseSelectExpression(table: string, expr: string): ParsedSelect {
  const trimmed = expr.trim();
  if (!trimmed || trimmed === "*") {
    return { scalarCols: "*", relations: [] };
  }

  const tokens = splitTopLevelCommas(trimmed);
  const scalarCols: string[] = [];
  const relations: ParsedSelect["relations"] = [];

  for (const token of tokens) {
    const relMatch = /^([a-zA-Z0-9_]+)\s*:\s*([a-zA-Z0-9_!]+)\(([\s\S]*)\)$/.exec(
      token
    );
    if (relMatch) {
      const alias = relMatch[1]!;
      const rawTarget = relMatch[2]!.split("!")[0]!;
      const innerSelect = relMatch[3]!;
      const mapped = FOREIGN_KEY_MAP[table]?.[alias]?.table ?? rawTarget;
      relations.push({ alias, table: mapped, innerSelect });
      const fkCol = FOREIGN_KEY_MAP[table]?.[alias]?.fkCol;
      if (fkCol) scalarCols.push(fkCol);
    } else if (token === "*") {
      return { scalarCols: "*", relations };
    } else {
      scalarCols.push(token);
    }
  }

  return {
    scalarCols: Array.from(new Set(scalarCols)),
    relations,
  };
}

function enrichWithRelations(
  parentTable: string,
  rows: Record<string, unknown>[],
  relations: ParsedSelect["relations"]
): Record<string, unknown>[] {
  if (relations.length === 0 || rows.length === 0) return rows;
  const db = getSqliteDb();

  return rows.map((row) => {
    const enriched = { ...row };
    for (const rel of relations) {
      const mapping = FOREIGN_KEY_MAP[parentTable]?.[rel.alias];
      const fkVal = mapping ? row[mapping.fkCol] : null;
      if (!mapping || !fkVal) {
        enriched[rel.alias] = null;
        continue;
      }

      const childParsed = parseSelectExpression(mapping.table, rel.innerSelect);
      const cols =
        childParsed.scalarCols === "*"
          ? "*"
          : childParsed.scalarCols.map(assertSafeIdent).join(", ");
      const childRow = db
        .prepare(
          `SELECT ${cols || "*"} FROM ${assertSafeIdent(mapping.table)} WHERE id = ? LIMIT 1`
        )
        .get(String(fkVal)) as Record<string, unknown> | undefined;

      if (!childRow) {
        enriched[rel.alias] = null;
      } else {
        const cleanChild = deserializeRow(childRow);
        enriched[rel.alias] =
          childParsed.relations.length > 0
            ? enrichWithRelations(mapping.table, [cleanChild], childParsed.relations)[0] ?? null
            : cleanChild;
      }
    }
    return enriched;
  });
}

type WhereFilter =
  | { type: "compare"; col: string; val: unknown; op: ">=" | "<=" | "<" }
  | { type: "eq"; col: string; val: unknown }
  | { type: "in"; col: string; vals: unknown[] }
  | { type: "ilike"; col: string; pattern: string }
  | { type: "or"; expr: string };

interface QueryResult<T = unknown> {
  data: T | null;
  error: { message: string } | null;
  count?: number | null;
}

class SqliteQueryBuilder {
  private mode: "select" | "insert" | "upsert" | "update" | "delete" = "select";
  private selectExpr = "*";
  private countExact = false;
  private headOnly = false;
  private filters: WhereFilter[] = [];
  private orders: Array<{ col: string; asc: boolean }> = [];
  private limitVal: number | null = null;
  private rangeVal: { from: number; to: number } | null = null;
  private payloadData: unknown = null;
  private upsertConflictCol = "id";
  private wantSingle: "none" | "single" | "maybe" = "none";
  private returnAfterMutation = false;

  constructor(private readonly table: string) {
    if (!VALID_TABLES.has(table)) {
      throw new Error(`Unknown SQLite table: ${table}`);
    }
  }

  select(
    columns = "*",
    options?: { count?: "exact"; head?: boolean }
  ): this {
    if (this.mode !== "select") {
      this.returnAfterMutation = true;
    }
    this.selectExpr = columns;
    this.countExact = options?.count === "exact";
    this.headOnly = Boolean(options?.head);
    return this;
  }

  insert(rows: Record<string, unknown> | Array<Record<string, unknown>>): this {
    this.mode = "insert";
    this.payloadData = Array.isArray(rows) ? rows : [rows];
    return this;
  }

  upsert(
    rows: Record<string, unknown> | Array<Record<string, unknown>>,
    options?: { onConflict?: string }
  ): this {
    this.mode = "upsert";
    this.payloadData = Array.isArray(rows) ? rows : [rows];
    this.upsertConflictCol = options?.onConflict || "id";
    return this;
  }

  update(values: Record<string, unknown>): this {
    this.mode = "update";
    this.payloadData = values;
    return this;
  }

  delete(): this {
    this.mode = "delete";
    return this;
  }

  eq(col: string, val: unknown): this {
    this.filters.push({ type: "eq", col, val });
    return this;
  }

  is(col: string, val: null | boolean): this { return this.eq(col, val); }

  gte(col: string, val: unknown): this {
    this.filters.push({type: "compare", col, val, op: ">="});
    return this;
  }

  lt(col: string, val: unknown): this {
    this.filters.push({type: "compare", col, val, op: "<"});
    return this;
  }

  lte(col: string, val: unknown): this {
    this.filters.push({ type: "compare", col, val, op: "<=" });
    return this;
  }

  in(col: string, vals: unknown[]): this {
    this.filters.push({ type: "in", col, vals });
    return this;
  }

  ilike(col: string, pattern: string): this {
    this.filters.push({ type: "ilike", col, pattern });
    return this;
  }

  or(expr: string): this {
    this.filters.push({ type: "or", expr });
    return this;
  }

  order(col: string, options?: { ascending?: boolean }): this {
    this.orders.push({ col, asc: options?.ascending !== false });
    return this;
  }

  limit(n: number): this {
    this.limitVal = n;
    return this;
  }

  range(from: number, to: number): this {
    this.rangeVal = { from, to };
    return this;
  }

  single(): this {
    this.wantSingle = "single";
    return this;
  }

  maybeSingle(): this {
    this.wantSingle = "maybe";
    return this;
  }

  then<TResult1 = QueryResult, TResult2 = never>(
    onfulfilled?: ((value: QueryResult) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null
  ): Promise<TResult1 | TResult2> {
    return Promise.resolve(this.execute()).then(onfulfilled, onrejected);
  }

  private buildWhere(): { sql: string; params: SQLInputValue[] } {
    if (this.filters.length === 0) return { sql: "", params: [] };
    const clauses: string[] = [];
    const params: SQLInputValue[] = [];

    for (const f of this.filters) {
      if (f.type === "eq") {
        const col = assertSafeIdent(f.col);
        if (f.val === null) {
          clauses.push(`${col} IS NULL`);
        } else {
          clauses.push(`${col} = ?`);
          params.push(serializeValue(col, f.val));
        }
      } else if (f.type === "compare") {
        const col = assertSafeIdent(f.col);
        clauses.push(`${col} ${f.op} ?`);
        params.push(serializeValue(col, f.val));
      } else if (f.type === "in") {
        const col = assertSafeIdent(f.col);
        if (f.vals.length === 0) {
          clauses.push("1 = 0");
        } else {
          const placeholders = f.vals.map(() => "?").join(", ");
          clauses.push(`${col} IN (${placeholders})`);
          for (const v of f.vals) params.push(serializeValue(col, v));
        }
      } else if (f.type === "ilike") {
        const col = assertSafeIdent(f.col);
        clauses.push(`LOWER(${col}) LIKE LOWER(?) ESCAPE '\\'`);
        params.push(f.pattern);
      } else if (f.type === "or") {
        const subClauses: string[] = [];
        for (const item of splitTopLevelCommas(f.expr)) {
          const m = /^([a-zA-Z0-9_]+)\.(eq|ilike|neq)\.(.*)$/.exec(item);
          if (!m) continue;
          const col = assertSafeIdent(m[1]!);
          const op = m[2]!;
          const rawVal = m[3]!;
          if (op === "ilike") {
            subClauses.push(`LOWER(${col}) LIKE LOWER(?) ESCAPE '\\'`);
            params.push(rawVal);
          } else if (op === "eq") {
            subClauses.push(`${col} = ?`);
            params.push(rawVal);
          } else if (op === "neq") {
            subClauses.push(`${col} != ?`);
            params.push(rawVal);
          }
        }
        if (subClauses.length > 0) {
          clauses.push(`(${subClauses.join(" OR ")})`);
        }
      }
    }

    return {
      sql: clauses.length > 0 ? ` WHERE ${clauses.join(" AND ")}` : "",
      params,
    };
  }

  private getTableColumns(): Set<string> {
    const db = getSqliteDb();
    const info = db
      .prepare(`PRAGMA table_info(${assertSafeIdent(this.table)})`)
      .all() as Array<{ name: string }>;
    return new Set(info.map((c) => c.name));
  }

  private execute(): QueryResult {
    try {
      const db = getSqliteDb();

      if (this.mode === "select") {
        const parsed = parseSelectExpression(this.table, this.selectExpr);
        const { sql: whereSql, params } = this.buildWhere();

        let totalCount: number | null = null;
        if (this.countExact) {
          const cntRow = db
            .prepare(
              `SELECT COUNT(*) as cnt FROM ${assertSafeIdent(this.table)}${whereSql}`
            )
            .get(...params) as { cnt: number };
          totalCount = cntRow.cnt;
        }

        if (this.headOnly) {
          return { data: null, count: totalCount, error: null };
        }

        const selectCols =
          parsed.scalarCols === "*"
            ? "*"
            : parsed.scalarCols.map(assertSafeIdent).join(", ");

        let orderSql = "";
        if (this.orders.length > 0) {
          orderSql =
            " ORDER BY " +
            this.orders
              .map((o) => `${assertSafeIdent(o.col)} ${o.asc ? "ASC" : "DESC"}`)
              .join(", ");
        }

        let limitSql = "";
        const execParams = [...params];
        if (this.rangeVal) {
          const count = Math.max(0, this.rangeVal.to - this.rangeVal.from + 1);
          limitSql = " LIMIT ? OFFSET ?";
          execParams.push(count, this.rangeVal.from);
        } else if (this.limitVal !== null) {
          limitSql = " LIMIT ?";
          execParams.push(this.limitVal);
        }

        const rawRows = db
          .prepare(
            `SELECT ${selectCols} FROM ${assertSafeIdent(this.table)}${whereSql}${orderSql}${limitSql}`
          )
          .all(...execParams) as Record<string, unknown>[];

        const deserialized = rawRows.map(deserializeRow);
        const enriched = enrichWithRelations(
          this.table,
          deserialized,
          parsed.relations
        );

        return this.formatResult(enriched, totalCount);
      }

      if (this.mode === "insert" || this.mode === "upsert") {
        const items = this.payloadData as Array<Record<string, unknown>>;
        const tableCols = this.getTableColumns();
        const now = new Date().toISOString();
        const insertedIds: string[] = [];

        for (const rawItem of items) {
          const item = { ...rawItem };
          if (tableCols.has("id") && !item.id && this.table !== "gamification_settings" && this.table !== "gamification_level_thresholds") {
            item.id = randomUUID();
          }
          if (tableCols.has("created_at") && !item.created_at) item.created_at = now;
          if (tableCols.has("updated_at") && !item.updated_at) item.updated_at = now;
          if (tableCols.has("started_at") && !item.started_at) item.started_at = now;
          if (tableCols.has("submitted_at") && !item.submitted_at) item.submitted_at = now;
          if (tableCols.has("selected_at") && !item.selected_at) item.selected_at = now;
          if (tableCols.has("awarded_at") && !item.awarded_at) item.awarded_at = now;
          if (tableCols.has("enrolled_at") && !item.enrolled_at) item.enrolled_at = now;
          if (tableCols.has("attempted_at") && !item.attempted_at) item.attempted_at = now;
          // PostgreSQL supplies this default; mirror it in the local adapter.
          if (this.table === "student_lesson_completions" && !item.completed_at) {
            item.completed_at = now;
          }

          const cols = Object.keys(item).filter((k) => tableCols.has(k));
          const safeCols = cols.map(assertSafeIdent);
          const placeholders = safeCols.map(() => "?").join(", ");
          const values = safeCols.map((c) => serializeValue(c, item[c]));

          if (this.mode === "upsert") {
            const conflictCols = this.upsertConflictCol
              .split(",")
              .map((c) => assertSafeIdent(c.trim()));
            // PostgreSQL keeps defaulted IDs and creation timestamps from an
            // inserted candidate out of an ON CONFLICT update. Mirror that
            // behavior so a repeated upsert never replaces a record identity.
            const updateCols = safeCols.filter(
              (c) => !conflictCols.includes(c) && c !== "id" && c !== "created_at"
            );
            const updateSql =
              updateCols.length > 0
                ? `DO UPDATE SET ${updateCols.map((c) => `${c} = excluded.${c}`).join(", ")}`
                : "DO NOTHING";

            db.prepare(
              `INSERT INTO ${assertSafeIdent(this.table)} (${safeCols.join(", ")}) VALUES (${placeholders}) ON CONFLICT (${conflictCols.join(", ")}) ${updateSql}`
            ).run(...values);
          } else {
            db.prepare(
              `INSERT INTO ${assertSafeIdent(this.table)} (${safeCols.join(", ")}) VALUES (${placeholders})`
            ).run(...values);
          }

          if (item.id) insertedIds.push(String(item.id));
        }

        if (!this.returnAfterMutation && this.wantSingle === "none") {
          return { data: null, error: null };
        }

        if (insertedIds.length > 0 && tableCols.has("id")) {
          const placeholders = insertedIds.map(() => "?").join(", ");
          const rows = db
            .prepare(
              `SELECT * FROM ${assertSafeIdent(this.table)} WHERE id IN (${placeholders})`
            )
            .all(...insertedIds) as Record<string, unknown>[];
          return this.formatResult(rows.map(deserializeRow), rows.length);
        }

        return this.formatResult([], 0);
      }

      if (this.mode === "update") {
        const rawUpdates = { ...(this.payloadData as Record<string, unknown>) };
        const tableCols = this.getTableColumns();
        if (tableCols.has("updated_at") && !rawUpdates.updated_at) {
          rawUpdates.updated_at = new Date().toISOString();
        }
        const cols = Object.keys(rawUpdates).filter((k) => tableCols.has(k));
        const { sql: whereSql, params: whereParams } = this.buildWhere();

        let matchedIds: SQLInputValue[] = [];
        if (this.returnAfterMutation && tableCols.has("id")) {
          const matched = db
            .prepare(
              `SELECT id FROM ${assertSafeIdent(this.table)}${whereSql}`
            )
            .all(...whereParams) as Array<{ id: SQLInputValue }>;
          matchedIds = matched.map((r) => r.id);
        }

        if (cols.length > 0) {
          const setSql = cols
            .map((c) => `${assertSafeIdent(c)} = ?`)
            .join(", ");
          const setParams = cols.map((c) => serializeValue(c, rawUpdates[c]));
          db.prepare(
            `UPDATE ${assertSafeIdent(this.table)} SET ${setSql}${whereSql}`
          ).run(...setParams, ...whereParams);
        }

        if (!this.returnAfterMutation) {
          return { data: null, error: null };
        }

        if (matchedIds.length > 0) {
          const placeholders = matchedIds.map(() => "?").join(", ");
          const rows = db
            .prepare(
              `SELECT * FROM ${assertSafeIdent(this.table)} WHERE id IN (${placeholders})`
            )
            .all(...matchedIds) as Record<string, unknown>[];
          return this.formatResult(rows.map(deserializeRow), rows.length);
        }
        return this.formatResult([], 0);
      }

      if (this.mode === "delete") {
        const { sql: whereSql, params } = this.buildWhere();
        db.prepare(
          `DELETE FROM ${assertSafeIdent(this.table)}${whereSql}`
        ).run(...params);
        return { data: null, error: null };
      }

      return { data: null, error: null };
    } catch (err) {
      return {
        data: null,
        error: { message: err instanceof Error ? err.message : "SQLite query failed." },
      };
    }
  }

  private formatResult(
    rows: Record<string, unknown>[],
    count: number | null
  ): QueryResult {
    if (this.wantSingle === "single") {
      if (rows.length === 0) {
        return {
          data: null,
          error: { message: "JSON object requested, multiple (or no) rows returned" },
        };
      }
      return { data: rows[0] ?? null, error: null, count };
    }
    if (this.wantSingle === "maybe") {
      return { data: rows[0] ?? null, error: null, count };
    }
    return { data: rows, error: null, count };
  }
}

async function getCookieStoreSafe() {
  try {
    const { cookies } = await import("next/headers");
    return await cookies();
  } catch {
    return null;
  }
}

function executeLocalRpc(
  fnName: string,
  args: Record<string, unknown>
): QueryResult {
  const db = getSqliteDb();
  const now = new Date().toISOString();

  if (fnName === "get_attendance_report_summary") {
    const classroomIds = Array.isArray(args.p_classroom_ids)
      ? args.p_classroom_ids.map(String)
      : [];
    if (classroomIds.length === 0) {
      return { data: [{ record_count: 0, present_count: 0, late_count: 0, absent_count: 0, excused_count: 0 }], error: null };
    }
    try {
      const marks = classroomIds.map(() => "?").join(", ");
      const row = db.prepare(`
        SELECT COUNT(*) AS record_count,
          SUM(CASE WHEN status = 'present' THEN 1 ELSE 0 END) AS present_count,
          SUM(CASE WHEN status = 'late' THEN 1 ELSE 0 END) AS late_count,
          SUM(CASE WHEN status = 'absent' THEN 1 ELSE 0 END) AS absent_count,
          SUM(CASE WHEN status = 'excused' THEN 1 ELSE 0 END) AS excused_count
        FROM attendance_records
        WHERE classroom_id IN (${marks}) AND attendance_date BETWEEN ? AND ?
      `).get(...classroomIds, String(args.p_from_date ?? ""), String(args.p_to_date ?? ""));
      return { data: [row], error: null };
    } catch (err) {
      return { data: null, error: { message: err instanceof Error ? err.message : "Attendance summary query failed." } };
    }
  }

  if (fnName === "get_student_attendance_summary") {
    try {
      const row = db.prepare(`
        SELECT COUNT(*) AS record_count,
          SUM(CASE WHEN status = 'present' THEN 1 ELSE 0 END) AS present_count,
          SUM(CASE WHEN status = 'late' THEN 1 ELSE 0 END) AS late_count,
          SUM(CASE WHEN status = 'absent' THEN 1 ELSE 0 END) AS absent_count,
          SUM(CASE WHEN status = 'excused' THEN 1 ELSE 0 END) AS excused_count
        FROM attendance_records WHERE student_id = ?
      `).get(String(args.p_student_id ?? ""));
      return { data: [row], error: null };
    } catch (err) {
      return { data: null, error: { message: err instanceof Error ? err.message : "Attendance summary query failed." } };
    }
  }

  if (fnName === "get_attendance_correction_summary") {
    const recordIds = Array.isArray(args.p_record_ids) ? args.p_record_ids.map(String) : [];
    if (recordIds.length === 0) return { data: [], error: null };
    try {
      const marks = recordIds.map(() => "?").join(", ");
      const rows = db.prepare(`
        WITH counts AS (
          SELECT attendance_record_id, COUNT(*) AS correction_count
          FROM attendance_record_history
          WHERE attendance_record_id IN (${marks})
          GROUP BY attendance_record_id
        )
        SELECT counts.attendance_record_id, counts.correction_count,
          history.id, history.classroom_id, history.student_id, history.attendance_date,
          history.from_status, history.to_status, history.from_note, history.to_note,
          history.correction_reason, history.changed_by, history.changed_by_name, history.changed_at
        FROM counts
        JOIN attendance_record_history history
          ON history.attendance_record_id = counts.attendance_record_id
          AND history.id = (
            SELECT latest.id FROM attendance_record_history latest
            WHERE latest.attendance_record_id = counts.attendance_record_id
            ORDER BY latest.changed_at DESC, latest.id ASC LIMIT 1
          )
      `).all(...recordIds);
      return { data: rows, error: null };
    } catch (err) {
      return { data: null, error: { message: err instanceof Error ? err.message : "Attendance correction summary query failed." } };
    }
  }

  if (fnName === "get_curriculum_analytics") {
    try {
      const cutoff = new Date(Date.now() - 7 * 86_400_000).toISOString();
      const rows = db.prepare(`
        WITH scope_entities AS (
          SELECT 'subject' AS category, id, name AS title FROM subjects
          UNION ALL
          SELECT 'unit', id, title FROM learning_modules
          UNION ALL
          SELECT 'boss', id, title || ' — ' || COALESCE(boss_name, 'Boss assessment') FROM assessments
        ),
        scope_assessments AS (
          SELECT DISTINCT 'subject' AS category, s.id AS scope_id, q.assessment_id
          FROM subjects s
          JOIN learning_modules m ON m.subject_id = s.id
          JOIN quests q ON q.learning_module_id = m.id
          WHERE q.assessment_id IS NOT NULL
          UNION
          SELECT DISTINCT 'subject', s.id, q.assessment_id
          FROM subjects s
          JOIN game_maps gm ON gm.subject_id = s.id
          JOIN quests q ON q.game_map_id = gm.id
          WHERE q.assessment_id IS NOT NULL
          UNION
          SELECT DISTINCT 'subject', bc.subject_id, a.id
          FROM boss_characters bc
          JOIN assessments a ON a.boss_character_id = bc.id
          WHERE bc.subject_id IS NOT NULL
          UNION
          SELECT DISTINCT 'unit', m.id, q.assessment_id
          FROM learning_modules m
          JOIN quests q ON q.learning_module_id = m.id
          WHERE q.assessment_id IS NOT NULL
          UNION
          SELECT 'boss', a.id, a.id FROM assessments a
        ),
        attempt_metrics AS (
          SELECT sa.category, sa.scope_id, COUNT(*) AS attempts,
            SUM(CASE WHEN sub.passed = 0 THEN 1 ELSE 0 END) AS failed
          FROM scope_assessments sa
          JOIN assessment_submissions sub ON sub.assessment_id = sa.assessment_id
          GROUP BY sa.category, sa.scope_id
        ),
        session_metrics AS (
          SELECT sa.category, sa.scope_id,
            SUM(CASE WHEN sess.status = 'abandoned'
              OR (sess.status = 'in_progress' AND sess.started_at <= ?) THEN 1 ELSE 0 END) AS dropoff
          FROM scope_assessments sa
          JOIN assessment_sessions sess ON sess.assessment_id = sa.assessment_id
          GROUP BY sa.category, sa.scope_id
        ),
        learners AS (
          SELECT DISTINCT sa.category, sa.scope_id, sub.student_id
          FROM scope_assessments sa
          JOIN assessment_submissions sub ON sub.assessment_id = sa.assessment_id
          UNION
          SELECT DISTINCT sa.category, sa.scope_id, sess.student_id
          FROM scope_assessments sa
          JOIN assessment_sessions sess ON sess.assessment_id = sa.assessment_id
        ),
        scope_sizes AS (
          SELECT category, scope_id, COUNT(DISTINCT assessment_id) AS assessment_count
          FROM scope_assessments GROUP BY category, scope_id
        ),
        passed_by_learner AS (
          SELECT sa.category, sa.scope_id, sub.student_id,
            COUNT(DISTINCT sub.assessment_id) AS passed_assessment_count
          FROM scope_assessments sa
          JOIN assessment_submissions sub ON sub.assessment_id = sa.assessment_id
          WHERE sub.passed = 1
          GROUP BY sa.category, sa.scope_id, sub.student_id
        ),
        learner_metrics AS (
          SELECT l.category, l.scope_id, COUNT(*) AS learners,
            SUM(CASE WHEN ss.assessment_count > 0
              AND COALESCE(p.passed_assessment_count, 0) = ss.assessment_count THEN 1 ELSE 0 END) AS mastered
          FROM learners l
          JOIN scope_sizes ss ON ss.category = l.category AND ss.scope_id = l.scope_id
          LEFT JOIN passed_by_learner p
            ON p.category = l.category AND p.scope_id = l.scope_id AND p.student_id = l.student_id
          GROUP BY l.category, l.scope_id
        )
        SELECT e.category, e.id, e.title,
          COALESCE(a.attempts, 0) AS attempts,
          COALESCE(a.failed, 0) AS failed,
          CASE WHEN COALESCE(a.attempts, 0) = 0 THEN NULL
            ELSE CAST(ROUND(100.0 * a.failed / a.attempts) AS INTEGER) END AS failure_rate,
          COALESCE(l.learners, 0) AS learners,
          COALESCE(l.mastered, 0) AS mastered,
          CASE WHEN COALESCE(l.learners, 0) = 0 THEN NULL
            ELSE CAST(ROUND(100.0 * l.mastered / l.learners) AS INTEGER) END AS mastery_rate,
          COALESCE(sm.dropoff, 0) AS dropoff
        FROM scope_entities e
        LEFT JOIN attempt_metrics a ON a.category = e.category AND a.scope_id = e.id
        LEFT JOIN learner_metrics l ON l.category = e.category AND l.scope_id = e.id
        LEFT JOIN session_metrics sm ON sm.category = e.category AND sm.scope_id = e.id
      `).all(cutoff);
      return { data: rows, error: null };
    } catch (err) {
      return {
        data: null,
        error: { message: err instanceof Error ? err.message : "Curriculum analytics query failed." },
      };
    }
  }

  const grantRewardInTx = (params: {
    studentId: string;
    sourceType: string;
    sourceId: string | null;
    idempotencyKey: string | null;
    xpOverride: number | null;
    reason: string;
    directBadgeId: string | null;
  }) => {
    const {
      studentId,
      sourceType,
      sourceId,
      idempotencyKey,
      xpOverride,
      reason,
      directBadgeId,
    } = params;

    if (idempotencyKey) {
      const dup = db
        .prepare(
          "SELECT id FROM student_xp_ledger WHERE student_id = ? AND idempotency_key = ? LIMIT 1"
        )
        .get(studentId, idempotencyKey);
      if (dup) {
        const sumRow = db
          .prepare(
            "SELECT COALESCE(SUM(xp_delta), 0) as total FROM student_xp_ledger WHERE student_id = ?"
          )
          .get(studentId) as { total: number };
        const lvl = computeLevelFromXp(sumRow.total).level;
        return {
          xpAwarded: 0,
          duplicatePrevented: true,
          totalXp: sumRow.total,
          level: lvl,
          awardedBadgeIds: [] as string[],
        };
      }
    }

    let baseXp = xpOverride;
    if (baseXp === null && sourceId) {
      if (sourceType === "quest") {
        const q = db
          .prepare("SELECT xp_reward FROM quests WHERE id = ? LIMIT 1")
          .get(sourceId) as { xp_reward: number } | undefined;
        baseXp = q?.xp_reward ?? 0;
      } else if (sourceType === "mini_game") {
        const mg = db
          .prepare("SELECT xp_reward FROM mini_games WHERE id = ? LIMIT 1")
          .get(sourceId) as { xp_reward: number } | undefined;
        baseXp = mg?.xp_reward ?? 0;
      } else if (sourceType === "assessment") {
        const a = db
          .prepare("SELECT xp_reward FROM assessments WHERE id = ? LIMIT 1")
          .get(sourceId) as { xp_reward: number } | undefined;
        baseXp = a?.xp_reward ?? 0;
      }
    }

    const settings = db
      .prepare("SELECT * FROM gamification_settings LIMIT 1")
      .get() as
      | {
          max_quest_xp?: number;
          max_mini_game_xp?: number;
          max_assessment_xp?: number;
        }
      | undefined;

    let cappedBaseXp = Math.max(0, Math.round(baseXp ?? 0));
    if (settings) {
      if (sourceType === "quest" && typeof settings.max_quest_xp === "number") {
        cappedBaseXp = Math.min(cappedBaseXp, settings.max_quest_xp);
      } else if (
        sourceType === "mini_game" &&
        typeof settings.max_mini_game_xp === "number"
      ) {
        cappedBaseXp = Math.min(cappedBaseXp, settings.max_mini_game_xp);
      } else if (
        sourceType === "assessment" &&
        typeof settings.max_assessment_xp === "number"
      ) {
        cappedBaseXp = Math.min(cappedBaseXp, settings.max_assessment_xp);
      }
    }

    const activeEvent = db
      .prepare(
        "SELECT MAX(amount) AS multiplier FROM class_updates WHERE kind = 'event' AND classroom_id IS NULL AND starts_at <= ? AND ends_at > ?"
      )
      .get(now, now) as { multiplier: number | null };
    const multiplier =
      sourceType === "milestone"
        ? 1
        : Math.min(3, Math.max(1, activeEvent.multiplier ?? 1));
    const xpDelta = cappedBaseXp * multiplier;
    if (xpDelta > 0) {
      db.prepare(
        "INSERT INTO student_xp_ledger (id, student_id, source_type, source_id, xp_delta, idempotency_key, reason, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
      ).run(
        randomUUID(),
        studentId,
        sourceType,
        sourceId,
        xpDelta,
        idempotencyKey,
        reason,
        now
      );
    }

    const awardedBadgeIds: string[] = [];
    if (directBadgeId) {
      const activeDirectBadge = db
        .prepare("SELECT id FROM badges WHERE id = ? AND is_active = 1 LIMIT 1")
        .get(directBadgeId) as { id: string } | undefined;
      if (activeDirectBadge) {
        const res = db
          .prepare(
            "INSERT OR IGNORE INTO student_badges (id, student_id, badge_id, awarded_at) VALUES (?, ?, ?, ?)"
          )
          .run(randomUUID(), studentId, directBadgeId, now);
        if (res.changes > 0) awardedBadgeIds.push(directBadgeId);
      }
    }

    const totalRow = db
      .prepare(
        "SELECT COALESCE(SUM(xp_delta), 0) as total FROM student_xp_ledger WHERE student_id = ?"
      )
      .get(studentId) as { total: number };
    const questCnt = (
      db
        .prepare(
          "SELECT COUNT(*) as cnt FROM student_quest_progress WHERE student_id = ? AND status = 'completed'"
        )
        .get(studentId) as { cnt: number }
    ).cnt;
    const assessCnt = (
      db
        .prepare(
          "SELECT COUNT(DISTINCT assessment_id) as cnt FROM assessment_submissions WHERE student_id = ? AND passed = 1"
        )
        .get(studentId) as { cnt: number }
    ).cnt;
    const challengeCnt = (
      db
        .prepare(
          "SELECT COUNT(DISTINCT mini_game_id) as cnt FROM student_minigame_attempts WHERE student_id = ? AND completed = 1"
        )
        .get(studentId) as { cnt: number }
    ).cnt;

    const activeBadges = db
      .prepare("SELECT * FROM badges WHERE is_active = 1")
      .all() as Array<{
      id: string;
      trigger_type: string;
      trigger_threshold: number;
      xp_threshold: number;
    }>;

    for (const b of activeBadges) {
      let eligible = false;
      if (b.trigger_type === "xp_threshold") {
        eligible =
          totalRow.total >= Math.max(b.trigger_threshold, b.xp_threshold);
      } else if (b.trigger_type === "quests_completed") {
        eligible = questCnt >= b.trigger_threshold;
      } else if (b.trigger_type === "assessments_passed") {
        eligible = assessCnt >= b.trigger_threshold;
      } else if (b.trigger_type === "challenges_completed") {
        eligible = challengeCnt >= b.trigger_threshold;
      }
      if (eligible) {
        const ins = db
          .prepare(
            "INSERT OR IGNORE INTO student_badges (id, student_id, badge_id, awarded_at) VALUES (?, ?, ?, ?)"
          )
          .run(randomUUID(), studentId, b.id, now);
        if (ins.changes > 0) awardedBadgeIds.push(b.id);
      }
    }

    const thresholds = db
      .prepare(
        "SELECT level, title, min_xp FROM gamification_level_thresholds ORDER BY min_xp ASC"
      )
      .all() as Array<{ level: number; title: string; min_xp: number }>;
    const level = computeLevelFromXp(
      totalRow.total,
      thresholds.map((t) => ({
        level: t.level,
        title: t.title,
        minXp: t.min_xp,
      }))
    ).level;

    return {
      xpAwarded: xpDelta,
      duplicatePrevented: false,
      totalXp: totalRow.total,
      level,
      awardedBadgeIds,
    };
  };

  if (fnName === "grant_verified_gamification_reward") {
    const studentId = String(args.p_student_id ?? "");
    const sourceType = String(args.p_source_type ?? "");
    const sourceId = args.p_source_id ? String(args.p_source_id) : null;
    const idempotencyKey = args.p_idempotency_key
      ? String(args.p_idempotency_key)
      : null;
    const xpOverride =
      typeof args.p_xp_override === "number" ? args.p_xp_override : null;
    const reason = String(args.p_reason ?? "");
    const directBadgeId = args.p_direct_badge_id
      ? String(args.p_direct_badge_id)
      : null;

    try {
      db.exec("BEGIN IMMEDIATE;");
      const result = grantRewardInTx({
        studentId,
        sourceType,
        sourceId,
        idempotencyKey,
        xpOverride,
        reason,
        directBadgeId,
      });
      db.exec("COMMIT;");
      return { data: result, error: null };
    } catch (err) {
      db.exec("ROLLBACK;");
      return {
        data: null,
        error: {
          message: err instanceof Error ? err.message : "Reward RPC failed.",
        },
      };
    }
  }

  if (fnName === "complete_quest_transaction") {
    const studentId = String(args.p_student_id ?? "");
    const questId = String(args.p_quest_id ?? "");
    try {
      db.exec("BEGIN IMMEDIATE;");
      const quest = db
        .prepare("SELECT * FROM quests WHERE id = ? LIMIT 1")
        .get(questId) as
        | {
            id: string;
            title: string;
            status: string;
            xp_reward: number;
            prerequisite_quest_id: string | null;
            required_lesson_ids: string;
            mini_game_id: string | null;
            assessment_id: string | null;
            badge_id: string | null;
          }
        | undefined;
      if (!quest) {
        db.exec("ROLLBACK;");
        return { data: null, error: { message: "NOT_FOUND: Quest not found." } };
      }
      if (quest.status !== "published") {
        db.exec("ROLLBACK;");
        return {
          data: null,
          error: { message: "FORBIDDEN: Quest is not published." },
        };
      }
      if (quest.prerequisite_quest_id) {
        const prereq = db
          .prepare(
            "SELECT status FROM student_quest_progress WHERE student_id = ? AND quest_id = ? LIMIT 1"
          )
          .get(studentId, quest.prerequisite_quest_id) as
          | { status: string }
          | undefined;
        if (prereq?.status !== "completed") {
          db.exec("ROLLBACK;");
          return {
            data: null,
            error: { message: "FORBIDDEN: Prerequisite quest not completed." },
          };
        }
      }

      const existingProg = db
        .prepare(
          "SELECT status FROM student_quest_progress WHERE student_id = ? AND quest_id = ? LIMIT 1"
        )
        .get(studentId, questId) as { status: string } | undefined;
      if (existingProg?.status === "completed") {
        const sumRow = db
          .prepare(
            "SELECT COALESCE(SUM(xp_delta), 0) as total FROM student_xp_ledger WHERE student_id = ?"
          )
          .get(studentId) as { total: number };
        db.exec("COMMIT;");
        return {
          data: {
            completed: true,
            alreadyCompleted: true,
            xpAwarded: 0,
            totalXp: sumRow.total,
            awardedBadgeIds: [],
          },
          error: null,
        };
      }

      db.prepare(
        `INSERT INTO student_quest_progress (id, student_id, quest_id, status, xp_earned, started_at, completed_at, updated_at)
         VALUES (?, ?, ?, 'completed', ?, ?, ?, ?)
         ON CONFLICT(student_id, quest_id) DO UPDATE SET status = 'completed', xp_earned = excluded.xp_earned, completed_at = excluded.completed_at, updated_at = excluded.updated_at`
      ).run(randomUUID(), studentId, questId, quest.xp_reward, now, now, now);

      const rewardData = grantRewardInTx({
        studentId,
        sourceType: "quest",
        sourceId: questId,
        idempotencyKey: `quest:${questId}`,
        xpOverride: quest.xp_reward,
        reason: `Completed quest: ${quest.title}`,
        directBadgeId: quest.badge_id ?? null,
      });

      db.exec("COMMIT;");
      return {
        data: {
          completed: true,
          alreadyCompleted: false,
          xpAwarded: rewardData.xpAwarded,
          totalXp: rewardData.totalXp,
          awardedBadgeIds: rewardData.awardedBadgeIds,
        },
        error: null,
      };
    } catch (err) {
      try {
        db.exec("ROLLBACK;");
      } catch {
        // Already rolled back
      }
      return {
        data: null,
        error: {
          message: err instanceof Error ? err.message : "Quest RPC failed.",
        },
      };
    }
  }

  return { data: null, error: { message: `Unknown RPC function: ${fnName}` } };
}

export function createSqliteCompatClient() {
  const auth = {
    async getUser() {
      const store = await getCookieStoreSafe();
      const rawCookie = store?.get(LOCAL_SESSION_COOKIE)?.value;
      const payload = await verifyLocalSessionToken(rawCookie);
      if (!payload) {
        return { data: { user: null }, error: null };
      }
      const db = getSqliteDb();
      const profile = db
        .prepare("SELECT id, email, is_active FROM profiles WHERE id = ? LIMIT 1")
        .get(payload.userId) as
        | { id: string; email: string; is_active: number }
        | undefined;
      if (!profile || !profile.is_active) {
        return { data: { user: null }, error: null };
      }
      return {
        data: {
          user: {
            id: profile.id,
            email: profile.email,
          },
        },
        error: null,
      };
    },

    async signInWithPassword(creds: { email: string; password: string }) {
      const db = getSqliteDb();
      const email = creds.email.trim().toLowerCase();
      const authRow = db
        .prepare("SELECT * FROM local_auth_users WHERE LOWER(email) = ? LIMIT 1")
        .get(email) as
        | { id: string; email: string; password_hash: string }
        | undefined;
      const profile = db
        .prepare("SELECT role, is_active FROM profiles WHERE LOWER(email) = ? LIMIT 1")
        .get(email) as
        | { role: "admin" | "teacher" | "student"; is_active: number }
        | undefined;

      if (
        !authRow ||
        !profile ||
        !verifyLocalPassword(creds.password, authRow.password_hash)
      ) {
        return {
          data: { user: null, session: null },
          error: { message: "Invalid login credentials." },
        };
      }

      if (!profile.is_active) {
        return {
          data: { user: null, session: null },
          error: { message: "Your account is currently disabled." },
        };
      }

      const token = await signLocalSessionToken({
        userId: authRow.id,
        email: authRow.email,
        role: profile.role,
        isActive: Boolean(profile.is_active),
      });

      const store = await getCookieStoreSafe();
      store?.set(LOCAL_SESSION_COOKIE, token, {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: 60 * 60 * 24 * 7,
      });

      return {
        data: { user: { id: authRow.id, email: authRow.email }, session: { access_token: token } },
        error: null,
      };
    },

    async signUp(input: {
      email: string;
      password: string;
      options?: { data?: { full_name?: string } };
    }) {
      const db = getSqliteDb();
      const email = input.email.trim().toLowerCase();
      const existing = db
        .prepare("SELECT id FROM local_auth_users WHERE LOWER(email) = ? LIMIT 1")
        .get(email);
      if (existing) {
        return {
          data: { user: null, session: null },
          error: { message: "An account with this email already exists." },
        };
      }

      const id = randomUUID();
      const now = new Date().toISOString();
      const fullName =
        input.options?.data?.full_name?.trim() || email.split("@")[0] || "Student";

      db.prepare(
        "INSERT INTO local_auth_users (id, email, password_hash, created_at) VALUES (?, ?, ?, ?)"
      ).run(id, email, hashLocalPassword(input.password), now);
      db.prepare(
        "INSERT INTO profiles (id, email, full_name, role, is_active, created_at, updated_at) VALUES (?, ?, ?, 'student', 1, ?, ?)"
      ).run(id, email, fullName, now, now);

      const token = await signLocalSessionToken({
        userId: id,
        email,
        role: "student",
        isActive: true,
      });
      const store = await getCookieStoreSafe();
      store?.set(LOCAL_SESSION_COOKIE, token, {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: 60 * 60 * 24 * 7,
      });

      return {
        data: {
          user: { id, email },
          session: { access_token: token },
        },
        error: null,
      };
    },

    async signOut() {
      const store = await getCookieStoreSafe();
      store?.delete(LOCAL_SESSION_COOKIE);
      return { error: null };
    },

    async updateUser(attrs: { password?: string }) {
      const {
        data: { user },
      } = await auth.getUser();
      if (!user) {
        return { data: { user: null }, error: { message: "Not authenticated." } };
      }
      if (attrs.password) {
        const db = getSqliteDb();
        db.prepare(
          "UPDATE local_auth_users SET password_hash = ? WHERE id = ?"
        ).run(hashLocalPassword(attrs.password), user.id);
      }
      return { data: { user }, error: null };
    },

    async resetPasswordForEmail() {
      return { data: {}, error: null };
    },

    async resend() {
      return { data: {}, error: null };
    },

    async exchangeCodeForSession() {
      return { data: { session: null }, error: null };
    },

    admin: {
      async inviteUserByEmail(
        email: string,
        _opts?: { redirectTo?: string; data?: { full_name?: string } }
      ) {
        const db = getSqliteDb();
        const normEmail = email.trim().toLowerCase();
        const existing = db
          .prepare("SELECT id FROM local_auth_users WHERE LOWER(email) = ? LIMIT 1")
          .get(normEmail) as { id: string } | undefined;
        if (existing) {
          return {
            data: { user: { id: existing.id, email: normEmail } },
            error: null,
          };
        }
        const id = randomUUID();
        const now = new Date().toISOString();
        // Default password for invited local accounts: Password123!
        db.prepare(
          "INSERT INTO local_auth_users (id, email, password_hash, created_at) VALUES (?, ?, ?, ?)"
        ).run(id, normEmail, hashLocalPassword("Password123!"), now);
        return { data: { user: { id, email: normEmail } }, error: null };
      },
    },
  };

  const storage = {
    from(bucket: string) {
      if (!/^[a-zA-Z0-9_-]+$/.test(bucket)) {
        throw new Error(`Invalid storage bucket name: ${bucket}`);
      }
      const baseDir = path.resolve(process.cwd(), "public", "uploads", bucket);
      return {
        async upload(storagePath: string, data: ArrayBuffer | Uint8Array) {
          const safePath = storagePath.replace(/^\/+/, "");
          const dest = path.resolve(baseDir, safePath);
          if (dest !== baseDir && !dest.startsWith(baseDir + path.sep)) {
            return {
              data: null,
              error: { message: "Invalid storage path." },
            };
          }
          fs.mkdirSync(path.dirname(dest), { recursive: true });
          const buf =
            data instanceof Uint8Array ? data : new Uint8Array(data);
          fs.writeFileSync(dest, buf);
          return { data: { path: safePath }, error: null };
        },
        getPublicUrl(storagePath: string) {
          const safePath = storagePath.replace(/^\/+/, "");
          return {
            data: { publicUrl: `/uploads/${bucket}/${safePath}` },
          };
        },
      };
    },
  };

  return {
    from: (table: string) => new SqliteQueryBuilder(table),
    rpc: async (fnName: string, args: Record<string, unknown>) =>
      executeLocalRpc(fnName, args),
    auth,
    storage,
  };
}
