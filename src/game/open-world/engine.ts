import { createQuestionFactory, type RunSubject } from "@/game/quest-run/questions";
import { questSfx } from "@/game/audio/sound-effects";
import {
  computeCompassReadings,
  createInitialMonsters,
  createInitialResources,
  createInitialShrines,
  DIRECTION_META,
  SPAWN_X,
  SPAWN_Y,
} from "./world-data";
import type {
  ActiveEncounter,
  MonsterNodeData,
  OpenWorldDirection,
  OpenWorldSnapshot,
  ResourceNodeData,
  ShrineNodeData,
  WorldFxEvent,
} from "./types";

function resolveCurrentZone(x: number, y: number): {
  name: string;
  subtitle: string;
  color: string;
} {
  const dx = x - SPAWN_X;
  const dy = y - SPAWN_Y;
  if (Math.hypot(dx, dy) < 210) {
    return {
      name: "Sanctuary Camp",
      subtitle: "Central Hub · Choose N / E / S / W",
      color: "#f5d88c",
    };
  }
  if (Math.abs(dy) >= Math.abs(dx)) {
    const dir = dy < 0 ? "north" : "south";
    const meta = DIRECTION_META[dir];
    return {
      name: meta.title,
      subtitle: `${dir.toUpperCase()} · ${meta.subjectLabel}`,
      color: meta.color,
    };
  }
  const dir = dx > 0 ? "east" : "west";
  const meta = DIRECTION_META[dir];
  return {
    name: meta.title,
    subtitle: `${dir.toUpperCase()} · ${meta.subjectLabel}`,
    color: meta.color,
  };
}

export class OpenWorldEngine {
  private heroX = SPAWN_X;
  private heroY = SPAWN_Y;
  private hearts = 5;
  private readonly maxHearts = 5;
  private wood = 0;
  private stone = 0;
  private treesPulled = 0;
  private rocksCleared = 0;

  private resources: ResourceNodeData[] = createInitialResources();
  private shrines: ShrineNodeData[] = createInitialShrines();
  private monsters: MonsterNodeData[] = createInitialMonsters();

  private nearestPrompt: string | null = null;
  private encounter: ActiveEncounter | null = null;
  private lastMessage =
    "Explore N/E/S/W! Pull trees, break rocks, clear [?] shrines, and follow the compass to each monster.";
  private fxEvent: WorldFxEvent | null = null;
  private fxSeq = 0;
  private seedCounter = 101;
  private readonly listeners = new Set<() => void>();
  private snapshot: OpenWorldSnapshot;

  constructor() {
    this.snapshot = this.buildSnapshot();
  }

  public subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  public getState = (): OpenWorldSnapshot => this.snapshot;

  public getResources(): readonly ResourceNodeData[] {
    return this.resources;
  }

  public getShrines(): readonly ShrineNodeData[] {
    return this.shrines;
  }

  public getMonsters(): readonly MonsterNodeData[] {
    return this.monsters;
  }

  private emit(): void {
    this.snapshot = this.buildSnapshot();
    for (const fn of [...this.listeners]) {
      fn();
    }
  }

  private pushFx(
    kind: WorldFxEvent["kind"],
    x: number,
    y: number,
    text: string,
    color: string
  ): void {
    this.fxSeq += 1;
    this.fxEvent = { seq: this.fxSeq, kind, x, y, text, color };
  }

  private buildSnapshot(): OpenWorldSnapshot {
    const compass = computeCompassReadings(this.heroX, this.heroY, this.monsters);
    const nearestMonster = compass.find((c) => !c.defeated) ?? null;
    const shrinesCleared = this.shrines.filter((s) => s.cleared).length;
    const monstersDefeated = this.monsters.filter((m) => m.defeated).length;

    return {
      heroX: this.heroX,
      heroY: this.heroY,
      currentZone: resolveCurrentZone(this.heroX, this.heroY),
      hearts: this.hearts,
      maxHearts: this.maxHearts,
      wood: this.wood,
      stone: this.stone,
      shrinesCleared,
      totalShrines: this.shrines.length,
      monstersDefeated,
      totalMonsters: this.monsters.length,
      treesPulled: this.treesPulled,
      rocksCleared: this.rocksCleared,
      nearestPrompt: this.nearestPrompt,
      compass,
      nearestMonster,
      encounter: this.encounter,
      lastMessage: this.lastMessage,
      fxEvent: this.fxEvent,
      victory: monstersDefeated >= this.monsters.length,
    };
  }

