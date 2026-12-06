import * as Phaser from "phaser";
import { BossAnimationController } from "@/game/animations/BossAnimationController";
import { questSfx } from "@/game/audio/sound-effects";
import { bossForSubject } from "@/game/quest-run/boss-for-subject";
import {
  QuestRunEngine,
  type RunDifficulty,
  type RunEvent,
  type RunState,
} from "@/game/quest-run/engine";
import type { BossCharacterDefinition } from "@/modules/bosses/registry";
import { NpcController } from "../entities/NpcController";
import { PlayerController } from "../entities/PlayerController";
import type { GameEventBus } from "../managers/GameEventBus";
import { GameStateManager } from "../managers/GameStateManager";
import type { TiledMapDefinition } from "../schemas";
import { CameraSystem } from "../systems/CameraSystem";
import { CollisionSystem } from "../systems/CollisionSystem";
import { DialogueSystem } from "../systems/DialogueSystem";
import {
  InteractionSystem,
  type InteractiveAnchor,
} from "../systems/InteractionSystem";
import { TilemapSystem } from "../systems/TilemapSystem";
import type { AuthorizedGameWorldPayload } from "../types";

interface WorldMysteryBlock {
  sprite: Phaser.GameObjects.Image;
  glow: Phaser.GameObjects.Arc;
  glyph: Phaser.GameObjects.Text;
  x: number;
  baseY: number;
  phase: number;
  difficulty: RunDifficulty;
  popped: boolean;
}

const BLOCK_LAYOUT: ReadonlyArray<{
  x: number;
  y: number;
  difficulty: RunDifficulty;
}> = [
  { x: 186, y: 226, difficulty: "easy" },
  { x: 272, y: 178, difficulty: "easy" },
  { x: 370, y: 146, difficulty: "hard" },
  { x: 480, y: 118, difficulty: "easy" },
  { x: 574, y: 144, difficulty: "hard" },
  { x: 656, y: 150, difficulty: "easy" },
];

const BOSS_WORLD_X = 710;
const BOSS_GROUND_Y = 320;
const BOSS_SCALE = 0.72;

