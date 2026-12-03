import {
  createQuestionFactory,
  detectRunSubject,
  type GeneratedRunQuestion,
  type RunDifficulty,
} from "./questions";

export type { RunDifficulty } from "./questions";

export const EASY_HIT_DAMAGE = 15;
export const SPECIAL_HIT_DAMAGE = 40;
export const SPECIAL_CHARGE_REQUIRED = 2;
export const DEFAULT_BOSS_HP = 100;
export const DEFAULT_HEARTS = 3;

export const SPECIAL_MOVE_NAMES: Record<string, string> = {
  swordsman: "Crystal Slash",
  mage: "Arcane Nova",
  archer: "Rain of Arrows",
  healer: "Radiant Beam",
  scholar: "Tome of Knowledge",
};

export type RunStatus = "ready" | "running" | "question" | "won" | "lost";

/** Question shape exposed to the UI; the answer key stays inside the engine. */
export interface PublicRunQuestion {
  id: string;
  prompt: string;
  options: string[];
  difficulty: RunDifficulty;
  topic: string;
}

export type RunEventType = "strike" | "special" | "miss" | "obstacle";

export interface RunEvent {
  seq: number;
  type: RunEventType;
  damage: number;
  healed?: number;
  message: string;
  explanation?: string;
}

export interface RunState {
  status: RunStatus;
  bossHp: number;
  bossMaxHp: number;
  hearts: number;
  maxHearts: number;
  streak: number;
  bestStreak: number;
  gatesCleared: number;
  correctAnswers: number;
  wrongAnswers: number;
  specialsUsed: number;
  specialCharge: number;
  specialChargeMax: number;
  pendingQuestion: PublicRunQuestion | null;
  lastEvent: RunEvent | null;
  resetSeq: number;
}

export interface QuestRunEngineOptions {
  subjectName: string;
  characterSlug: string;
  seed?: number;
  bossMaxHp?: number;
  maxHearts?: number;
}

type Listener = () => void;

/**
 * Pure game-rules engine for the Quest Run practice mode.
 * It owns hearts, boss HP and question flow; Phaser only renders what it reports.
 */
export class QuestRunEngine {
  private readonly factory: ReturnType<typeof createQuestionFactory>;
  private readonly bossMaxHp: number;
  private readonly maxHearts: number;
  private readonly specialName: string;
  private readonly listeners = new Set<Listener>();
  private pendingKey: GeneratedRunQuestion | null = null;
  private eventSeq = 0;
  private state: RunState;

  constructor(options: QuestRunEngineOptions) {
    this.factory = createQuestionFactory(
      detectRunSubject(options.subjectName),
      options.seed
    );
    this.bossMaxHp = options.bossMaxHp ?? DEFAULT_BOSS_HP;
    this.maxHearts = options.maxHearts ?? DEFAULT_HEARTS;
    this.specialName =
      SPECIAL_MOVE_NAMES[options.characterSlug] ?? "Special Strike";
    this.state = this.freshState(0);
  }

  private freshState(resetSeq: number): RunState {
    return {
      status: "ready",
      bossHp: this.bossMaxHp,
      bossMaxHp: this.bossMaxHp,
      hearts: this.maxHearts,
      maxHearts: this.maxHearts,
      streak: 0,
      bestStreak: 0,
      gatesCleared: 0,
      correctAnswers: 0,
      wrongAnswers: 0,
      specialsUsed: 0,
      specialCharge: 0,
      specialChargeMax: SPECIAL_CHARGE_REQUIRED,
      pendingQuestion: null,
      lastEvent: null,
      resetSeq,
    };
  }

  readonly getState = (): RunState => this.state;

  readonly subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  private commit(next: RunState): void {
    this.state = next;
    for (const listener of [...this.listeners]) listener();
  }

  private makeEvent(
    type: RunEventType,
    damage: number,
    message: string,
    explanation?: string,
    healed = 0
  ): RunEvent {
    this.eventSeq += 1;
    return {
      seq: this.eventSeq,
      type,
      damage,
      ...(healed > 0 ? { healed } : {}),
      message,
      explanation,
    };
  }

