"use client";

import Image from "next/image";
import { useState, type CSSProperties, type MouseEvent } from "react";
import { CosmicVortex } from "@/shared/ui/cosmic-vortex";
import type { CharacterSlug, PlayableCharacterDefinition } from "../registry";
import "./hero-skill-showcase.css";

interface HeroSkillShowcaseProps {
  character: PlayableCharacterDefinition;
  performing: boolean;
  burstKey: number;
  onTriggerSkill: () => void;
}

const AMBIENT_MOTES = [
  { x: "-58px", delay: "0s", dur: "2.4s", size: "6px" },
  { x: "-26px", delay: "-0.8s", dur: "2.9s", size: "4px" },
  { x: "14px", delay: "-1.5s", dur: "2.6s", size: "5px" },
  { x: "52px", delay: "-0.4s", dur: "3.1s", size: "6px" },
  { x: "-42px", delay: "-1.9s", dur: "2.7s", size: "4px" },
  { x: "38px", delay: "-2.2s", dur: "2.5s", size: "5px" },
];

function SkillEffectOverlay({
  slug,
  effectTexturePath,
  effectColorHex,
}: {
  slug: CharacterSlug;
  effectTexturePath: string;
  effectColorHex: string;
}) {
  if (slug === "swordsman") {
    return (
      <>
        <span className="rpg-fx-ml-shockwave" />
        {/* Hit 1: Upward Diagonal Crystal Blade Swing */}
        <svg
          className="rpg-fx-sword-blade is-combo-1"
          viewBox="0 0 140 140"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <rect x="18" y="66" width="16" height="8" rx="2" fill="#92400E" />
          <rect x="34" y="54" width="8" height="32" rx="3" fill="#FACC15" />
          <path
            d="M42 62L126 70L42 78V62Z"
            fill="url(#heroSwordBlade)"
            stroke="#BAE6FD"
            strokeWidth="2.5"
          />
          <defs>
            <linearGradient
              id="heroSwordBlade"
              x1="42"
              y1="70"
              x2="126"
              y2="70"
              gradientUnits="userSpaceOnUse"
            >
              <stop stopColor="#E0F2FE" />
              <stop offset="0.55" stopColor="#7DD3FC" />
              <stop offset="1" stopColor="#FFFFFF" />
            </linearGradient>
          </defs>
        </svg>
        <svg
          className="rpg-fx-sword-arc is-combo-1"
          viewBox="0 0 180 180"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path
            d="M34 142C44 74 92 26 154 28C118 46 82 82 62 146L34 142Z"
            fill="url(#heroSwordSlash)"
          />
          <defs>
            <linearGradient
              id="heroSwordSlash"
              x1="34"
              y1="146"
              x2="154"
              y2="28"
              gradientUnits="userSpaceOnUse"
            >
              <stop stopColor="#38BDF8" stopOpacity="0.9" />
              <stop offset="0.55" stopColor="#BAE6FD" />
              <stop offset="1" stopColor="#FFFFFF" />
            </linearGradient>
          </defs>
        </svg>
        {/* Hit 2: Reverse Cross-Slash */}
        <svg
          className="rpg-fx-sword-arc is-combo-2"
          viewBox="0 0 180 180"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path
            d="M34 142C44 74 92 26 154 28C118 46 82 82 62 146L34 142Z"
            fill="url(#heroSwordSlash2)"
          />
          <defs>
            <linearGradient
              id="heroSwordSlash2"
              x1="34"
              y1="146"
              x2="154"
              y2="28"
              gradientUnits="userSpaceOnUse"
            >
              <stop stopColor="#FACC15" stopOpacity="0.9" />
              <stop offset="0.55" stopColor="#BAE6FD" />
              <stop offset="1" stopColor="#FFFFFF" />
            </linearGradient>
          </defs>
        </svg>
        {/* Hit 3: Heavy Finisher Cleave */}
        <svg
          className="rpg-fx-sword-arc is-combo-3"
          viewBox="0 0 180 180"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path
            d="M24 148C38 66 96 18 166 24C126 46 84 88 58 154L24 148Z"
            fill="url(#heroSwordSlash)"
          />
        </svg>
        <Image
          src={effectTexturePath}
          alt=""
          width={86}
          height={86}
          unoptimized
          className="rpg-fx-sword-spark"
        />
      </>
    );
  }

  if (slug === "mage") {
    return (
      <>
        <span className="rpg-fx-ml-shockwave" />
        <span className="rpg-fx-arcane-ring" />
        <span className="rpg-fx-arcane-ring is-outer" />
        <Image
          src={effectTexturePath}
          alt=""
          width={96}
          height={96}
          unoptimized
          className="rpg-fx-projectile"
        />
        <Image
          src={effectTexturePath}
          alt=""
          width={72}
          height={72}
          unoptimized
          className="rpg-fx-projectile is-second"
        />
      </>
    );
  }

  if (slug === "archer") {
    return (
      <>
        <span className="rpg-fx-ml-shockwave" />
        {[-18, 0, 18].map((offsetY, idx) => (
          <svg
            key={offsetY}
            className="rpg-fx-arrow-bolt"
            style={
              {
                marginTop: `${offsetY}px`,
                animationDelay: `${100 + idx * 85}ms`,
              } as CSSProperties
            }
            viewBox="0 0 160 44"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <path
              d="M10 22H132M116 8L146 22L116 36"
              stroke="#4ADE80"
              strokeWidth="4.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M28 14L52 22L28 30"
              stroke="#BBF7D0"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        ))}
        <Image
          src={effectTexturePath}
          alt=""
          width={96}
          height={96}
          unoptimized
          className="rpg-fx-projectile"
        />
      </>
    );
  }

  if (slug === "healer") {
    return (
      <>
        <span className="rpg-fx-ml-shockwave" />
        <span className="rpg-fx-light-pillar" />
        {[-52, -24, 18, 48].map((offsetX, idx) => (
          <span
            key={offsetX}
            className="rpg-fx-heal-mote"
            style={{
              left: `calc(50% + ${offsetX}px)`,
              animationDelay: `${idx * 90}ms`,
            }}
          />
        ))}
        <Image
          src={effectTexturePath}
          alt=""
          width={86}
          height={86}
          unoptimized
          className="rpg-fx-sword-spark"
        />
      </>
    );
  }

  if (slug === "scholar") {
    return (
      <>
        <span className="rpg-fx-ml-shockwave" />
        <span
          className="rpg-fx-knowledge-ring"
          style={{ borderColor: effectColorHex }}
        />
        <span className="rpg-fx-knowledge-ring delay" />
        <Image
          src={effectTexturePath}
          alt=""
          width={96}
          height={96}
          unoptimized
          className="rpg-fx-projectile"
        />
      </>
    );
  }

  return (
    <>
      <span className="rpg-fx-ml-shockwave" />
      <svg
        className="rpg-fx-drone"
        style={{ "--dx": "72px", "--dy": "-64px" } as React.CSSProperties}
        viewBox="0 0 36 36"
        fill="none"
      >
        <circle cx="18" cy="18" r="8" fill="#0F172A" stroke="#38BDF8" strokeWidth="2.5" />
        <circle cx="18" cy="18" r="3" fill="#BAE6FD" />
        <path d="M4 10H12M24 10H32M4 26H12M24 26H32" stroke="#7DD3FC" strokeWidth="2.5" strokeLinecap="round" />
      </svg>
      <svg
        className="rpg-fx-drone"
        style={{ "--dx": "-74px", "--dy": "-46px", animationDelay: "80ms" } as React.CSSProperties}
        viewBox="0 0 36 36"
        fill="none"
      >
        <circle cx="18" cy="18" r="8" fill="#0F172A" stroke="#38BDF8" strokeWidth="2.5" />
        <circle cx="18" cy="18" r="3" fill="#BAE6FD" />
        <path d="M4 10H12M24 10H32M4 26H12M24 26H32" stroke="#7DD3FC" strokeWidth="2.5" strokeLinecap="round" />
      </svg>
      <span
        className="rpg-fx-drone-laser"
        style={{ "--ly": "-44px" } as React.CSSProperties}
      />
      <span
        className="rpg-fx-drone-laser"
        style={{ "--ly": "-14px", animationDelay: "260ms" } as React.CSSProperties}
      />
      <span
        className="rpg-fx-drone-laser"
        style={{ "--ly": "14px", animationDelay: "360ms" } as React.CSSProperties}
      />
    </>
  );
}

