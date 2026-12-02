import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { AppError } from "@/shared/errors/app-error";
import { assertBossAdminAccess, assertBossSelectAccess } from "../auth";
import {
  ALL_DEFAULT_BOSSES,
  BOSS_CHARACTER_REGISTRY,
  resolveBossDefinition,
} from "../registry";
import { bossCharacterSchema } from "../schemas";

const ROOT = process.cwd();

describe("Boss Characters Registry, Assets & Permissions", () => {
  it("registers the 3 educational bosses with transparent assets, effects, and manifests", () => {
    expect(ALL_DEFAULT_BOSSES).toHaveLength(3);

    const expected = [
      { slug: "knowledge-golem", effect: "blue_math_energy" },
      { slug: "eco-titan", effect: "nature_leaf_energy" },
      { slug: "grammar-wyrm", effect: "purple_arcane_letters" },
    ] as const;

    for (const item of expected) {
      const boss = BOSS_CHARACTER_REGISTRY[item.slug];
      expect(boss).toBeDefined();
      expect(boss?.visualEffectType).toBe(item.effect);
      expect(boss?.animationMode).toBe("procedural");

      expect(
        existsSync(path.join(ROOT, "public", boss!.portraitPath.replace(/^\//, "")))
      ).toBe(true);
      expect(
        existsSync(
          path.join(ROOT, "public", boss!.effectTexturePath.replace(/^\//, ""))
        )
      ).toBe(true);

      for (const posePath of Object.values(boss!.poses)) {
        expect(
          existsSync(path.join(ROOT, "public", posePath.replace(/^\//, "")))
        ).toBe(true);
      }

      const manifestPath = path.join(
        ROOT,
        "public",
        "game",
        "assets",
        "bosses",
        item.slug,
        "manifest.json"
      );
      expect(existsSync(manifestPath)).toBe(true);
      const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
      expect(manifest.id).toBe(item.slug);
      expect(manifest.animationMode).toBe("procedural");
    }
  });

  it("restricts boss CRUD strictly to admins while allowing teachers to assign bosses", () => {
    expect(() => assertBossAdminAccess("admin")).not.toThrow();
    expect(() => assertBossAdminAccess("teacher")).toThrow(AppError);
    expect(() => assertBossAdminAccess("student")).toThrow(AppError);
    expect(() => assertBossAdminAccess(null)).toThrow(AppError);

    expect(() => assertBossSelectAccess("admin")).not.toThrow();
    expect(() => assertBossSelectAccess("teacher")).not.toThrow();
    expect(() => assertBossSelectAccess("student")).toThrow(AppError);
  });

  it("validates admin boss form schemas cleanly", () => {
    const valid = bossCharacterSchema.safeParse({
      slug: "fraction-phoenix",
      name: "Fraction Phoenix",
      description: "Guards numerator and denominator challenges.",
      portraitAsset: "/game/assets/bosses/knowledge-golem/portrait.png",
      gameplayAsset: "/game/assets/bosses/knowledge-golem/idle.png",
      visualEffectType: "blue_math_energy",
      defaultVisualHealth: 120,
      isActive: true,
    });
    expect(valid.success).toBe(true);

    const invalidSlug = bossCharacterSchema.safeParse({
      slug: "Bad Slug!",
      name: "Bad",
      description: "Too short",
      portraitAsset: "",
      gameplayAsset: "",
      visualEffectType: "blue_math_energy",
      defaultVisualHealth: 100,
    });
    expect(invalidSlug.success).toBe(false);

    expect(resolveBossDefinition("unknown").slug).toBe("knowledge-golem");
  });
});
