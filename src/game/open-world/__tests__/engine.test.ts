import { describe, expect, it } from "vitest";
import { OpenWorldEngine } from "../engine";
import { QUARRY_BRIDGE, SPAWN_Y } from "../world-data";

describe("OpenWorldEngine", () => {
  it("tracks pulling trees and breaking rocks, including bonus discovery questions", () => {
    const engine = new OpenWorldEngine();
    const normalTree = engine
      .getResources()
      .find((r) => r.kind === "tree" && !r.hasQuestion)!;
    const res1 = engine.interactResource(normalTree.id);
    expect(res1).toEqual({ harvested: true, openedQuestion: false });
    expect(engine.getState().treesPulled).toBe(1);
    expect(engine.getState().wood).toBe(2);

    const runeRock = engine
      .getResources()
      .find((r) => r.kind === "rock" && r.hasQuestion)!;
    const res2 = engine.interactResource(runeRock.id);
    expect(res2).toEqual({ harvested: true, openedQuestion: true });
    expect(engine.getState().rocksCleared).toBe(1);
    expect(engine.getState().encounter?.sourceKind).toBe("rock");

    const enc = engine.getState().encounter!;
    engine.answerEncounter(enc.question.correctIndex);
    expect(engine.getState().stone).toBe(5);
    expect(engine.getState().encounter).toBeNull();
  });

  it("provides compass readings for all 4 directional monsters and reaches victory when all are defeated", () => {
    const engine = new OpenWorldEngine();
    expect(engine.getState().compass).toHaveLength(4);
    expect(engine.getState().nearestMonster).not.toBeNull();

    for (const monster of engine.getMonsters()) {
      if (monster.direction === "east") {
        expect(engine.challengeBossNow("east")).toBe(false);
        for (const goblin of engine.getGoblins().filter((node) => node.direction === "east")) {
          expect(engine.openGoblin(goblin.id)).toBe(true);
          engine.answerEncounter(engine.getState().encounter!.question.correctIndex);
        }
        expect(engine.challengeBossNow("east")).toBe(false);
        engine.updateHeroPosition(QUARRY_BRIDGE.endX, SPAWN_Y, null);
      }
      expect(engine.openMonster(monster.id)).toBe(true);
      while (engine.getState().encounter) {
        const enc = engine.getState().encounter!;
        engine.answerEncounter(enc.question.correctIndex);
      }
      expect(monster.defeated).toBe(true);
    }

    expect(engine.getState().monstersDefeated).toBe(4);
    expect(engine.getState().victory).toBe(true);
    expect(engine.getState().nearestMonster).toBeNull();
  });

  it("guides through Q1-Q9 goblins, scales damage on correct answers, and unlocks Q10 boss", () => {
    const engine = new OpenWorldEngine();
    expect(engine.getGoblins()).toHaveLength(36);
    expect(engine.getState().attackDamage).toBe(25);
    expect(engine.getState().questTarget?.kind).toBe("goblin");
    expect(engine.getState().questTarget?.stepNumber).toBe(1);

    // Defeat all 9 goblins in North chapter
    const northGoblins = engine
      .getGoblins()
      .filter((g) => g.direction === "north")
      .sort((a, b) => a.stepIndex - b.stepIndex);

    for (const goblin of northGoblins) {
      expect(engine.openGoblin(goblin.id)).toBe(true);
      const enc = engine.getState().encounter!;
      const res = engine.answerEncounter(enc.question.correctIndex);
      expect(res.correct).toBe(true);
      expect(goblin.defeated).toBe(true);
    }

    expect(engine.getState().correctStreak).toBe(9);
    expect(engine.getState().attackDamage).toBe(70); // 25 + 9 * 5
    expect(engine.getState().questTarget?.kind).toBe("monster");
    expect(engine.getState().questTarget?.stepNumber).toBe(10);

    // Challenge Boss Now works and uses scaled damage
    expect(engine.challengeBossNow("north")).toBe(true);
    expect(engine.getState().encounter?.sourceKind).toBe("monster");
  });
});
