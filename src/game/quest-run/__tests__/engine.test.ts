import { describe, expect, it } from "vitest";
import { QuestSoundEffects } from "../../audio/sound-effects";
import {
  EASY_HIT_DAMAGE,
  QuestRunEngine,
  SPECIAL_HIT_DAMAGE,
} from "../engine";
import { createQuestionFactory, detectRunSubject } from "../questions";

function makeEngine(subject = "Mathematics", seed = 7) {
  return new QuestRunEngine({
    subjectName: subject,
    characterSlug: "mage",
    seed,
  });
}

function correctIndexFor(prompt: string, options: string[]): number {
  const match = /^(\d+) ([+−×]) (\d+) = \?$/.exec(prompt);
  if (!match) throw new Error(`Unexpected prompt: ${prompt}`);
  const a = Number(match[1]);
  const b = Number(match[3]);
  const value = match[2] === "+" ? a + b : match[2] === "×" ? a * b : a - b;
  return options.indexOf(String(value));
}

describe("quest run question generation", () => {
  it("detects subjects from world names", () => {
    expect(detectRunSubject("Mathematics")).toBe("math");
    expect(detectRunSubject("Science")).toBe("science");
    expect(detectRunSubject("English")).toBe("english");
    expect(detectRunSubject("Something else")).toBe("math");
  });

  it("generates valid easy and hard questions for every subject", () => {
    for (const subject of ["math", "science", "english"] as const) {
      const factory = createQuestionFactory(subject, 42);
      for (let i = 0; i < 40; i += 1) {
        for (const difficulty of ["easy", "hard"] as const) {
          const q = factory.next(difficulty);
          expect(q.options).toHaveLength(4);
          expect(new Set(q.options).size).toBe(4);
          expect(q.correctIndex).toBeGreaterThanOrEqual(0);
          expect(q.correctIndex).toBeLessThan(4);
          expect(q.difficulty).toBe(difficulty);
          if (subject === "math") {
            expect(correctIndexFor(q.prompt, q.options)).toBe(q.correctIndex);
          }
        }
      }
    }
  });

  it("keeps easy math to single-digit addition like 1 + 1", () => {
    const factory = createQuestionFactory("math", 3);
    for (let i = 0; i < 30; i += 1) {
      const q = factory.next("easy");
      const match = /^(\d) \+ (\d) = \?$/.exec(q.prompt);
      expect(match).not.toBeNull();
    }
  });
});