function hexToInt(hex: string, fallback = 0x38bdf8): number {
  const parsed = Number.parseInt(hex.replace("#", ""), 16);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export class WorldScene extends Phaser.Scene {
  private playerController?: PlayerController;
  private npcController?: NpcController;
  private collisionSystem?: CollisionSystem;
  private interactionSystem?: InteractionSystem;
  private dialogueSystem?: DialogueSystem;
  private stateManager?: GameStateManager;

  private bossDef!: BossCharacterDefinition;
  private bossSprite?: Phaser.GameObjects.Sprite;
  private bossAura?: Phaser.GameObjects.Arc;
  private bossCtl: BossAnimationController | null = null;
  private bossHpPanel?: Phaser.GameObjects.Rectangle;
  private bossHpLagFill?: Phaser.GameObjects.Rectangle;
  private bossHpFill?: Phaser.GameObjects.Rectangle;
  private bossHpText?: Phaser.GameObjects.Text;
  private runEngine!: QuestRunEngine;
  private mysteryBlocks: WorldMysteryBlock[] = [];
  private questionFrozen = false;
  private lastBossTauntAt = 0;

  private unsubscribers: Array<() => void> = [];
  private isPaused = false;
  private lastCheckpointSampleAt = 0;

  constructor(
    private readonly payload: AuthorizedGameWorldPayload,
    private readonly bus: GameEventBus
  ) {
    super({ key: "WorldScene" });
  }

  create(): void {
    const mapData = this.registry.get("tiledMapData") as
      | TiledMapDefinition
      | undefined;
    if (!mapData) {
      this.bus.emit("world:error", { message: "Tiled map data missing." });
      return;
    }

    this.bossDef = bossForSubject(this.payload.subjectName);
    this.runEngine = new QuestRunEngine({
      subjectName: this.payload.subjectName,
      characterSlug: this.payload.selectedCharacter.slug,
    });
    this.runEngine.start();

    this.ensureWorldBlockTextures();

    const tilemapSystem = new TilemapSystem(mapData);
    this.drawScenery();
    const platforms = tilemapSystem.buildPlatforms(this);
    const entities = tilemapSystem.extractEntities();

    this.physics.world.setBounds(
      0,
      0,
      tilemapSystem.worldWidthPx,
      tilemapSystem.worldHeightPx
    );

    const stateManager = new GameStateManager(this.payload.worldId, this.payload.playerId, {
      playerX: entities.spawn.x,
      playerY: entities.spawn.y,
      activeQuestId: this.payload.quests[0]?.id ?? null,
    });
    this.stateManager = stateManager;
    this.lastCheckpointSampleAt = 0;

    this.interactionSystem = new InteractionSystem(this.bus);
    this.dialogueSystem = new DialogueSystem(
      this.bus,
      this.interactionSystem,
      () => {
        questSfx.questChime();
        this.setPaused(true);
      }
    );

    this.playerController = new PlayerController(
      this,
      entities.spawn.x,
      entities.spawn.y,
      () => this.bus.emit("interact:trigger"),
      this.payload.selectedCharacter
    );

    this.npcController = new NpcController();
    const spawnedNpcs = this.npcController.spawnFromMap(
      this,
      entities.npcs,
      this.payload.quests
    );

    const anchors: InteractiveAnchor[] = spawnedNpcs.map((npc) => ({
      x: npc.sprite.x,
      y: npc.sprite.y,
      target: {
        kind: "npc",
        npcId: npc.id,
        npcName: npc.name,
        quest: npc.quest,
      },
    }));

    for (const portal of entities.portals) {
      this.add.image(portal.x, portal.y, "portal-tile");
      anchors.push({
        x: portal.x,
        y: portal.y,
        target: { kind: "portal", label: "Exit World" },
      });
    }

    this.interactionSystem.setAnchors(anchors);

    this.collisionSystem = new CollisionSystem();
    this.collisionSystem.registerPlatformCollisions(
      this,
      [this.playerController.sprite],
      platforms
    );

    new CameraSystem().configureFollow(
      this,
      this.playerController.sprite,
      tilemapSystem.worldWidthPx,
      tilemapSystem.worldHeightPx
    );

    // Spawn the in-world Kalaban Boss + Mario [?] and [★] Pop-Up Question Blocks
    this.spawnKalabanBoss();
    this.spawnMysteryBlocks();

    const offEngine = this.runEngine.subscribe(() => {
      const next = this.runEngine.getState();
      this.syncBossOverheadBar(next);
      this.syncPressureAudio(next);
      this.bus.emit("world:boss-state", next);
    });
    const offSfx = questSfx.subscribe((muted) => {
      if (!muted) {
        this.syncPressureAudio(this.runEngine.getState());
      }
    });
    this.unsubscribers.push(offEngine, offSfx);

    const resetToSpawn = () => {
      if (!this.playerController) return;
      questSfx.resetScene();
      this.questionFrozen = false;
      this.setPaused(false);

      this.playerController.resetState(entities.spawn.x, entities.spawn.y);
      this.interactionSystem?.update(entities.spawn.x, entities.spawn.y);

      // Reset Kalaban XP, Hearts, Special Charge & respawn all [?] / [★] blocks!
      this.runEngine.reset();
      this.runEngine.start();
      if (this.bossSprite) {
        this.bossSprite
          .setVisible(true)
          .setAlpha(1)
          .setAngle(0)
          .clearTint()
          .setScale(BOSS_SCALE);
        this.bossSprite.setPosition(BOSS_WORLD_X, BOSS_GROUND_Y);
        this.bossCtl?.setFacingLeft(true);
        this.bossCtl?.playState("idle", { force: true });
      }
      this.bossAura?.setVisible(true);
      this.bossHpPanel?.setStrokeStyle(1.5, 0xf43f5e, 0.85);
      this.bossHpLagFill?.setSize(124, 5);
      this.spawnMysteryBlocks();
      this.bus.emit("world:boss-state", this.runEngine.getState());

      const ring = this.add
        .circle(entities.spawn.x, entities.spawn.y - 16, 10, 0x38bdf8, 0)
        .setStrokeStyle(3, 0xfef08a, 0.95)
        .setDepth(15);
      this.tweens.add({
        targets: ring,
        scale: 2.8,
        alpha: 0,
        duration: 360,
        ease: "Cubic.Out",
        onComplete: () => ring.destroy(),
      });

      this.flushPlayerState();
    };

    this.unsubscribers.push(
      this.bus.on("pause:toggle", (paused) => this.setPaused(paused)),
      this.bus.on("scene:reset", resetToSpawn),
      this.bus.on("touch:input", (touch) =>
        this.playerController?.setTouchInput(touch)
      ),
      this.bus.on("world:answer-question", (idx) =>
        this.handlePopUpAnswer(idx)
      ),
      this.bus.on("world:trigger-special", () => {
        if (this.isPaused || this.questionFrozen) return;
        const opened = this.runEngine.triggerChargedSpecial();
        if (opened) {
          questSfx.blockPop(true);
          this.setQuestionFrozen(true);
        }
      })
    );

    if (this.input.keyboard) {
      const escKey = this.input.keyboard.addKey("ESC");
      const rKey = this.input.keyboard.addKey("R");
      const qKey = this.input.keyboard.addKey("Q");
      const onEsc = () => this.bus.emit("pause:toggle", !this.isPaused);
      const onReset = () => {
        if (!this.isPaused) resetToSpawn();
      };
      const onSpecial = () => {
        if (!this.isPaused && !this.questionFrozen) {
          const opened = this.runEngine.triggerChargedSpecial();
          if (opened) {
            questSfx.blockPop(true);
            this.setQuestionFrozen(true);
          }
        }
      };
      escKey.on("down", onEsc);
      rKey.on("down", onReset);
      qKey.on("down", onSpecial);
      this.unsubscribers.push(
        () => escKey.off("down", onEsc),
        () => rKey.off("down", onReset),
        () => qKey.off("down", onSpecial)
      );
    }

    // Restore saved position if available (clamped safely away from boss overlap)
    void stateManager.load().then((saved) => {
      if (saved && this.stateManager === stateManager && this.playerController
        && this.scene.isActive("WorldScene") && Math.abs(this.playerController.sprite.x - entities.spawn.x) < 4) {
        const safeX = Math.min(saved.playerX, 620);
        this.playerController.sprite.setPosition(safeX, saved.playerY);
        stateManager.useBaseline({ ...saved, playerX: safeX, activeQuestId: this.payload.quests[0]?.id ?? null });
      }
    });

    const onHidden = () => {
      if (document.visibilityState === "hidden") this.flushPlayerState();
    };
    const onPageHide = () => this.flushPlayerState();
    document.addEventListener("visibilitychange", onHidden);
    window.addEventListener("pagehide", onPageHide);
    this.unsubscribers.push(
      () => document.removeEventListener("visibilitychange", onHidden),
      () => window.removeEventListener("pagehide", onPageHide),
    );
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.cleanup());
    this.events.once(Phaser.Scenes.Events.DESTROY, () => this.cleanup());

    this.bus.emit("world:boss-state", this.runEngine.getState());
    this.bus.emit("world:ready", { worldId: this.payload.worldId });
    this.syncPressureAudio(this.runEngine.getState());
  }

  update(time: number): void {
    if (
      this.isPaused ||
      this.questionFrozen ||
      !this.playerController ||
      !this.interactionSystem
    ) {
      return;
    }

    this.playerController.update();
    const { x, y } = this.playerController.sprite;
    this.interactionSystem.update(x, y);

    const state = this.runEngine.getState();
    if (state.status === "running" && this.bossSprite) {
      // Keep the Kalaban villain facing the hero and reacting when hero approaches!
      this.bossCtl?.faceTarget(x);
      if (
        Math.abs(x - this.bossSprite.x) < 235 &&
        time - this.lastBossTauntAt > 3400
      ) {
        this.lastBossTauntAt = time;
        this.triggerBossReaction("taunt", "GRRR!");
      }
    }

    // Bob Mario [?] & [★] Question Blocks and check hero bump/touch!
    for (const block of this.mysteryBlocks) {
      if (block.popped) continue;
      const nextY = block.baseY + Math.sin(time * 0.005 + block.phase) * 6;
      block.sprite.y = nextY;
      block.glow.y = nextY;
      block.glyph.y = nextY;

      if (state.status === "running") {
        const heroCenterY = y - 18;
        if (Math.abs(x - block.x) < 30 && Math.abs(heroCenterY - nextY) < 34) {
          this.triggerMysteryBlock(block);
          break;
        }
      }
    }

    if (time - this.lastCheckpointSampleAt >= 1_000) {
      this.lastCheckpointSampleAt = time;
      this.stateManager?.checkpoint({
        playerX: x,
        playerY: y,
        activeQuestId: this.payload.quests[0]?.id ?? null,
      });
    }
  }

  private spawnKalabanBoss(): void {
    // Stone battle pedestal under the Kalaban
    this.add
      .image(BOSS_WORLD_X, BOSS_GROUND_Y - 4, "world-boss-dais")
      .setDepth(3.5);

    const bossColor = hexToInt(this.bossDef.effectColorHex);
    this.bossAura = this.add
      .circle(BOSS_WORLD_X, BOSS_GROUND_Y - 58, 54, bossColor, 0.16)
      .setStrokeStyle(2, bossColor, 0.45)
      .setDepth(3.7);
    this.tweens.add({
      targets: this.bossAura,
      scale: 1.18,
      alpha: 0.34,
      duration: 1100,
      yoyo: true,
      repeat: -1,
      ease: "Sine.InOut",
    });

    const idleKey = `${this.bossDef.slug}-idle`;
    this.bossSprite = this.add
      .sprite(BOSS_WORLD_X, BOSS_GROUND_Y, idleKey)
      .setOrigin(0.5, 0.95)
      .setScale(BOSS_SCALE)
      .setDepth(4);

    this.bossCtl = new BossAnimationController({
      scene: this,
      sprite: this.bossSprite,
      boss: this.bossDef,
      baseScale: BOSS_SCALE,
      baseX: BOSS_WORLD_X,
      baseY: BOSS_GROUND_Y,
    });
    this.bossCtl.setFacingLeft(true);
    this.bossCtl.playState("idle", { force: true });

    // Overhead Kalaban XP Bar directly above the Boss in WorldScene
    const barY = BOSS_GROUND_Y - 148;
    this.bossHpPanel = this.add
      .rectangle(BOSS_WORLD_X, barY, 152, 28, 0x09111f, 0.9)
      .setStrokeStyle(1.5, 0xf43f5e, 0.85)
      .setDepth(9);
    this.bossHpText = this.add
      .text(BOSS_WORLD_X, barY - 5, `${this.bossDef.name} · 100 XP`, {
        fontFamily: "system-ui, sans-serif",
        fontSize: "10px",
        fontStyle: "bold",
        color: "#f8fafc",
      })
      .setOrigin(0.5)
      .setDepth(9.3);
    this.add
      .rectangle(BOSS_WORLD_X - 62, barY + 6, 124, 5, 0x1e293b, 1)
      .setOrigin(0, 0.5)
      .setDepth(9.1);
    this.bossHpLagFill = this.add
      .rectangle(BOSS_WORLD_X - 62, barY + 6, 124, 5, 0xfef08a, 0.95)
      .setOrigin(0, 0.5)
      .setDepth(9.15);
    this.bossHpFill = this.add
      .rectangle(BOSS_WORLD_X - 62, barY + 6, 124, 5, 0xf43f5e, 1)
      .setOrigin(0, 0.5)
      .setDepth(9.25);
  }

  private spawnMysteryBlocks(): void {
    for (const old of this.mysteryBlocks) {
      old.sprite.destroy();
      old.glow.destroy();
      old.glyph.destroy();
    }
    this.mysteryBlocks = [];

    BLOCK_LAYOUT.forEach((slot, idx) => {
      const isHard = slot.difficulty === "hard";
      const glow = this.add
        .circle(slot.x, slot.y, 26, isHard ? 0xfacc15 : 0x38bdf8, 0.24)
        .setDepth(3.6);
      const sprite = this.add
        .image(
          slot.x,
          slot.y,
          isHard ? "world-block-hard" : "world-block-easy"
        )
        .setDepth(3.8);
      const glyph = this.add
        .text(slot.x, slot.y, isHard ? "★" : "?", {
          fontFamily: "system-ui, sans-serif",
          fontSize: isHard ? "20px" : "22px",
          fontStyle: "bold",
          color: isHard ? "#78350f" : "#0c4a6e",
        })
        .setOrigin(0.5)
        .setDepth(3.9);

      this.mysteryBlocks.push({
        sprite,
        glow,
        glyph,
        x: slot.x,
        baseY: slot.y,
        phase: idx * 1.15,
        difficulty: slot.difficulty,
        popped: false,
      });
    });
  }

  private triggerMysteryBlock(block: WorldMysteryBlock): void {
    block.popped = true;
    const color = block.difficulty === "hard" ? 0xfacc15 : 0x38bdf8;

    for (let i = 0; i < 6; i += 1) {
      const angle = (Math.PI * 2 * i) / 6;
      const spark = this.add
        .circle(block.x, block.sprite.y, 3.5, color, 0.95)
        .setDepth(10);
      this.tweens.add({
        targets: spark,
        x: block.x + Math.cos(angle) * 24,
        y: block.sprite.y + Math.sin(angle) * 24,
        alpha: 0,
        duration: 240,
        onComplete: () => spark.destroy(),
      });
    }

    this.tweens.add({
      targets: [block.sprite, block.glow, block.glyph],
      y: block.sprite.y - 18,
      scaleX: 1.25,
      scaleY: 1.25,
      alpha: 0,
      duration: 210,
      ease: "Back.Out",
    });

    const opened = this.runEngine.openGate(block.difficulty);
    if (opened) {
      questSfx.blockPop(block.difficulty === "hard");
      this.triggerBossReaction(
        "alert",
        block.difficulty === "hard" ? "★ UH OH!" : "!"
      );
      this.setQuestionFrozen(true);
    }
  }

  private triggerBossReaction(
    kind: "alert" | "taunt",
    callout: string
  ): void {
    if (!this.bossSprite) return;
    questSfx.bossRoar(kind === "taunt");
    this.bossCtl?.playReaction(kind);
    const bossColor = hexToInt(this.bossDef.effectColorHex);
    const ring = this.add
      .circle(this.bossSprite.x, BOSS_GROUND_Y - 12, 16, bossColor, 0)
      .setStrokeStyle(2.5, kind === "alert" ? 0xfef08a : bossColor, 0.9)
      .setDepth(4.5);
    this.tweens.add({
      targets: ring,
      scale: 2.8,
      alpha: 0,
      duration: 360,
      ease: "Cubic.Out",
      onComplete: () => ring.destroy(),
    });
    this.floatWorldLabel(
      this.bossSprite.x - 16,
      this.bossSprite.y - 118,
      callout,
      kind === "alert" ? "#fde68a" : "#fda4af",
      16
    );
  }

  private handlePopUpAnswer(optionIndex: number): void {
    const evt = this.runEngine.answer(optionIndex);
    this.setQuestionFrozen(false);
    if (!evt || !this.playerController || !this.bossSprite) return;

    const state = this.runEngine.getState();

    // Auto-respawn fresh blocks if all 6 were popped while Kalaban still stands!
    if (
      state.status === "running" &&
      this.mysteryBlocks.every((b) => b.popped)
    ) {
      this.time.delayedCall(800, () => {
        if (this.runEngine.getState().status === "running") {
          this.spawnMysteryBlocks();
        }
      });
    }

    const isHealerClass = this.payload.selectedCharacter.slug === "healer";

    if (evt.type === "strike") {
      questSfx.attackLaunch(false);
      this.playerController.playCombatAction("attack");
      this.spawnHeroSlashArc(false);
      if (evt.healed || isHealerClass) {
        this.spawnHeroHealAura(evt.healed ?? 0);
      }
      this.launchHeroStrike(evt, false, state);
    } else if (evt.type === "special") {
      questSfx.attackLaunch(true);
      this.playerController.playCombatAction("attack");
      this.spawnHeroSlashArc(true);
      if (evt.healed || isHealerClass) {
        this.spawnHeroHealAura(evt.healed ?? 0);
      }
      this.launchSpecialMove(evt, state);
    } else if (evt.type === "miss") {
      questSfx.wrongCounter();
      this.launchKalabanCounterAttack(state);
    }
  }

  private spawnHeroHealAura(healedHearts: number): void {
    if (!this.playerController) return;
    questSfx.heal();
    const hx = this.playerController.sprite.x;
    const hy = this.playerController.sprite.y - 20;

    const aura = this.add
      .circle(hx, hy, 14, 0x34d399, 0.22)
      .setStrokeStyle(3, 0x6ee7b7, 0.95)
      .setDepth(12);
    this.tweens.add({
      targets: aura,
      scale: 2.6,
      alpha: 0,
      duration: 460,
      ease: "Sine.Out",
      onComplete: () => aura.destroy(),
    });

    for (let i = 0; i < 6; i += 1) {
      const plus = this.add
        .text(
          hx + Phaser.Math.Between(-22, 22),
          hy + Phaser.Math.Between(-6, 14),
          "✦",
          {
            fontFamily: "system-ui, sans-serif",
            fontSize: "14px",
            fontStyle: "bold",
            color: i % 2 === 0 ? "#6ee7b7" : "#fef08a",
          }
        )
        .setOrigin(0.5)
        .setDepth(13);
      this.tweens.add({
        targets: plus,
        y: plus.y - 34,
        alpha: 0,
        duration: 560,
        delay: i * 45,
        ease: "Sine.Out",
        onComplete: () => plus.destroy(),
      });
    }

    if (healedHearts > 0) {
      this.floatWorldLabel(
        hx,
        hy - 34,
        `+${healedHearts} ♥ HEALED!`,
        "#6ee7b7",
        18
      );
    }
  }

  private spawnHeroSlashArc(big: boolean): void {
    if (!this.playerController) return;
    const color = hexToInt(
      this.payload.selectedCharacter.attackStyle.effectColorHex
    );
    const sx = this.playerController.sprite.x + 24;
    const sy = this.playerController.sprite.y - 20;
    const slash = this.add.graphics().setDepth(11.5);
    slash.lineStyle(big ? 6 : 4, 0xfef08a, 1);
    slash.beginPath();
    slash.arc(sx - 8, sy, big ? 30 : 22, -1.05, 1.05, false);
    slash.strokePath();
    slash.lineStyle(big ? 10 : 7, color, 0.55);
    slash.beginPath();
    slash.arc(sx - 8, sy, big ? 34 : 25, -0.95, 0.95, false);
    slash.strokePath();

    this.tweens.add({
      targets: slash,
      x: 22,
      alpha: 0,
      duration: 240,
      ease: "Cubic.Out",
      onComplete: () => slash.destroy(),
    });
  }

  private launchHeroStrike(
    evt: RunEvent,
    big: boolean,
    state: RunState
  ): void {
    if (!this.playerController || !this.bossSprite) return;
    const char = this.payload.selectedCharacter;
    const fxKey = `effect-char-${char.slug}`;
    const color = hexToInt(char.attackStyle.effectColorHex);
    const fromX = this.playerController.sprite.x + 22;
    const fromY = this.playerController.sprite.y - 22;
    const toX = this.bossSprite.x - 16;
    const toY = this.bossSprite.y - 68;

    const halo = this.add
      .circle(fromX, fromY, big ? 20 : 14, color, 0.42)
      .setDepth(10.9);
    const orb: Phaser.GameObjects.Sprite | Phaser.GameObjects.Arc =
      this.textures.exists(fxKey)
        ? this.add.sprite(fromX, fromY, fxKey).setScale(big ? 0.72 : 0.48)
        : this.add.circle(fromX, fromY, big ? 14 : 9, 0xfef9c3, 1);
    orb.setDepth(11.2);

    const trailTimer = this.time.addEvent({
      delay: 35,
      repeat: 10,
      callback: () => {
        if (!orb.active) return;
        const spark = this.add
          .circle(orb.x - 6, orb.y + Phaser.Math.Between(-5, 5), big ? 6 : 4, color, 0.85)
          .setDepth(10.8);
        this.tweens.add({
          targets: spark,
          scale: 0.1,
          alpha: 0,
          duration: 210,
          onComplete: () => spark.destroy(),
        });
      },
    });

    this.tweens.add({
      targets: [orb, halo],
      x: toX,
      y: toY,
      duration: 390,
      ease: "Quad.In",
      onComplete: () => {
        trailTimer.remove(false);
        orb.destroy();
        halo.destroy();
        if (!big) this.impactKalaban(evt, state);
      },
    });
  }

  private launchSpecialMove(evt: RunEvent, state: RunState): void {
    if (!this.playerController || !this.bossSprite) return;
    const char = this.payload.selectedCharacter;
    const color = hexToInt(char.attackStyle.effectColorHex);
    const fromX = this.playerController.sprite.x + 16;
    const fromY = this.playerController.sprite.y - 22;
    const beamLen = Math.max(180, this.bossSprite.x - fromX + 40);

    this.cameras.main.flash(200, 255, 248, 200);

    const banner = this.add
      .text(400, 74, `★ ${evt.message.toUpperCase()} ★`, {
        fontFamily: "system-ui, sans-serif",
        fontSize: "28px",
        fontStyle: "bold",
        color: "#fde68a",
        stroke: "#7c2d12",
        strokeThickness: 6,
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(20)
      .setScale(0.4);

    this.tweens.add({
      targets: banner,
      scale: 1,
      duration: 200,
      ease: "Back.Out",
      onComplete: () => {
        this.tweens.add({
          targets: banner,
          alpha: 0,
          y: 52,
          delay: 680,
          duration: 340,
          onComplete: () => banner.destroy(),
        });
      },
    });

    const outerBeam = this.add
      .rectangle(fromX, fromY, beamLen, 36, color, 0.88)
      .setOrigin(0, 0.5)
      .setDepth(10.5)
      .setScale(0, 1);
    const innerCore = this.add
      .rectangle(fromX, fromY, beamLen, 15, 0xfef9c3, 0.98)
      .setOrigin(0, 0.5)
      .setDepth(10.8)
      .setScale(0, 1);

    this.tweens.add({
      targets: [outerBeam, innerCore],
      scaleX: 1,
      duration: 250,
      ease: "Cubic.Out",
      onComplete: () => {
        this.impactKalaban(evt, state);
        this.tweens.add({
          targets: [outerBeam, innerCore],
          alpha: 0,
          scaleY: 0.15,
          duration: 320,
          onComplete: () => {
            outerBeam.destroy();
            innerCore.destroy();
          },
        });
      },
    });

    this.launchHeroStrike(evt, true, state);
  }

  private launchKalabanCounterAttack(state: RunState): void {
    if (!this.playerController || !this.bossSprite) return;
    const bossColor = hexToInt(this.bossDef.effectColorHex, 0xf43f5e);

    // 1. Alert Banner so the student clearly sees Wrong Answer = Kalaban Counter-Attack!
    const alertBanner = this.add
      .text(400, 72, `✖ WRONG! ${this.bossDef.name.toUpperCase()} ATTACKS!`, {
        fontFamily: "system-ui, sans-serif",
        fontSize: "22px",
        fontStyle: "bold",
        color: "#fecdd3",
        stroke: "#881337",
        strokeThickness: 6,
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(20)
      .setScale(0.45);

    this.tweens.add({
      targets: alertBanner,
      scale: 1,
      duration: 180,
      ease: "Back.Out",
      onComplete: () => {
        this.tweens.add({
          targets: alertBanner,
          alpha: 0,
          y: 50,
          delay: 680,
          duration: 320,
          onComplete: () => alertBanner.destroy(),
        });
      },
    });

    // 2. Boss roars, lunges forward, and fires a blazing counter-meteor!
    this.bossCtl?.playState("attack", {
      force: true,
      onComplete: () => {
        if (this.runEngine.getState().status !== "won") {
          this.bossCtl?.playState("idle", { force: true });
        }
      },
    });

    const startX = this.bossSprite.x - 36;
    const startY = this.bossSprite.y - 72;

    const roarRing = this.add
      .circle(startX, startY, 14, bossColor, 0)
      .setStrokeStyle(3.5, 0xfb7185, 0.95)
      .setDepth(11.4);
    this.tweens.add({
      targets: roarRing,
      scale: 2.8,
      alpha: 0,
      duration: 300,
      onComplete: () => roarRing.destroy(),
    });

    const meteorGlow = this.add
      .circle(startX, startY, 20, 0xf43f5e, 0.45)
      .setDepth(11.5);
    const meteorCore = this.add
      .circle(startX, startY, 11, 0xfef08a, 1)
      .setStrokeStyle(3, bossColor, 1)
      .setDepth(11.8);

    const trailTimer = this.time.addEvent({
      delay: 32,
      repeat: 11,
      callback: () => {
        if (!meteorCore.active) return;
        const ember = this.add
          .circle(
            meteorCore.x + 8,
            meteorCore.y + Phaser.Math.Between(-6, 6),
            5.5,
            0xfb7185,
            0.88
          )
          .setDepth(11.3);
        this.tweens.add({
          targets: ember,
          scale: 0.1,
          alpha: 0,
          duration: 220,
          onComplete: () => ember.destroy(),
        });
      },
    });

    const targetX = this.playerController.sprite.x;
    const targetY = this.playerController.sprite.y - 18;

    this.tweens.add({
      targets: [meteorCore, meteorGlow],
      x: targetX,
      y: targetY,
      duration: 380,
      ease: "Quad.In",
      onComplete: () => {
        trailTimer.remove(false);
        meteorCore.destroy();
        meteorGlow.destroy();
        this.impactHeroFromKalaban(state);
      },
    });
  }

  private impactHeroFromKalaban(state: RunState): void {
    if (!this.playerController) return;
    const hx = this.playerController.sprite.x;
    const hy = this.playerController.sprite.y - 18;

    // Crimson screen flash + heavy camera shake!
    this.cameras.main.flash(180, 255, 55, 65);
    this.cameras.main.shake(240, 0.012);

    const blastRing = this.add
      .circle(hx, hy, 12, 0xffffff, 0)
      .setStrokeStyle(4, 0xf43f5e, 1)
      .setDepth(13);
    this.tweens.add({
      targets: blastRing,
      scale: 2.9,
      alpha: 0,
      duration: 320,
      onComplete: () => blastRing.destroy(),
    });

    for (let i = 0; i < 12; i += 1) {
      const angle = (Math.PI * 2 * i) / 12;
      const spark = this.add
        .circle(hx, hy, 4.5, i % 2 === 0 ? 0xf43f5e : 0xfde047, 0.95)
        .setDepth(13);
      this.tweens.add({
        targets: spark,
        x: hx + Math.cos(angle) * (26 + (i % 3) * 12),
        y: hy + Math.sin(angle) * (26 + (i % 3) * 12),
        alpha: 0,
        duration: 320,
        onComplete: () => spark.destroy(),
      });
    }

    if (state.status === "lost") {
      questSfx.gameOver();
      this.playerController.playKnockout();
      this.floatWorldLabel(hx, hy - 34, "KNOCKED OUT! 0 ♥", "#fecdd3", 20);
      this.time.delayedCall(420, () => {
        if (this.runEngine.getState().status === "lost") {
          this.physics.pause();
        }
      });
    } else {
      questSfx.heroHurt();
      this.playerController.playCombatAction("hurt");
      this.floatWorldLabel(hx, hy - 30, "OUCH! -1 ♥", "#fca5a5", 20);
    }
  }

  private impactKalaban(evt: RunEvent, state: RunState): void {
    if (!this.bossSprite) return;
    const x = this.bossSprite.x - 6;
    const y = this.bossSprite.y - 68;
    const color = hexToInt(
      this.payload.selectedCharacter.attackStyle.effectColorHex
    );
    const isSpecial = evt.type === "special";
    const count = isSpecial ? 18 : 11;

    // 1. Giant glowing X-Slash Cross directly across the Kalaban!
    const slashX = this.add.graphics().setDepth(13);
    slashX.lineStyle(isSpecial ? 7 : 5, 0xffffff, 1);
    const arm = isSpecial ? 42 : 28;
    slashX.lineBetween(x - arm, y - arm, x + arm, y + arm);
    slashX.lineBetween(x + arm, y - arm, x - arm, y + arm);
    slashX.lineStyle(isSpecial ? 12 : 8, isSpecial ? 0xfde047 : color, 0.65);
    slashX.lineBetween(x - arm, y - arm, x + arm, y + arm);
    slashX.lineBetween(x + arm, y - arm, x - arm, y + arm);
    this.tweens.add({
      targets: slashX,
      scaleX: 1.35,
      scaleY: 1.35,
      alpha: 0,
      duration: 280,
      ease: "Quad.Out",
      onComplete: () => slashX.destroy(),
    });

    // 2. White flash burst + shockwave ring + flying debris chunks!
    const flashOrb = this.add
      .circle(x, y, isSpecial ? 36 : 24, 0xffffff, 0.9)
      .setDepth(12.5);
    this.tweens.add({
      targets: flashOrb,
      scale: 1.9,
      alpha: 0,
      duration: 180,
      onComplete: () => flashOrb.destroy(),
    });

    const ring = this.add
      .circle(x, y, 16, 0xffffff, 0)
      .setStrokeStyle(4, isSpecial ? 0xfde68a : color, 1)
      .setDepth(12.6);
    this.tweens.add({
      targets: ring,
      scale: isSpecial ? 4.4 : 2.8,
      alpha: 0,
      duration: 380,
      onComplete: () => ring.destroy(),
    });

    for (let i = 0; i < count; i += 1) {
      const angle = (Math.PI * 2 * i) / count;
      const dot = this.add
        .rectangle(
          x,
          y,
          isSpecial ? 9 : 7,
          isSpecial ? 9 : 7,
          i % 2 === 0 ? 0xfef08a : color,
          1
        )
        .setDepth(12.7);
      this.tweens.add({
        targets: dot,
        x: x + Math.cos(angle) * (38 + (i % 3) * 18),
        y: y + Math.sin(angle) * (38 + (i % 3) * 18) + 12,
        angle: 180,
        alpha: 0,
        duration: 420,
        ease: "Cubic.Out",
        onComplete: () => dot.destroy(),
      });
    }

    this.cameras.main.shake(
      isSpecial ? 320 : 180,
      isSpecial ? 0.015 : 0.008
    );

    // Flash the overhead Kalaban HP panel so XP drain is unmistakable
    this.bossHpPanel?.setStrokeStyle(2.5, 0xfef08a, 1);
    this.time.delayedCall(260, () => {
      if (state.status !== "won") {
        this.bossHpPanel?.setStrokeStyle(1.5, 0xf43f5e, 0.85);
      }
    });

    if (state.status === "won") {
      questSfx.bossDefeat();
      this.bossAura?.setVisible(false);
      this.bossCtl?.playState("defeat", { force: true });
      this.spawnKalabanDefeatExplosion(x, y);
      this.playerController?.playCombatAction("victory");
      this.floatWorldLabel(x, y - 56, "★ KALABAN DEFEATED! ★", "#fde68a", 22);
    } else {
      questSfx.hitVillain(isSpecial);
      this.bossCtl?.playState("hurt", {
        force: true,
        onComplete: () => {
          if (this.runEngine.getState().status !== "won") {
            this.bossCtl?.playState("idle", { force: true });
          }
        },
      });
    }

    this.floatWorldLabel(
      x,
      y - 28,
      isSpecial ? `SUPER HIT! -${evt.damage} XP ★` : `HIT! -${evt.damage} XP`,
      isSpecial ? "#fde68a" : "#ffffff",
      isSpecial ? 22 : 19
    );
  }

  private spawnKalabanDefeatExplosion(cx: number, cy: number): void {
    // 6 staggered chain-reaction explosions + smoke puffs as the Boss topples & vanishes!
    for (let i = 0; i < 6; i += 1) {
      this.time.delayedCall(i * 135, () => {
        const ox = cx + Phaser.Math.Between(-36, 36);
        const oy = cy + Phaser.Math.Between(-34, 34);
        const boom = this.add
          .circle(ox, oy, 18, i % 2 === 0 ? 0xfef08a : 0xf43f5e, 0.92)
          .setDepth(14);
        const ring = this.add
          .circle(ox, oy, 12, 0xffffff, 0)
          .setStrokeStyle(3.5, 0xfde047, 1)
          .setDepth(14.1);
        this.cameras.main.shake(110, 0.009);
        this.tweens.add({
          targets: [boom, ring],
          scale: 2.5,
          alpha: 0,
          duration: 320,
          ease: "Cubic.Out",
          onComplete: () => {
            boom.destroy();
            ring.destroy();
          },
        });
      });
    }

    // Final smoke cloud + golden victory stars when boss vanishes at ~900ms
    this.time.delayedCall(880, () => {
      for (let i = 0; i < 10; i += 1) {
        const angle = (Math.PI * 2 * i) / 10;
        const puff = this.add
          .circle(
            BOSS_WORLD_X + Math.cos(angle) * 14,
            BOSS_GROUND_Y - 18,
            13,
            i % 2 === 0 ? 0xe2e8f0 : 0xfef08a,
            0.85
          )
          .setDepth(14.2);
        this.tweens.add({
          targets: puff,
          x: BOSS_WORLD_X + Math.cos(angle) * 56,
          y: BOSS_GROUND_Y - 38 + Math.sin(angle) * 28,
          scale: 0.2,
          alpha: 0,
          duration: 480,
          ease: "Cubic.Out",
          onComplete: () => puff.destroy(),
        });
      }
    });
  }

  private syncBossOverheadBar(state: RunState): void {
    if (!this.bossHpFill || !this.bossHpText) return;
    const pct = Phaser.Math.Clamp(
      state.bossHp / Math.max(1, state.bossMaxHp),
      0,
      1
    );
    if (state.status === "won") {
      this.bossHpText.setText(`★ ${this.bossDef.name} K.O.! · 0 XP`);
      this.bossHpPanel?.setStrokeStyle(2, 0xfacc15, 0.95);
    } else {
      this.bossHpText.setText(`${this.bossDef.name} · ${state.bossHp} XP`);
    }
    this.tweens.add({
      targets: this.bossHpFill,
      width: 124 * pct,
      duration: 220,
      ease: "Cubic.Out",
    });
    if (this.bossHpLagFill) {
      this.tweens.add({
        targets: this.bossHpLagFill,
        width: 124 * pct,
        delay: 190,
        duration: 420,
        ease: "Sine.Out",
      });
    }
  }

  private floatWorldLabel(
    x: number,
    y: number,
    text: string,
    color: string,
    size: number
  ): void {
    const label = this.add
      .text(x, y, text, {
        fontFamily: "system-ui, sans-serif",
        fontSize: `${size}px`,
        fontStyle: "bold",
        color,
        stroke: "#0f172a",
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setDepth(16);
    this.tweens.add({
      targets: label,
      y: y - 28,
      alpha: 0,
      duration: 950,
      ease: "Sine.Out",
      onComplete: () => label.destroy(),
    });
  }

  private ensureWorldBlockTextures(): void {
    if (!this.textures.exists("world-block-easy")) {
      const g = this.make.graphics({ x: 0, y: 0 });
      g.fillStyle(0x0284c7, 1);
      g.fillRoundedRect(0, 0, 36, 36, 6);
      g.fillStyle(0x7dd3fc, 1);
      g.fillRoundedRect(3, 3, 30, 30, 5);
      g.lineStyle(2, 0x0c4a6e, 1);
      g.strokeRoundedRect(1, 1, 34, 34, 6);
      g.generateTexture("world-block-easy", 36, 36);
      g.destroy();
    }

    if (!this.textures.exists("world-block-hard")) {
      const g = this.make.graphics({ x: 0, y: 0 });
      g.fillStyle(0xd97706, 1);
      g.fillRoundedRect(0, 0, 40, 40, 7);
      g.fillStyle(0xfde047, 1);
      g.fillRoundedRect(3, 3, 34, 34, 5);
      g.lineStyle(2, 0x78350f, 1);
      g.strokeRoundedRect(1, 1, 38, 38, 7);
      g.generateTexture("world-block-hard", 40, 40);
      g.destroy();
    }

    if (!this.textures.exists("world-boss-dais")) {
      const g = this.make.graphics({ x: 0, y: 0 });
      g.fillStyle(0x334155, 1);
      g.fillRoundedRect(0, 0, 128, 16, 5);
      g.fillStyle(0x64748b, 1);
      g.fillRoundedRect(4, 2, 120, 5, 3);
      g.lineStyle(1.5, 0x0f172a, 1);
      g.strokeRoundedRect(1, 1, 126, 14, 5);
      g.generateTexture("world-boss-dais", 128, 16);
      g.destroy();
    }
  }

  private setQuestionFrozen(frozen: boolean): void {
    this.questionFrozen = frozen;
    if (frozen) {
      this.physics.pause();
    } else if (!this.isPaused) {
      this.physics.resume();
    }
    this.syncPressureAudio(this.runEngine.getState());
  }

  private setPaused(paused: boolean): void {
    this.isPaused = paused;
    if (paused) {
      this.physics.pause();
      this.flushPlayerState();
    } else if (!this.questionFrozen) {
      this.physics.resume();
    }
    this.syncPressureAudio(this.runEngine.getState());
  }

  private syncPressureAudio(state: RunState): void {
    if (this.isPaused || state.status === "won" || state.status === "lost") {
      questSfx.stopPressureLoop();
      return;
    }
    if (
      state.hearts <= 1 ||
      (state.status === "question" &&
        state.pendingQuestion?.difficulty === "hard")
    ) {
      questSfx.setPressureLevel(3);
    } else if (
      state.status === "question" ||
      state.bossHp <= state.bossMaxHp * 0.5
    ) {
      questSfx.setPressureLevel(2);
    } else {
      questSfx.setPressureLevel(1);
    }
  }

  private drawScenery(): void {
    const width = this.scale.width;
    const height = this.scale.height;
    const subject = this.payload.subjectName.toLowerCase();
    const purple = subject.includes("english");
    this.cameras.main.setBackgroundColor(purple ? "#28263d" : "#263d50");
    const sky = this.add.graphics().setScrollFactor(0).setDepth(-10);
    sky.fillGradientStyle(
      0x172c42,
      0x172c42,
      purple ? 0x89758d : 0x9aaea0,
      purple ? 0x89758d : 0x9aaea0,
      1
    );
    sky.fillRect(0, 0, width, height);
    sky.fillStyle(0xf2e3b1, 0.85);
    sky.fillCircle(width * 0.76, height * 0.22, 28);
    for (let layer = 0; layer < 2; layer++) {
      const ridge = this.add
        .graphics()
        .setScrollFactor(0.12 + layer * 0.12)
        .setDepth(-9 + layer);
      ridge.fillStyle(layer === 0 ? 0x536c75 : 0x324e58, 1);
      for (let x = -200; x < 4000; x += 280) {
        const peak = 90 + ((x + 200) % 3) * 30 + layer * 70;
        ridge.fillTriangle(x, height, x + 180, peak, x + 370, height);
      }
    }
    const woodland = this.add.graphics().setScrollFactor(0.4).setDepth(-5);
    woodland.fillStyle(0x24433f, 0.85);
    for (let x = 45; x < 4000; x += 210) {
      woodland.fillRect(x, height - 115, 9, 115);
      woodland.fillTriangle(
        x - 35,
        height - 72,
        x + 4,
        height - 175,
        x + 45,
        height - 72
      );
    }
  }

  private flushPlayerState(): void {
    const sprite = this.playerController?.sprite;
    if (!sprite) return;
    void this.stateManager?.flush({
      playerX: sprite.x,
      playerY: sprite.y,
      activeQuestId: this.payload.quests[0]?.id ?? null,
    });
  }

  private cleanup(): void {
    this.flushPlayerState();
    this.stateManager = undefined;
    questSfx.stopPressureLoop();
    for (const unsub of this.unsubscribers) {
      unsub();
    }
    this.unsubscribers = [];
    this.bossCtl?.destroy();
    this.bossCtl = null;
    this.playerController?.destroy();
    this.npcController?.destroy();
    this.collisionSystem?.destroy();
    this.dialogueSystem?.destroy();
  }
}