  start(): void {
    if (this.state.status !== "ready") return;
    this.commit({ ...this.state, status: "running" });
  }

  reset(): void {
    this.pendingKey = null;
    this.commit(this.freshState(this.state.resetSeq + 1));
  }

  /** Called by the scene when the hero flies through a question gate. */
  openGate(difficulty: RunDifficulty): PublicRunQuestion | null {
    if (this.state.status !== "running") return null;
    const generated = this.factory.next(difficulty);
    this.pendingKey = generated;
    const pending: PublicRunQuestion = {
      id: generated.id,
      prompt: generated.prompt,
      options: generated.options,
      difficulty: generated.difficulty,
      topic: generated.topic,
    };
    this.commit({ ...this.state, status: "question", pendingQuestion: pending });
    return pending;
  }

  /** Triggered when the student activates a charged Special Move challenge. */
  triggerChargedSpecial(): PublicRunQuestion | null {
    if (
      this.state.status !== "running" ||
      this.state.specialCharge < this.state.specialChargeMax
    ) {
      return null;
    }
    return this.openGate("hard");
  }

  answer(optionIndex: number): RunEvent | null {
    const key = this.pendingKey;
    if (
      this.state.status !== "question" ||
      !key ||
      !Number.isInteger(optionIndex) ||
      optionIndex < 0 ||
      optionIndex >= key.options.length
    ) {
      return null;
    }

    this.pendingKey = null;
    const correct = optionIndex === key.correctIndex;
    const base = { ...this.state, pendingQuestion: null };

    if (correct) {
      const isSpecial = key.difficulty === "hard";
      const damage = isSpecial ? SPECIAL_HIT_DAMAGE : EASY_HIT_DAMAGE;
      const bossHp = Math.max(0, base.bossHp - damage);
      const streak = base.streak + 1;
      const shouldHeal =
        base.hearts < base.maxHearts && (isSpecial || streak >= 2);
      const healed = shouldHeal ? 1 : 0;
      const hearts = Math.min(base.maxHearts, base.hearts + healed);
      const event = this.makeEvent(
        isSpecial ? "special" : "strike",
        damage,
        isSpecial ? `${this.specialName}!` : "Direct hit!",
        key.explanation,
        healed
      );
      const nextCharge = isSpecial
        ? 0
        : Math.min(base.specialChargeMax, base.specialCharge + 1);
      this.commit({
        ...base,
        status: bossHp === 0 ? "won" : "running",
        bossHp,
        hearts,
        streak,
        bestStreak: Math.max(base.bestStreak, streak),
        gatesCleared: base.gatesCleared + 1,
        correctAnswers: base.correctAnswers + 1,
        specialsUsed: base.specialsUsed + (isSpecial ? 1 : 0),
        specialCharge: nextCharge,
        lastEvent: event,
      });
      return event;
    }

    const hearts = Math.max(0, base.hearts - 1);
    const event = this.makeEvent(
      "miss",
      0,
      `Not quite. The answer was ${key.options[key.correctIndex]}.`,
      key.explanation
    );
    this.commit({
      ...base,
      status: hearts === 0 ? "lost" : "running",
      hearts,
      streak: 0,
      gatesCleared: base.gatesCleared + 1,
      wrongAnswers: base.wrongAnswers + 1,
      lastEvent: event,
    });
    return event;
  }

  /** Hero touched a pillar or the ground while running. */
  hitObstacle(): RunEvent | null {
    if (this.state.status !== "running") return null;
    const hearts = Math.max(0, this.state.hearts - 1);
    const event = this.makeEvent("obstacle", 0, "Ouch! Watch the pillars.");
    this.commit({
      ...this.state,
      status: hearts === 0 ? "lost" : "running",
      hearts,
      streak: 0,
      lastEvent: event,
    });
    return event;
  }

  getSpecialName(): string {
    return this.specialName;
  }
}