  public updateHeroPosition(x: number, y: number, nearestPrompt: string | null): void {
    const changed =
      Math.abs(this.heroX - x) > 0.5 ||
      Math.abs(this.heroY - y) > 0.5 ||
      this.nearestPrompt !== nearestPrompt;
    if (!changed) return;
    this.heroX = x;
    this.heroY = y;
    this.nearestPrompt = nearestPrompt;
    this.emit();
  }

  private nextQuestion(subject: RunSubject, difficulty: "easy" | "hard") {
    this.seedCounter += 37;
    return createQuestionFactory(subject, this.seedCounter).next(difficulty);
  }

  public interactResource(id: string): {
    harvested: boolean;
    openedQuestion: boolean;
  } {
    if (this.encounter) return { harvested: false, openedQuestion: false };
    const node = this.resources.find((r) => r.id === id);
    if (!node || node.harvested) return { harvested: false, openedQuestion: false };

    node.harvested = true;
    if (node.kind === "tree") {
      this.treesPulled += 1;
      this.wood += 2;
      questSfx.jump();
      this.pushFx("tree", node.x, node.y, "+2 WOOD", "#86efac");
    } else {
      this.rocksCleared += 1;
      this.stone += 2;
      questSfx.blockPop(node.hasQuestion);
      this.pushFx("rock", node.x, node.y, "+2 STONE", "#7dd3fc");
    }

    if (node.hasQuestion) {
      const meta = DIRECTION_META[node.direction];
      this.encounter = {
        sourceKind: node.kind,
        sourceId: node.id,
        direction: node.direction,
        title: `${node.label} Discovery!`,
        subtitle: `${meta.title} (${meta.subjectLabel}) · Bonus Loot Question`,
        question: this.nextQuestion(meta.subject, "easy"),
      };
      this.lastMessage = `You ${node.kind === "tree" ? "uprooted" : "shattered"} ${node.label} and found a hidden lore riddle!`;
      this.emit();
      return { harvested: true, openedQuestion: true };
    }

    this.lastMessage =
      node.kind === "tree"
        ? `Pulled up ${node.label}! (+2 Wood)`
        : `Cleared ${node.label}! (+2 Stone)`;
    this.emit();
    return { harvested: true, openedQuestion: false };
  }

  public openShrine(id: string): boolean {
    if (this.encounter) return false;
    const shrine = this.shrines.find((s) => s.id === id);
    if (!shrine || shrine.cleared) return false;

    const meta = DIRECTION_META[shrine.direction];
    questSfx.blockPop(false);
    this.encounter = {
      sourceKind: "shrine",
      sourceId: shrine.id,
      direction: shrine.direction,
      title: shrine.label,
      subtitle: `${shrine.direction.toUpperCase()} · ${meta.title} (${shrine.subject.toUpperCase()})`,
      question: this.nextQuestion(shrine.subject, "easy"),
    };
    this.lastMessage = `Awakening ${shrine.label} in the ${shrine.direction}...`;
    this.emit();
    return true;
  }

  public openMonster(id: string): boolean {
    if (this.encounter) return false;
    const monster = this.monsters.find((m) => m.id === id);
    if (!monster || monster.defeated) return false;

    const meta = DIRECTION_META[monster.direction];
    questSfx.bossRoar();
    this.encounter = {
      sourceKind: "monster",
      sourceId: monster.id,
      direction: monster.direction,
      title: `Battle: ${monster.boss.name}`,
      subtitle: `${monster.direction.toUpperCase()} · ${meta.title} · HP ${monster.hp}/${monster.maxHp}`,
      question: this.nextQuestion(monster.subject, monster.hp <= 25 ? "hard" : "easy"),
      monsterId: monster.id,
    };
    this.lastMessage = `Engaged ${monster.boss.name} in the ${monster.direction}!`;
    this.emit();
    return true;
  }