describe("quest run engine", () => {
  it("starts ready and only runs after start()", () => {
    const engine = makeEngine();
    expect(engine.getState().status).toBe("ready");
    expect(engine.openGate("easy")).toBeNull();
    engine.start();
    expect(engine.getState().status).toBe("running");
  });

  it("does not expose the answer key in public state", () => {
    const engine = makeEngine();
    engine.start();
    const question = engine.openGate("easy");
    expect(question).not.toBeNull();
    expect(JSON.stringify(engine.getState())).not.toContain("correctIndex");
    expect(Object.keys(question!)).not.toContain("correctIndex");
  });

  it("an easy correct answer is one hit of fixed damage", () => {
    const engine = makeEngine();
    engine.start();
    const question = engine.openGate("easy")!;
    const idx = correctIndexFor(question.prompt, question.options);
    const event = engine.answer(idx);
    expect(event?.type).toBe("strike");
    expect(event?.damage).toBe(EASY_HIT_DAMAGE);
    expect(engine.getState().bossHp).toBe(100 - EASY_HIT_DAMAGE);
    expect(engine.getState().status).toBe("running");
  });

  it("a hard correct answer unleashes the special move", () => {
    const engine = makeEngine();
    engine.start();
    const question = engine.openGate("hard")!;
    const idx = correctIndexFor(question.prompt, question.options);
    const event = engine.answer(idx);
    expect(event?.type).toBe("special");
    expect(event?.damage).toBe(SPECIAL_HIT_DAMAGE);
    expect(event?.message).toBe("Arcane Nova!");
    expect(engine.getState().specialsUsed).toBe(1);
  });

  it("a wrong answer costs a heart, resets the streak, and reveals the answer afterwards", () => {
    const engine = makeEngine();
    engine.start();
    const question = engine.openGate("easy")!;
    const right = correctIndexFor(question.prompt, question.options);
    const wrong = right === 0 ? 1 : 0;
    const event = engine.answer(wrong);
    expect(event?.type).toBe("miss");
    expect(event?.message).toContain(question.options[right] as string);
    expect(engine.getState().hearts).toBe(2);
    expect(engine.getState().streak).toBe(0);
  });

  it("ignores invalid or repeated answers", () => {
    const engine = makeEngine();
    engine.start();
    engine.openGate("easy");
    expect(engine.answer(9)).toBeNull();
    expect(engine.answer(-1)).toBeNull();
    expect(engine.answer(1.5)).toBeNull();
    expect(engine.getState().status).toBe("question");
    engine.answer(0);
    expect(engine.answer(0)).toBeNull();
  });

  it("wins when boss HP reaches zero and loses when hearts run out", () => {
    const winner = makeEngine("Mathematics", 11);
    winner.start();
    let guard = 0;
    while (winner.getState().status === "running" && guard < 20) {
      const q = winner.openGate("hard")!;
      winner.answer(correctIndexFor(q.prompt, q.options));
      guard += 1;
    }
    expect(winner.getState().status).toBe("won");
    expect(winner.getState().bossHp).toBe(0);

    const loser = makeEngine();
    loser.start();
    loser.hitObstacle();
    loser.hitObstacle();
    expect(loser.getState().status).toBe("running");
    loser.hitObstacle();
    expect(loser.getState().status).toBe("lost");
    expect(loser.hitObstacle()).toBeNull();
  });

  it("reset restores a fresh run and bumps resetSeq for the scene", () => {
    const engine = makeEngine();
    engine.start();
    engine.hitObstacle();
    const before = engine.getState().resetSeq;
    engine.reset();
    const state = engine.getState();
    expect(state.status).toBe("ready");
    expect(state.hearts).toBe(3);
    expect(state.bossHp).toBe(100);
    expect(state.resetSeq).toBe(before + 1);
  });

  it("charges the Special Move meter after 2 easy hits and triggers a hard special gate", () => {
    const engine = makeEngine();
    engine.start();
    expect(engine.triggerChargedSpecial()).toBeNull();

    for (let i = 0; i < 2; i += 1) {
      const q = engine.openGate("easy")!;
      engine.answer(correctIndexFor(q.prompt, q.options));
    }
    expect(engine.getState().specialCharge).toBe(2);

    const specialQ = engine.triggerChargedSpecial();
    expect(specialQ?.difficulty).toBe("hard");
    engine.answer(correctIndexFor(specialQ!.prompt, specialQ!.options));
    expect(engine.getState().specialCharge).toBe(0);
    expect(engine.getState().specialsUsed).toBe(1);
  });

  it("notifies subscribers and supports unsubscribe", () => {
    const engine = makeEngine();
    let calls = 0;
    const off = engine.subscribe(() => {
      calls += 1;
    });
    engine.start();
    expect(calls).toBe(1);
    off();
    engine.hitObstacle();
    expect(calls).toBe(1);
  });

  it("heals +1 heart when damaged and answering a Special Move or 2-hit streak", () => {
    const engine = makeEngine("Mathematics", 21);
    engine.start();
    engine.hitObstacle();
    expect(engine.getState().hearts).toBe(2);

    const hardQ = engine.openGate("hard")!;
    const evt = engine.answer(correctIndexFor(hardQ.prompt, hardQ.options));
    expect(evt?.healed).toBe(1);
    expect(engine.getState().hearts).toBe(3);
  });

  it("toggles sound effects mute state safely in headless environments", () => {
    window.localStorage.clear();
    const sfx = new QuestSoundEffects();
    expect(sfx.isMuted()).toBe(false);
    expect(() => {
      sfx.jump();
      sfx.blockPop(true);
      sfx.attackLaunch(true);
      sfx.hitVillain(true);
      sfx.heal();
      sfx.wrongCounter();
      sfx.heroHurt();
      sfx.bossDefeat();
      sfx.bossRoar(true);
      sfx.playPressureBeat(3);
      sfx.setPressureLevel(2);
      sfx.stopPressureLoop();
      sfx.gameOver();
      sfx.resetScene();
    }).not.toThrow();

    expect(sfx.toggleMuted()).toBe(true);
    expect(sfx.isMuted()).toBe(true);
    expect(sfx.toggleMuted()).toBe(false);
  });
});
