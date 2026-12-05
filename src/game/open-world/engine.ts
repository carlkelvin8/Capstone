import { createQuestionFactory, type RunSubject } from "@/game/quest-run/questions";
import { questSfx } from "@/game/audio/sound-effects";
import {
  CHAPTER_ORDER,
  computeCompassReadings,
  computeQuestTarget,
  createInitialGoblins,
  createInitialMonsters,
  createInitialResources,
  createInitialShrines,
  DIRECTION_META,
  QUARRY_BRIDGE,
  SPAWN_X,
  SPAWN_Y,
} from "./world-data";
import type {
  ActiveEncounter,
  ChapterProgress,
  GoblinNodeData,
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
      subtitle: "Central Hub · Follow the Quest Arrow",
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
  private correctAnswers = 0;
  private correctStreak = 0;
  private activeDirection: OpenWorldDirection = "north";

  private resources: ResourceNodeData[] = createInitialResources();
  private shrines: ShrineNodeData[] = createInitialShrines();
  private goblins: GoblinNodeData[] = createInitialGoblins();
  private monsters: MonsterNodeData[] = createInitialMonsters();

  private nearestPrompt: string | null = null;
  private encounter: ActiveEncounter | null = null;
  private lastMessage =
    "The camp lantern is fading. Animonia is losing its memories. Follow its light into the Pines; every discovery can bring a piece of the world back.";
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

  public getGoblins(): readonly GoblinNodeData[] {
    return this.goblins;
  }

  public getMonsters(): readonly MonsterNodeData[] {
    return this.monsters;
  }

  public getAttackDamage(direction?: OpenWorldDirection): number {
    const dirShrinesCleared = direction
      ? this.shrines.filter((s) => s.direction === direction && s.cleared).length
      : 0;
    return 25 + this.correctStreak * 5 + dirShrinesCleared * 5;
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

  private resolveActiveDirection(): OpenWorldDirection {
    const currentBoss = this.monsters.find(
      (m) => m.direction === this.activeDirection
    );
    if (currentBoss && !currentBoss.defeated) {
      return this.activeDirection;
    }
    const nextDir = CHAPTER_ORDER.find((dir) => {
      const m = this.monsters.find((mon) => mon.direction === dir);
      return m && !m.defeated;
    });
    if (nextDir) {
      this.activeDirection = nextDir;
    }
    return this.activeDirection;
  }

  private buildChapterProgress(dir: OpenWorldDirection): ChapterProgress {
    const meta = DIRECTION_META[dir];
    const dirGoblins = this.goblins.filter((g) => g.direction === dir);
    const goblinsDefeated = dirGoblins.filter((g) => g.defeated).length;
    const boss = this.monsters.find((m) => m.direction === dir)!;

    let storylineText = meta.chapterOpening;
    if (boss.defeated) {
      storylineText = `${boss.boss.name} remembers its promise. The seal over ${meta.title} is broken; its people can learn and rebuild again.`;
    } else if (goblinsDefeated >= dirGoblins.length) {
      storylineText = `All 9 Goblins defeated! Step 10/10: ${boss.storyIntro}`;
    } else {
      const nextGoblin = dirGoblins
        .filter((g) => !g.defeated)
        .sort((a, b) => a.stepIndex - b.stepIndex)[0];
      if (nextGoblin) {
        storylineText = `Quest ${nextGoblin.stepIndex}/10 · ${nextGoblin.storyBeat}`;
      }
    }

    return {
      direction: dir,
      title: meta.chapterTitle,
      subjectLabel: meta.subjectLabel,
      color: meta.color,
      bossName: boss.boss.name,
      bossId: boss.id,
      goblinsDefeated,
      totalGoblins: dirGoblins.length,
      bossDefeated: boss.defeated,
      storylineText,
    };
  }

  private buildSnapshot(): OpenWorldSnapshot {
    const activeDir = this.resolveActiveDirection();
    const compass = computeCompassReadings(this.heroX, this.heroY, this.monsters);
    const nearestMonster = compass.find((c) => !c.defeated) ?? null;
    const shrinesCleared = this.shrines.filter((s) => s.cleared).length;
    const goblinsDefeated = this.goblins.filter((g) => g.defeated).length;
    const monstersDefeated = this.monsters.filter((m) => m.defeated).length;
    const chapters = CHAPTER_ORDER.map((dir) => this.buildChapterProgress(dir));
    const activeChapter =
      chapters.find((c) => c.direction === activeDir) ?? chapters[0]!;
    const questTarget = computeQuestTarget(
      this.heroX,
      this.heroY,
      this.goblins,
      this.monsters,
      activeDir
    );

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
      treesPulled: this.treesPulled,
      rocksCleared: this.rocksCleared,
      goblinsDefeated,
      totalGoblins: this.goblins.length,
      monstersDefeated,
      totalMonsters: this.monsters.length,
      correctAnswers: this.correctAnswers,
      correctStreak: this.correctStreak,
      attackDamage: this.getAttackDamage(activeDir),
      activeChapter,
      chapters,
      questTarget,
      nearestPrompt: this.nearestPrompt,
      compass,
      nearestMonster,
      encounter: this.encounter,
      lastMessage: this.lastMessage,
      fxEvent: this.fxEvent,
      victory: monstersDefeated >= this.monsters.length,
    };
  }

  public selectChapter(direction: OpenWorldDirection): void {
    const boss = this.monsters.find((m) => m.direction === direction);
    if (!boss || boss.defeated) return;
    this.activeDirection = direction;
    const meta = DIRECTION_META[direction];
    this.lastMessage = `Quest switched to ${meta.chapterTitle}. Follow the golden arrow!`;
    this.emit();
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

  public openGoblin(id: string): boolean {
    if (this.encounter) return false;
    const goblin = this.goblins.find((g) => g.id === id);
    if (!goblin || goblin.defeated) return false;

    this.activeDirection = goblin.direction;
    const meta = DIRECTION_META[goblin.direction];
    questSfx.blockPop(false);
    this.encounter = {
      sourceKind: "goblin",
      sourceId: goblin.id,
      direction: goblin.direction,
      title: `Goblin Ambush · Question ${goblin.stepIndex}/10`,
      subtitle: `${meta.chapterTitle} · ${goblin.name} · Power: ${this.getAttackDamage(goblin.direction)} DMG`,
      storyBeat: goblin.storyBeat,
      question: this.nextQuestion(goblin.subject, "easy"),
      goblinId: goblin.id,
      currentDamage: this.getAttackDamage(goblin.direction),
    };
    this.lastMessage = `${goblin.name} guards a memory seal. Use what you know to loosen its hold on Animonia.`;
    this.emit();
    return true;
  }

  public openMonster(id: string): boolean {
    if (this.encounter) return false;
    const monster = this.monsters.find((m) => m.id === id);
    if (!monster || monster.defeated) return false;

    if (monster.direction === "east") {
      const restored = this.goblins.filter((goblin) => goblin.direction === "east" && goblin.defeated).length;
      if (restored < QUARRY_BRIDGE.stones || this.heroX < QUARRY_BRIDGE.endX) {
        this.lastMessage = restored < QUARRY_BRIDGE.stones
          ? `Restore the Quarry bridge before challenging the guardian (${restored}/${QUARRY_BRIDGE.stones} stones).`
          : "Cross the restored Quarry bridge to challenge the Knowledge Golem.";
        this.emit();
        return false;
      }
    }

    this.activeDirection = monster.direction;
    const meta = DIRECTION_META[monster.direction];
    const dmg = this.getAttackDamage(monster.direction);
    questSfx.bossRoar();
    this.encounter = {
      sourceKind: "monster",
      sourceId: monster.id,
      direction: monster.direction,
      title: `Boss Battle (10/10): ${monster.boss.name}`,
      subtitle: `${meta.chapterTitle} · Boss HP ${monster.hp}/${monster.maxHp} · Your Strike: ${dmg} DMG`,
      storyBeat: monster.storyIntro,
      question: this.nextQuestion(monster.subject, monster.hp <= 30 ? "hard" : "easy"),
      monsterId: monster.id,
      bossHp: monster.hp,
      bossMaxHp: monster.maxHp,
      currentDamage: dmg,
    };
    this.lastMessage = `Boss Fight! ${monster.boss.name} appears (${dmg} DMG per correct answer)!`;
    this.emit();
    return true;
  }

  public challengeBossNow(direction?: OpenWorldDirection): boolean {
    const dir = direction ?? this.resolveActiveDirection();
    const monster = this.monsters.find((m) => m.direction === dir && !m.defeated);
    if (!monster) return false;
    return this.openMonster(monster.id);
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
        this.correctAnswers += 1;
        this.correctStreak += 1;
        questSfx.heal();
        if (active.sourceKind === "tree") this.wood += 3;
        else this.stone += 3;
        this.hearts = Math.min(this.maxHearts, this.hearts + 1);
        this.lastMessage = `Correct! +3 ${
          active.sourceKind === "tree" ? "Wood" : "Stone"
        }, +1 Heart, and Attack Power +5 (now ${this.getAttackDamage(active.direction)} DMG)!`;
      } else {
        this.correctStreak = 0;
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
        this.correctAnswers += 1;
        this.correctStreak += 1;
        this.hearts = Math.min(this.maxHearts, this.hearts + 1);
        questSfx.questChime();
        this.pushFx("shrine", shrine.x, shrine.y, "SHRINE AWAKENED!", "#fde047");
        this.lastMessage = `${shrine.label} cleared! +1 Heart & Attack Power boosted to ${this.getAttackDamage(shrine.direction)} DMG.`;
      } else {
        this.correctStreak = 0;
        questSfx.wrongCounter();
        this.lastMessage = `Shrine stays sealed: ${active.question.explanation}`;
      }
      this.encounter = null;
      this.emit();
      return { correct, monsterDefeated: false, continueMonster: false };
    }

    if (active.sourceKind === "goblin") {
      const goblin = this.goblins.find((g) => g.id === active.goblinId);
      if (!goblin) {
        this.encounter = null;
        this.emit();
        return { correct: false, monsterDefeated: false, continueMonster: false };
      }

      if (correct) {
        goblin.defeated = true;
        this.correctAnswers += 1;
        this.correctStreak += 1;
        this.encounter = null;
        const newDmg = this.getAttackDamage(goblin.direction);
        questSfx.hitVillain(true);
        this.pushFx(
          "goblin",
          goblin.x,
          goblin.y,
          `SEAL RESTORED! (${newDmg} DMG)`,
          "#86efac"
        );
        const remainingInChapter = this.goblins.filter(
          (g) => g.direction === goblin.direction && !g.defeated
        ).length;
        this.lastMessage =
          remainingInChapter === 0
            ? `The ninth memory returns. The guardian is ready to hear you. Follow the lantern to its trial (${newDmg} DMG).`
            : `A memory returns to Animonia. ${active.question.explanation} Your lantern grows stronger (${newDmg} DMG).`;
        if (goblin.direction === "east") {
          const restored = 9 - remainingInChapter;
          this.lastMessage = remainingInChapter === 0
            ? "Quarry bridge restored (9/9). Cross the ravine to reach the Knowledge Golem."
            : `Quarry bridge: ${restored}/9 stones restored. ${active.question.explanation}`;
        }
        this.emit();
        return { correct: true, monsterDefeated: false, continueMonster: false };
      }

      // Wrong answer vs goblin
      this.correctStreak = 0;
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

      this.encounter = {
        ...active,
        subtitle: `${DIRECTION_META[goblin.direction].chapterTitle} · ${goblin.name} · Power: ${this.getAttackDamage(goblin.direction)} DMG`,
        currentDamage: this.getAttackDamage(goblin.direction),
      };
      this.lastMessage = `The lantern flickers, but stays with you. ${active.question.explanation} Use this clue in your next attempt.`;
      this.emit();
      return { correct: false, monsterDefeated: false, continueMonster: true };
    }

    // Monster (Boss) encounter
    const monster = this.monsters.find((m) => m.id === active.monsterId);
    if (!monster) {
      this.encounter = null;
      this.emit();
      return { correct: false, monsterDefeated: false, continueMonster: false };
    }

    if (correct) {
      this.correctAnswers += 1;
      this.correctStreak += 1;
      const damage = this.getAttackDamage(monster.direction);
      monster.hp = Math.max(0, monster.hp - damage);
      questSfx.hitVillain(damage >= 35);

      if (monster.hp <= 0) {
        monster.defeated = true;
        this.encounter = null;
        questSfx.bossDefeat();
        this.pushFx(
          "defeat",
          monster.x,
          monster.y,
          `★ ${monster.boss.name} DEFEATED!`,
          "#fde047"
        );
        const nextDir = this.resolveActiveDirection();
        const allCleared = this.monsters.every((m) => m.defeated);
        this.lastMessage = allCleared
          ? `The Sentinel lowers its shield. The Hush dissolves as voices return across Animonia. At camp, the courier hangs her brother’s letter beside the lantern: “Keep the light on.” The guardians will protect questions now. Your expedition ends; the world’s next story begins with what you ask tomorrow.`
          : `${monster.boss.name} is freed from the seal. A recovered memory points toward ${DIRECTION_META[nextDir].title}. The lantern carries your discoveries onward.`;
        this.emit();
        return { correct: true, monsterDefeated: true, continueMonster: false };
      }

      this.pushFx("hit", monster.x, monster.y, `-${damage} HP`, "#fb923c");

      // Queue next combat question
      const meta = DIRECTION_META[monster.direction];
      const nextDmg = this.getAttackDamage(monster.direction);
      this.encounter = {
        ...active,
        subtitle: `${meta.chapterTitle} · Boss HP ${monster.hp}/${monster.maxHp} · Your Strike: ${nextDmg} DMG`,
        question: this.nextQuestion(monster.subject, monster.hp <= 30 ? "hard" : "easy"),
        bossHp: monster.hp,
        bossMaxHp: monster.maxHp,
        currentDamage: nextDmg,
      };
      this.lastMessage = `Direct hit! -${damage} HP to ${monster.boss.name} (${monster.hp}/${monster.maxHp} left). Next strike: ${nextDmg} DMG!`;
      this.emit();
      return { correct: true, monsterDefeated: false, continueMonster: true };
    }

    // Wrong answer vs boss
    this.correctStreak = 0;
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
    const nextDmg = this.getAttackDamage(monster.direction);
    this.encounter = {
      ...active,
      subtitle: `${meta.chapterTitle} · Boss HP ${monster.hp}/${monster.maxHp} · Your Strike: ${nextDmg} DMG`,
      bossHp: monster.hp,
      bossMaxHp: monster.maxHp,
      currentDamage: nextDmg,
    };
    this.lastMessage = `The guardian pauses to let you reconsider. ${active.question.explanation} A mistake can show the next step.`;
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
    this.correctAnswers = 0;
    this.correctStreak = 0;
    this.activeDirection = "north";
    this.resources = createInitialResources();
    this.shrines = createInitialShrines();
    this.goblins = createInitialGoblins();
    this.monsters = createInitialMonsters();
    this.nearestPrompt = null;
    this.encounter = null;
    this.lastMessage =
      "The lantern calls again. Animonia’s memories are waiting beyond camp. Follow the golden light and discover why its guardians closed the world.";
    this.emit();
  }
}

export function directionBadgeColor(dir: OpenWorldDirection): string {
  return DIRECTION_META[dir].color;
}