  public answerEncounter(selectedIndex: number): {
    correct: boolean;
    monsterDefeated: boolean;
    continueMonster: boolean;
  } {
    const active = this.encounter;
    if (!active) {
      return { correct: false, monsterDefeated: false, continueMonster: false };
    }

    const correct = selectedIndex === active.question.correctIndex;

    if (active.sourceKind === "tree" || active.sourceKind === "rock") {
      if (correct) {
        questSfx.heal();
        if (active.sourceKind === "tree") this.wood += 3;
        else this.stone += 3;
        this.hearts = Math.min(this.maxHearts, this.hearts + 1);
        this.lastMessage = `Correct! Bonus +3 ${
          active.sourceKind === "tree" ? "Wood" : "Stone"
        } and +1 Heart restored.`;
      } else {
        questSfx.wrongCounter();
        this.lastMessage = `Not quite! ${active.question.explanation}`;
      }
      this.encounter = null;
      this.emit();
      return { correct, monsterDefeated: false, continueMonster: false };
    }

    if (active.sourceKind === "shrine") {
      const shrine = this.shrines.find((s) => s.id === active.sourceId);
      if (correct && shrine) {
        shrine.cleared = true;
        this.hearts = Math.min(this.maxHearts, this.hearts + 1);
        questSfx.questChime();
        this.pushFx("shrine", shrine.x, shrine.y, "SHRINE AWAKENED!", "#fde047");
        this.lastMessage = `${shrine.label} cleared! +1 Heart & ${shrine.direction.toUpperCase()} monster weakened.`;
      } else {
        questSfx.wrongCounter();
        this.lastMessage = `Shrine stays sealed: ${active.question.explanation}`;
      }
      this.encounter = null;
      this.emit();
      return { correct, monsterDefeated: false, continueMonster: false };
    }

    // Monster encounter
    const monster = this.monsters.find((m) => m.id === active.monsterId);
    if (!monster) {
      this.encounter = null;
      this.emit();
      return { correct: false, monsterDefeated: false, continueMonster: false };
    }

    if (correct) {
      const dirShrinesCleared = this.shrines.filter(
        (s) => s.direction === monster.direction && s.cleared
      ).length;
      const damage = 20 + dirShrinesCleared * 5;
      monster.hp = Math.max(0, monster.hp - damage);
      questSfx.hitVillain(dirShrinesCleared > 0);

      if (monster.hp <= 0) {
        monster.defeated = true;
        this.encounter = null;
        questSfx.bossDefeat();
        this.pushFx("defeat", monster.x, monster.y, `★ ${monster.boss.name} DEFEATED!`, "#fde047");
        this.lastMessage = `★ ${monster.boss.name} defeated in the ${monster.direction.toUpperCase()}!`;
        this.emit();
        return { correct: true, monsterDefeated: true, continueMonster: false };
      }

      this.pushFx("hit", monster.x, monster.y, `-${damage} HP`, "#fb923c");

      // Queue next combat question
      const meta = DIRECTION_META[monster.direction];
      this.encounter = {
        ...active,
        subtitle: `${monster.direction.toUpperCase()} · ${meta.title} · HP ${monster.hp}/${monster.maxHp}`,
        question: this.nextQuestion(monster.subject, monster.hp <= 25 ? "hard" : "easy"),
      };
      this.lastMessage = `Direct hit! -${damage} HP to ${monster.boss.name} (${monster.hp}/${monster.maxHp} left).`;
      this.emit();
      return { correct: true, monsterDefeated: false, continueMonster: true };
    }

    // Wrong answer vs monster
    this.hearts = Math.max(0, this.hearts - 1);
    questSfx.heroHurt();
    this.pushFx("hurt", this.heroX, this.heroY, "-1 HEART", "#f87171");

    if (this.hearts <= 0) {
      this.hearts = this.maxHearts;
      this.heroX = SPAWN_X;
      this.heroY = SPAWN_Y;
      this.encounter = null;
      this.lastMessage =
        "Out of hearts! Returned to Sanctuary Camp with full health.";
      this.emit();
      return { correct: false, monsterDefeated: false, continueMonster: false };
    }

    const meta = DIRECTION_META[monster.direction];
    this.encounter = {
      ...active,
      subtitle: `${monster.direction.toUpperCase()} · ${meta.title} · HP ${monster.hp}/${monster.maxHp}`,
      question: this.nextQuestion(monster.subject, "easy"),
    };
    this.lastMessage = `Missed! ${active.question.explanation}`;
    this.emit();
    return { correct: false, monsterDefeated: false, continueMonster: true };
  }

  public closeEncounter(): void {
    if (!this.encounter) return;
    this.encounter = null;
    this.emit();
  }

  public reset(): void {
    this.heroX = SPAWN_X;
    this.heroY = SPAWN_Y;
    this.hearts = this.maxHearts;
    this.wood = 0;
    this.stone = 0;
    this.treesPulled = 0;
    this.rocksCleared = 0;
    this.resources = createInitialResources();
    this.shrines = createInitialShrines();
    this.monsters = createInitialMonsters();
    this.nearestPrompt = null;
    this.encounter = null;
    this.lastMessage =
      "New expedition started! Explore N/E/S/W, gather trees & rocks, clear shrines, and defeat all 4 monsters.";
    this.emit();
  }
}

export function directionBadgeColor(dir: OpenWorldDirection): string {
  return DIRECTION_META[dir].color;
}
