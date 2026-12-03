"use client";

import { useEffect, useState } from "react";
import { Compass } from "lucide-react";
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
    }, 1050);

    const doneTimer = window.setTimeout(() => {
      setPhase("done");
    }, 1780);

    const skipNow = () => {
      setPhase("opening");
      window.setTimeout(() => setPhase("done"), 450);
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
          window.setTimeout(() => setPhase("done"), 450);
        }
      }}
    >
      <div className="rpg-splash-gate rpg-splash-gate-top">
        <div className="rpg-splash-nebula rpg-splash-nebula-top" />
      </div>
      <div className="rpg-splash-gate rpg-splash-gate-bottom">
        <div className="rpg-splash-nebula rpg-splash-nebula-bottom" />
      </div>

      <div className="rpg-splash-particles">
        <span className="rpg-splash-spark s1" />
        <span className="rpg-splash-spark s2" />
        <span className="rpg-splash-spark s3" />
        <span className="rpg-splash-spark s4" />
        <span className="rpg-splash-spark s5" />
        <span className="rpg-splash-spark s6" />
      </div>

      <div className="rpg-splash-seam" />
      <div className="rpg-splash-flash" />

      <div className="rpg-splash-center">
        <div className="rpg-splash-crest">
          <span className="rpg-splash-halo" />
          <span className="rpg-splash-ring-outer" />
          <span className="rpg-splash-ring-inner" />
          <span className="rpg-splash-emblem">
            <Compass className="h-9 w-9" strokeWidth={1.6} />
          </span>
        </div>
        <p className="rpg-splash-kicker">Interactive 2D Quest Worlds</p>
        <p className="rpg-splash-title">QuestLearn</p>
        <div className="rpg-splash-bar">
          <i />
        </div>
        <div className="rpg-splash-realms">
          <span>
            <b style={{ background: "#7dd3fc" }} /> Math
          </span>
          <span>
            <b style={{ background: "#86efac" }} /> Science
          </span>
          <span>
            <b style={{ background: "#d8b4fe" }} /> English
          </span>
        </div>
      </div>
    </div>
  );
}