export function HeroSkillShowcase({
  character,
  performing,
  burstKey,
  onTriggerSkill,
}: HeroSkillShowcaseProps) {
  const [tilt, setTilt] = useState<{ rx: number; ry: number }>({ rx: 0, ry: 0 });

  const spriteSrc =
    performing && character.slug !== "carl-manahan"
      ? character.poses.attack || character.portraitPath
      : character.portraitPath;

  function handleMouseMove(e: MouseEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({ rx: -ny * 12, ry: nx * 14 });
  }

  function handleMouseLeave() {
    setTilt({ rx: 0, ry: 0 });
  }

  return (
    <div
      className="rpg-hero-showcase cursor-pointer"
      data-performing={performing ? "true" : "false"}
      data-skill={character.slug}
      onClick={onTriggerSkill}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      style={
        {
          "--tilt-rx": `${tilt.rx}deg`,
          "--tilt-ry": `${tilt.ry}deg`,
        } as CSSProperties
      }
      title={`Click to preview ${character.attackStyle.label}`}
    >
      <CosmicVortex
        accentHex={character.attackStyle.effectColorHex}
        size="hero"
      />
      {/* Continuous ML-style 3D magic pedestal, aura pillar & rising motes */}
      <div className="rpg-ml-ambient-layer" aria-hidden="true">
        <span className="rpg-ml-aura-pillar" />
        <span className="rpg-ml-ground-shadow" />
        <span className="rpg-ml-pedestal-ring" />
        <span className="rpg-ml-pedestal-ring is-inner" />
        <span className="rpg-ml-orbit-ring-3d" />
        <span className="rpg-ml-orbit-ring-3d is-tilt-alt" />
        <span className="rpg-ml-orbit-wisp" />
        <span className="rpg-ml-orbit-wisp is-second" />
        {AMBIENT_MOTES.map((mote, i) => (
          <span
            key={i}
            className="rpg-ml-rising-mote"
            style={
              {
                "--mx": mote.x,
                "--mdelay": mote.delay,
                "--mdur": mote.dur,
                "--msize": mote.size,
              } as CSSProperties
            }
          />
        ))}
      </div>
      <div className="rpg-hero-tilt-stage">
        <Image
          src={spriteSrc}
          alt={`${character.name} full character preview`}
          width={340}
          height={340}
          className="rpg-hero-sprite"
          unoptimized
          priority
        />
      </div>
      {performing ? (
        <div key={burstKey} className="rpg-hero-fx-layer" aria-hidden="true">
          <span className="rpg-fx-speedlines" />
          <span className="rpg-fx-ultimate-flash" />
          <SkillEffectOverlay
            slug={character.slug}
            effectTexturePath={character.attackStyle.effectTexturePath}
            effectColorHex={character.attackStyle.effectColorHex}
          />
        </div>
      ) : null}
      <span className="rpg-character-plinth" />
    </div>
  );
}
