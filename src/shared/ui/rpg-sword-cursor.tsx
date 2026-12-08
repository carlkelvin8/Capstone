"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import "./rpg-sword-cursor.css";

interface SlashHitBurst {
  id: number;
  x: number;
  y: number;
}

const SPARK_ANGLES = [0, 60, 120, 180, 240, 300];

function isInteractiveElement(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  return Boolean(
    target.closest(
      'a, button, [role="button"], summary, select, label, [tabindex]:not([tabindex="-1"])'
    )
  );
}

function isTextInputElement(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  return Boolean(
    target.closest(
      'input[type="text"], input[type="email"], input[type="password"], input[type="search"], input[type="number"], textarea, [contenteditable="true"]'
    )
  );
}

export function RpgSwordCursor() {
  const pathname = usePathname();
  const isDashboardRoute =
    pathname.startsWith("/admin") || pathname.startsWith("/teacher");
  const pointerRef = useRef<HTMLDivElement>(null);
  const slashTimerRef = useRef<number | null>(null);
  const slashRafRef = useRef<number | null>(null);
  const burstTimersRef = useRef<Set<number>>(new Set());
  const burstSeqRef = useRef(0);
  const [enabled, setEnabled] = useState(false);
  const [bursts, setBursts] = useState<SlashHitBurst[]>([]);

  useEffect(() => {
    if (
      typeof window === "undefined" ||
      typeof window.matchMedia !== "function" ||
      /jsdom/i.test(navigator.userAgent)
    ) {
      return;
    }

    const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)");
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

    const syncCapability = () => {
      const active =
        !isDashboardRoute && finePointer.matches && !reducedMotion.matches;
      setEnabled(active);
      document.documentElement.classList.toggle(
        "rpg-sword-cursor-active",
        active
      );
    };

    syncCapability();
    finePointer.addEventListener("change", syncCapability);
    reducedMotion.addEventListener("change", syncCapability);

    return () => {
      finePointer.removeEventListener("change", syncCapability);
      reducedMotion.removeEventListener("change", syncCapability);
      document.documentElement.classList.remove("rpg-sword-cursor-active");
    };
  }, [isDashboardRoute]);

  useEffect(() => {
    if (!enabled) return;
    const pointer = pointerRef.current;
    if (!pointer) return;

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      const overText = isTextInputElement(e.target);
      pointer.style.transform = `translate3d(${e.clientX - 4}px, ${e.clientY - 4}px, 0)`;
      pointer.dataset.visible = overText ? "false" : "true";
      pointer.dataset.hover = isInteractiveElement(e.target) ? "true" : "false";
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === "touch" || e.button !== 0) return;
      pointer.style.transform = `translate3d(${e.clientX - 4}px, ${e.clientY - 4}px, 0)`;
      pointer.dataset.visible = isTextInputElement(e.target) ? "false" : "true";

      // Restart slash animation cleanly without forcing synchronous layout reflow
      pointer.dataset.slashing = "false";
      if (slashRafRef.current !== null) {
        window.cancelAnimationFrame(slashRafRef.current);
      }
      slashRafRef.current = window.requestAnimationFrame(() => {
        slashRafRef.current = null;
        if (pointerRef.current) {
          pointerRef.current.dataset.slashing = "true";
        }
      });

      if (slashTimerRef.current !== null) {
        window.clearTimeout(slashTimerRef.current);
      }
      slashTimerRef.current = window.setTimeout(() => {
        if (pointerRef.current) {
          pointerRef.current.dataset.slashing = "false";
        }
      }, 280);

      // Spawn Sword Hit Impact Burst at exact click coordinates
      burstSeqRef.current += 1;
      const id = burstSeqRef.current;
      setBursts((prev) => [...prev.slice(-4), { id, x: e.clientX, y: e.clientY }]);
      const burstTimer = window.setTimeout(() => {
        burstTimersRef.current.delete(burstTimer);
        setBursts((prev) => prev.filter((item) => item.id !== id));
      }, 400);
      burstTimersRef.current.add(burstTimer);
    };

    const onMouseLeave = () => {
      pointer.dataset.visible = "false";
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerdown", onPointerDown, { passive: true });
    document.addEventListener("mouseleave", onMouseLeave);

    const activeBurstTimers = burstTimersRef.current;
    return () => {
      if (slashTimerRef.current !== null) {
        window.clearTimeout(slashTimerRef.current);
      }
      if (slashRafRef.current !== null) {
        window.cancelAnimationFrame(slashRafRef.current);
      }
      for (const timer of activeBurstTimers) {
        window.clearTimeout(timer);
      }
      activeBurstTimers.clear();
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("mouseleave", onMouseLeave);
    };
  }, [enabled]);

  if (!enabled) return null;

  return (
    <div className="rpg-sword-cursor-layer" aria-hidden="true">
      {bursts.map((burst) => (
        <div
          key={burst.id}
          className="rpg-sword-hit-fx"
          style={{ transform: `translate3d(${burst.x}px, ${burst.y}px, 0)` }}
        >
          <span className="rpg-sword-hit-ring" />
          <svg
            className="rpg-sword-hit-arc"
            viewBox="0 0 84 84"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            {/* Crescent Sword Slash Wave */}
            <path
              d="M16 58C22 28 46 14 70 20C52 24 34 38 24 66L16 58Z"
              fill={`url(#slashWaveGrad-${burst.id})`}
            />
            {/* Crisp RPG Hit Cross */}
            <path
              d="M27 27L57 57M57 27L27 57"
              stroke="#FEF9C3"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
            <defs>
              <linearGradient
                id={`slashWaveGrad-${burst.id}`}
                x1="16"
                y1="62"
                x2="70"
                y2="18"
                gradientUnits="userSpaceOnUse"
              >
                <stop stopColor="#38BDF8" stopOpacity="0.95" />
                <stop offset="0.55" stopColor="#FEF08A" />
                <stop offset="1" stopColor="#FFFFFF" />
              </linearGradient>
            </defs>
          </svg>
          {SPARK_ANGLES.map((deg) => (
            <span
              key={deg}
              className="rpg-sword-hit-spark"
              style={{ "--spark-deg": `${deg}deg` } as React.CSSProperties}
            />
          ))}
        </div>
      ))}

      <div
        ref={pointerRef}
        className="rpg-sword-pointer"
        data-visible="false"
        data-hover="false"
        data-slashing="false"
      >
        <div className="rpg-sword-rig">
          <span className="rpg-sword-sparkle" />
          <svg
            className="rpg-sword-svg"
            viewBox="0 0 42 42"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            {/* Upper-left tip Crystal RPG Broadsword */}
            {/* Blade Light Facet */}
            <path
              d="M4 4L14 7L27 20L21 26L7 13L4 4Z"
              fill="url(#bladeLight)"
              stroke="#082F49"
              strokeWidth="1.2"
              strokeLinejoin="round"
            />
            {/* Blade Shadow Facet */}
            <path
              d="M4 4L7 14L20 27L24 23L4 4Z"
              fill="url(#bladeDark)"
              opacity="0.92"
            />
            {/* Enchanted Fuller Glint */}
            <path
              className="rpg-sword-glint"
              d="M6.5 6.5L21.5 21.5"
              stroke="#FFFFFF"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
            {/* Ornate Golden Crossguard */}
            <path
              d="M15.5 28.5L28.5 15.5L31.2 18.2L18.2 31.2L15.5 28.5Z"
              fill="url(#goldGuard)"
              stroke="#451A03"
              strokeWidth="1.15"
              strokeLinejoin="round"
            />
            {/* Center Sapphire Rune Gem */}
            <circle
              cx="23.4"
              cy="23.4"
              r="2.4"
              fill="#38BDF8"
              stroke="#FEF9C3"
              strokeWidth="0.9"
            />
            {/* Leather Grip */}
            <path
              d="M24.8 27.6L27.6 24.8L34.4 31.6L31.6 34.4L24.8 27.6Z"
              fill="#7C2D12"
              stroke="#271005"
              strokeWidth="1.1"
            />
            {/* Golden Pommel */}
            <circle
              cx="34.6"
              cy="34.6"
              r="3"
              fill="url(#goldGuard)"
              stroke="#451A03"
              strokeWidth="1.15"
            />
            <defs>
              <linearGradient
                id="bladeLight"
                x1="4"
                y1="4"
                x2="26"
                y2="25"
                gradientUnits="userSpaceOnUse"
              >
                <stop stopColor="#FFFFFF" />
                <stop offset="0.45" stopColor="#BAE6FD" />
                <stop offset="1" stopColor="#38BDF8" />
              </linearGradient>
              <linearGradient
                id="bladeDark"
                x1="4"
                y1="4"
                x2="23"
                y2="26"
                gradientUnits="userSpaceOnUse"
              >
                <stop stopColor="#E0F2FE" />
                <stop offset="1" stopColor="#0284C7" />
              </linearGradient>
              <linearGradient
                id="goldGuard"
                x1="16"
                y1="16"
                x2="35"
                y2="35"
                gradientUnits="userSpaceOnUse"
              >
                <stop stopColor="#FEF08A" />
                <stop offset="0.55" stopColor="#EAB308" />
                <stop offset="1" stopColor="#A16207" />
              </linearGradient>
            </defs>
          </svg>
        </div>
      </div>
    </div>
  );
}
