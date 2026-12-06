import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TouchControls } from "../TouchControls";

class PointerEventPolyfill extends MouseEvent {
  pointerId: number;
  pointerType: string;

  constructor(type: string, init: PointerEventInit = {}) {
    super(type, init);
    this.pointerId = init.pointerId ?? 0;
    this.pointerType = init.pointerType ?? "mouse";
  }
}

beforeEach(() => {
  vi.stubGlobal("PointerEvent", PointerEventPolyfill);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("TouchControls", () => {
  it("keeps simultaneous movement and jump pointers independent", () => {
    const onChange = vi.fn();
    render(
      <TouchControls visible canInteract={false} onChange={onChange} onInteract={vi.fn()} />
    );

    const left = screen.getByRole("button", { name: "Move left" });
    const right = screen.getByRole("button", { name: "Move right" });
    const jump = screen.getByRole("button", { name: "Jump" });

    fireEvent.pointerDown(left, { pointerId: 1, pointerType: "touch", button: 0 });
    fireEvent.pointerDown(right, { pointerId: 2, pointerType: "touch", button: 0 });
    fireEvent.pointerDown(jump, { pointerId: 3, pointerType: "touch", button: 0 });
    expect(onChange).toHaveBeenLastCalledWith({ left: true, right: true, jump: true });

    fireEvent.pointerUp(left, { pointerId: 1, pointerType: "touch" });
    expect(onChange).toHaveBeenLastCalledWith({ left: false, right: true, jump: true });

    fireEvent.pointerCancel(jump, { pointerId: 3, pointerType: "touch" });
    fireEvent.pointerUp(right, { pointerId: 2, pointerType: "touch" });
    expect(onChange).toHaveBeenLastCalledWith({ left: false, right: false, jump: false });
  });

  it("releases movement when the app loses focus and when controls unmount", () => {
    const onChange = vi.fn();
    const { unmount } = render(<TouchControls visible canInteract={false} onChange={onChange} onInteract={vi.fn()}/>);
    fireEvent.pointerDown(screen.getByRole("button", { name: "Move left" }), { pointerId: 1, pointerType: "touch" });
    fireEvent(window, new Event("blur"));
    expect(onChange).toHaveBeenLastCalledWith({ left: false, right: false, jump: false });
    unmount();
    expect(onChange).toHaveBeenLastCalledWith({ left: false, right: false, jump: false });
  });

  it("supports keyboard-held movement and exposes pressed state", () => {
    const onChange = vi.fn();
    render(
      <TouchControls visible canInteract onChange={onChange} onInteract={vi.fn()} />
    );

    const jump = screen.getByRole("button", { name: "Jump" });
    fireEvent.keyDown(jump, { key: " " });
    expect(jump).toHaveAttribute("aria-pressed", "true");
    expect(onChange).toHaveBeenLastCalledWith({ left: false, right: false, jump: true });

    fireEvent.keyUp(jump, { key: " " });
    expect(jump).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByRole("button", { name: "Interact" })).toBeInTheDocument();
  });
});
