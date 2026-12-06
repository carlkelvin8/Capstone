"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { ArrowLeft, ArrowRight, ArrowUp } from "lucide-react";
import { Button } from "@/shared/ui/button";
import type { TouchInputState } from "../types";

interface TouchControlsProps {
  visible: boolean;
  canInteract: boolean;
  onChange: (next: TouchInputState) => void;
  onInteract: () => void;
}

export function TouchControls({
  visible,
  canInteract,
  onChange,
  onInteract,
}: TouchControlsProps) {
  const [state, setState] = useState<TouchInputState>({
    left: false,
    right: false,
    jump: false,
  });
  const heldPointers = useRef(new Map<number, keyof TouchInputState>());
  const heldKeys = useRef(new Set<keyof TouchInputState>());

  function publishState() {
    const held = new Set([...heldPointers.current.values(), ...heldKeys.current]);
    const next = {
      left: held.has("left"),
      right: held.has("right"),
      jump: held.has("jump"),
    };
    setState(next);
    onChange(next);
  }

  function pressPointer(key: keyof TouchInputState, event: PointerEvent<HTMLButtonElement>) {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    if (typeof event.currentTarget.setPointerCapture === "function") {
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    heldPointers.current.set(event.pointerId, key);
    publishState();
  }

  function releasePointer(event: PointerEvent<HTMLButtonElement>) {
    if (!heldPointers.current.delete(event.pointerId)) return;
    publishState();
  }

  function pressKey(key: keyof TouchInputState, event: KeyboardEvent<HTMLButtonElement>, accepted: string[]) {
    if (!accepted.includes(event.key) || event.repeat) return;
    event.preventDefault();
    heldKeys.current.add(key);
    publishState();
  }

  function releaseKey(key: keyof TouchInputState, event: KeyboardEvent<HTMLButtonElement>, accepted: string[]) {
    if (!accepted.includes(event.key) || !heldKeys.current.delete(key)) return;
    event.preventDefault();
    publishState();
  }

  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  useEffect(() => {
    const pointers = heldPointers.current;
    const keys = heldKeys.current;
    function reset() {
      pointers.clear();
      keys.clear();
      const neutral = { left: false, right: false, jump: false };
      setState(neutral);
      onChangeRef.current(neutral);
    }
    function onVisibilityChange() {
      if (document.hidden) reset();
    }
    if (!visible) reset();
    window.addEventListener("blur", reset);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      window.removeEventListener("blur", reset);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      pointers.clear();
      keys.clear();
      onChangeRef.current({ left: false, right: false, jump: false });
    };
  }, [visible]);

  if (!visible) return null;

  return (
    <div
      role="group"
      aria-label="Game movement controls"
      className="rpg-touch-controls flex items-center justify-between rounded-lg border bg-card px-4 py-3"
    >
      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="icon"
          aria-label="Move left"
          aria-pressed={state.left}
          className="rpg-touch-control"
          onPointerDown={(event) => pressPointer("left", event)}
          onPointerUp={releasePointer}
          onPointerCancel={releasePointer}
          onLostPointerCapture={releasePointer}
          onKeyDown={(event) => pressKey("left", event, ["ArrowLeft", " "])}
          onKeyUp={(event) => releaseKey("left", event, ["ArrowLeft", " "])}
          onBlur={() => { heldKeys.current.delete("left"); publishState(); }}
        >
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <Button
          type="button"
          variant="outline"
          size="icon"
          aria-label="Move right"
          aria-pressed={state.right}
          className="rpg-touch-control"
          onPointerDown={(event) => pressPointer("right", event)}
          onPointerUp={releasePointer}
          onPointerCancel={releasePointer}
          onLostPointerCapture={releasePointer}
          onKeyDown={(event) => pressKey("right", event, ["ArrowRight", " "])}
          onKeyUp={(event) => releaseKey("right", event, ["ArrowRight", " "])}
          onBlur={() => { heldKeys.current.delete("right"); publishState(); }}
        >
          <ArrowRight className="h-4 w-4" />
        </Button>
      </div>

      <div className="flex items-center gap-2">
        {canInteract ? (
          <Button type="button" size="sm" className="rpg-touch-control" onClick={onInteract}>
            Interact
          </Button>
        ) : null}
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-label="Jump"
          aria-pressed={state.jump}
          className="rpg-touch-control"
          onPointerDown={(event) => pressPointer("jump", event)}
          onPointerUp={releasePointer}
          onPointerCancel={releasePointer}
          onLostPointerCapture={releasePointer}
          onKeyDown={(event) => pressKey("jump", event, ["ArrowUp", "w", "W", " "])}
          onKeyUp={(event) => releaseKey("jump", event, ["ArrowUp", "w", "W", " "])}
          onBlur={() => { heldKeys.current.delete("jump"); publishState(); }}
        >
          <ArrowUp className="h-4 w-4" />
          <span>Jump</span>
        </Button>
      </div>
    </div>
  );
}
