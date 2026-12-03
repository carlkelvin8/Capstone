"use client";

import { useEffect, useState } from "react";
import "./rpg-splash-intro.css";

export function RpgSplashIntro() {
  const [phase, setPhase] = useState<"forging" | "opening" | "done">("forging");

  useEffect(() => {
    if (
      typeof window === "undefined" ||
      /jsdom/i.test(navigator.userAgent) ||
      (typeof window.matchMedia === "function" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches) ||
      document.documentElement.dataset.rpgPaused === "true"
    ) {
      setPhase("done");
      return;
    }

    const openTimer = window.setTimeout(() => {
      setPhase("opening");
    }, 960);

    const doneTimer = window.setTimeout(() => {
      setPhase("done");
    }, 1660);

    const skipNow = () => {
      setPhase("opening");
      window.setTimeout(() => setPhase("done"), 420);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" || e.key === "Enter" || e.key === " ") {
        skipNow();
      }
    };

    window.addEventListener("keydown", onKeyDown, { once: true });

    return () => {
      window.clearTimeout(openTimer);
      window.clearTimeout(doneTimer);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  if (phase === "done") return null;

  return (
    <div
      className="rpg-splash"
      data-phase={phase}
      aria-hidden="true"
      onClick={() => {
        if (phase === "forging") {
          setPhase("opening");
          window.setTimeout(() => setPhase("done"), 420);
        }
      }}
    >
      <div className="rpg-splash-gate rpg-splash-gate-top" />
      <div className="rpg-splash-gate rpg-splash-gate-bottom" />
      <div className="rpg-splash-seam" />

      <div className="rpg-splash-center">
        <div className="rpg-splash-crest">
          <span className="rpg-splash-ring-outer" />
          <span className="rpg-splash-ring-inner" />
          <span className="rpg-splash-star">⚔</span>
        </div>
        <p className="rpg-splash-kicker">Interactive 2D Quest Worlds</p>
        <p className="rpg-splash-title">QuestLearn</p>
        <div className="rpg-splash-bar">
          <i />
        </div>
        <div className="rpg-splash-realms">
          <span>
            <b style={{ background: "#a5d9e8" }} /> Math
          </span>
          <span>
            <b style={{ background: "#bfdda1" }} /> Science
          </span>
          <span>
            <b style={{ background: "#ddc2f5" }} /> English
          </span>
        </div>
      </div>
    </div>
  );
}
