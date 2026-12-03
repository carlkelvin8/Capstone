import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { getCharacterDefinition } from "@/modules/characters/registry";
import { QuestRunArena } from "../QuestRunArena";

afterEach(() => {
  cleanup();
});

describe("QuestRunArena UI & Reset Scene Flow", () => {
  it("starts run, displays Kalaban XP HUD, and resets cleanly via Reset Scene [R]", () => {
    const swordsman = getCharacterDefinition("swordsman");
    render(
      <QuestRunArena
        subjectName="Mathematics"
        worldTitle="Numberland Valley"
        character={swordsman}
      />
    );

    expect(screen.getByText(/Kalaban: Knowledge Golem/i)).toBeTruthy();
    expect(screen.getByText("100/100 XP")).toBeTruthy();
    expect(screen.getByText(/Start Sky Run/i)).toBeTruthy();

    // Start the run
    fireEvent.click(screen.getByRole("button", { name: /Start Sky Run/i }));
    expect(screen.queryByText(/Start Sky Run/i)).toBeNull();

    // Reset Scene [R] restores the initial ready screen
    fireEvent.click(screen.getByRole("button", { name: /Reset Scene/i }));
    expect(screen.getByText(/Start Sky Run/i)).toBeTruthy();
    expect(screen.getByText("100/100 XP")).toBeTruthy();
  });
});
