import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { GameHud } from "../GameHud";

afterEach(cleanup);

describe("GameHud responsive actions", () => {
  it("allows the gameplay actions to wrap on narrow screens", () => {
    render(
      <GameHud
        level={1}
        xp={0}
        activeQuestTitle="Quest 1: Echoes of the Ancient Story"
        promptTarget={null}
        onPause={() => undefined}
        onInteract={() => undefined}
        onResetScene={() => undefined}
        onToggleFullscreen={() => undefined}
        isFullscreen={false}
      />
    );

    expect(screen.getByTestId("gameplay-action-buttons")).toHaveClass(
      "min-w-0",
      "flex-wrap"
    );
    expect(screen.getByRole("button", { name: "Reset scene" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Enter fullscreen" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Pause game" })).toBeInTheDocument();
  });
});
