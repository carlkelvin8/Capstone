import type {
  GameEventBus,
  InteractionTarget,
} from "../managers/GameEventBus";

export interface InteractiveAnchor {
  x: number;
  y: number;
  target: InteractionTarget;
}

export function findNearestInteractable(
  playerX: number,
  playerY: number,
  anchors: InteractiveAnchor[],
  maxDistancePx = 56
): InteractionTarget | null {
  let closest: InteractionTarget | null = null;
  let bestDist = maxDistancePx;

  for (const anchor of anchors) {
    const dx = anchor.x - playerX;
    const dy = anchor.y - playerY;
    const dist = Math.hypot(dx, dy);
    if (dist <= bestDist) {
      bestDist = dist;
      closest = anchor.target;
    }
  }

  return closest;
}

export class InteractionSystem {
  private currentTarget: InteractionTarget | null = null;
  private anchors: InteractiveAnchor[] = [];

  constructor(private readonly bus: GameEventBus) {}

  setAnchors(anchors: InteractiveAnchor[]): void {
    this.anchors = anchors;
  }

  update(playerX: number, playerY: number): void {
    const next = findNearestInteractable(playerX, playerY, this.anchors);
    const nextId =
      next?.kind === "npc"
        ? next.npcId
        : next?.kind === "portal"
          ? next.label
          : null;
    const prevId =
      this.currentTarget?.kind === "npc"
        ? this.currentTarget.npcId
        : this.currentTarget?.kind === "portal"
          ? this.currentTarget.label
          : null;

    if (nextId !== prevId) {
      this.currentTarget = next;
      this.bus.emit("prompt:change", next);
    }
  }

  getCurrentTarget(): InteractionTarget | null {
    return this.currentTarget;
  }
}
