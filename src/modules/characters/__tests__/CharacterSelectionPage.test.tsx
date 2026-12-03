import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ALL_PLAYABLE_CHARACTERS } from "../registry";
import { CharacterSelectionPage } from "../components/CharacterSelectionPage";

const mocks = vi.hoisted(() => ({ save: vi.fn(), push: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({push:mocks.push,refresh:mocks.refresh}) }));
vi.mock("../actions", () => ({ selectCharacterAction: (...args:unknown[]) => mocks.save(...args) }));
vi.mock("@/shared/ui/rpg-environment", () => ({ RpgEnvironment: () => null }));
const characters = ALL_PLAYABLE_CHARACTERS.map((hero,index)=>({...hero,dbId:`character-${index}`}));
afterEach(cleanup);
beforeEach(()=>{vi.clearAllMocks();mocks.save.mockResolvedValue({ok:true});});

describe("Cinematic character selection",()=>{
  it("cycles through heroes and saves only the confirmed character through the existing action",async()=>{
    render(<CharacterSelectionPage characters={characters} initialSelectedId="character-0" hasActiveAssessmentSession={false}/>);
    fireEvent.click(screen.getByRole("button",{name:"Previous character"}));
    expect(screen.getByRole("heading",{name:"Carl Manahan"})).toBeTruthy();
    fireEvent.click(screen.getByRole("button",{name:"Next character"}));
    expect(screen.getByRole("heading",{name:"Swordsman"})).toBeTruthy();
    fireEvent.click(screen.getByRole("button",{name:"Next character"}));
    expect(mocks.save).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button",{name:"Select Character"}));
    await waitFor(()=>expect(mocks.save).toHaveBeenCalledWith("character-1"));
    await waitFor(()=>expect(mocks.push).toHaveBeenCalledWith("/student/worlds"));
  });

  it("keeps confirmation disabled during an active assessment",()=>{
    render(<CharacterSelectionPage characters={characters} initialSelectedId="character-0" hasActiveAssessmentSession/>);
    expect(screen.getByRole("button",{name:"Select Character"})).toBeDisabled();
    fireEvent.click(screen.getByRole("button",{name:"Select Character"}));
    expect(mocks.save).not.toHaveBeenCalled();
  });
});
