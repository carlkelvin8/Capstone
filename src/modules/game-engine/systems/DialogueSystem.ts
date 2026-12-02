import type { GameEventBus } from "../managers/GameEventBus";
import type { InteractionSystem } from "./InteractionSystem";

export class DialogueSystem {
  private unsubscribe?: () => void;

  constructor(
    private readonly bus: GameEventBus,
    private readonly interactions: InteractionSystem,
    private readonly onOpen: () => void
  ) {
    this.unsubscribe = this.bus.on("interact:trigger", () => {
      const target = this.interactions.getCurrentTarget();
      if (!target) return;

      if (target.kind === "portal") {
        this.bus.emit("scene:exit");
        return;
      }

      this.onOpen();
      this.bus.emit("dialogue:open", target);
    });
  }

  destroy(): void {
    this.unsubscribe?.();
    this.unsubscribe = undefined;
  }
}
