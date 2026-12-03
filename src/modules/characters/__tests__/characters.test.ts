import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { AppError } from "@/shared/errors/app-error";
import {
  assertCharacterSelectionReadAccess,
  assertCharacterSwitchAllowed,
  assertStudentCharacterMutationAccess,
} from "../auth";
import {
  ALL_PLAYABLE_CHARACTERS,
  PLAYABLE_CHARACTER_REGISTRY,
  getCharacterDefinition,
  type CharacterSlug,
} from "../registry";
import { selectCharacterSchema } from "../schemas";
import { PLAYER_JUMP_VELOCITY, PLAYER_MOVE_SPEED } from "@/modules/game-engine/entities/PlayerController";

const ROOT = process.cwd();

describe("Playable Characters Roster, Assets & Fairness", () => {
  const expectedSlugs: CharacterSlug[] = [
    "swordsman",
    "mage",
    "archer",
    "healer",
    "scholar",
    "carl-manahan",
  ];

  it("registers all 6 playable characters with valid manifests and PNG assets on disk", () => {
    expect(ALL_PLAYABLE_CHARACTERS).toHaveLength(6);

    for (const slug of expectedSlugs) {
      const char = PLAYABLE_CHARACTER_REGISTRY[slug];
      expect(char).toBeDefined();
      expect(char.slug).toBe(slug);
      expect(char.animationMode).toBe("procedural");

      const portraitDiskPath = path.join(
        ROOT,
        "public",
        char.portraitPath.replace(/^\//, "")
      );
      expect(existsSync(portraitDiskPath)).toBe(true);

      for (const posePath of Object.values(char.poses)) {
        const poseDiskPath = path.join(ROOT, "public", posePath.replace(/^\//, ""));
        expect(existsSync(poseDiskPath)).toBe(true);
      }

      const manifestDiskPath = path.join(
        ROOT,
        "public",
        "game",
        "assets",
        "characters",
        slug,
        "manifest.json"
      );
      expect(existsSync(manifestDiskPath)).toBe(true);
      const manifest = JSON.parse(readFileSync(manifestDiskPath, "utf8"));
      expect(manifest.id).toBe(slug);
      expect(manifest.animationMode).toBe("procedural");
    }
  });

  it("enforces strictly cosmetic fairness with equal collision boxes, scale, and physics speeds", () => {
    const first = ALL_PLAYABLE_CHARACTERS[0];
    expect(first).toBeDefined();
    expect(PLAYER_MOVE_SPEED).toBe(180);
    expect(PLAYER_JUMP_VELOCITY).toBe(-340);

    for (const char of ALL_PLAYABLE_CHARACTERS) {
      expect(char.collision).toEqual(first?.collision);
      expect(char.displayScale).toBe(first?.displayScale);
      expect(char.origin).toEqual(first?.origin);
      expect(char.spriteDimensions).toEqual(first?.spriteDimensions);
    }
  });

  it("falls back safely to swordsman when an unknown character slug is requested", () => {
    expect(getCharacterDefinition("unknown-slug").slug).toBe("swordsman");
    expect(getCharacterDefinition(null).slug).toBe("swordsman");
    expect(getCharacterDefinition("scholar").name).toBe("Scholar");
  });

  it("enforces student ownership and locks character swaps mid-assessment", () => {
    expect(() =>
      assertStudentCharacterMutationAccess("student", "student-1", "student-1")
    ).not.toThrow();

    expect(() =>
      assertStudentCharacterMutationAccess("student", "student-1", "student-2")
    ).toThrow(AppError);

    expect(() =>
      assertStudentCharacterMutationAccess("teacher", "teacher-1", "student-1")
    ).toThrow(AppError);

    expect(() =>
      assertCharacterSelectionReadAccess("teacher", "teacher-1", "student-1")
    ).not.toThrow();

    expect(() => assertCharacterSwitchAllowed(false)).not.toThrow();
    expect(() => assertCharacterSwitchAllowed(true)).toThrow(AppError);
  });

  it("validates character selection identifiers", () => {
    expect(selectCharacterSchema.safeParse({ characterId: "mage" }).success).toBe(
      true
    );
    expect(selectCharacterSchema.safeParse({ characterId: "" }).success).toBe(
      false
    );
  });
});
