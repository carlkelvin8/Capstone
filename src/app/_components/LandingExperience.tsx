"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ALL_PLAYABLE_CHARACTERS } from "@/modules/characters/registry";

interface RealmShowcase {
  id: "knowledge-golem" | "eco-titan" | "grammar-wyrm";
  realmName: string;
  subject: string;
  bossName: string;
  bossPortrait: string;
  effectOrb: string;
  accentHex: string;
  glowRgba: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  summary: string;
  topics: string[];
}

const REALMS: RealmShowcase[] = [
  {
    id: "knowledge-golem",
    realmName: "Numberland Valley",
    subject: "Mathematics",
    bossName: "Knowledge Golem",
    bossPortrait: "/game/assets/bosses/knowledge-golem/portrait.png",
    effectOrb: "/game/assets/effects/energy-blue.png",
    accentHex: "#38BDF8",
    glowRgba: "rgba(56, 189, 248, 0.28)",
    question: "Which fraction covers the exact same part of a whole as 1/2?",
    options: ["2/4", "1/3", "3/5"],
    correctIndex: 0,
    explanation: "2 out of 4 equal parts is half of the whole.",
    summary:
      "Cross stone bridges, unlock fraction runes with Guide Maya, and test numerical reasoning against an ancient stone guardian.",
    topics: [
      "Equivalent fractions",
      "Multi-step word problems",
      "Number patterns",
    ],
  },
  {
    id: "eco-titan",
    realmName: "Verdant Canopy",
    subject: "Science",
    bossName: "Eco Titan",
    bossPortrait: "/game/assets/bosses/eco-titan/portrait.png",
    effectOrb: "/game/assets/effects/energy-green.png",
    accentHex: "#34D399",
    glowRgba: "rgba(52, 211, 153, 0.26)",
    question: "What gives green leaves the energy needed to make plant food?",
    options: ["Moonlight", "Sunlight", "Ocean tides"],
    correctIndex: 1,
    explanation: "Chlorophyll captures sunlight during photosynthesis.",
    summary:
      "Climb living timber platforms, sort food-web roles in interactive challenges, and restore balance to the forest guardian.",
    topics: [
      "Living ecosystems",
      "Photosynthesis & energy",
      "States of matter",
    ],
  },
  {
    id: "grammar-wyrm",
    realmName: "Lexicon Spire",
    subject: "English",
    bossName: "Grammar Wyrm",
    bossPortrait: "/game/assets/bosses/grammar-wyrm/portrait.png",
    effectOrb: "/game/assets/effects/energy-purple.png",
    accentHex: "#C084FC",
    glowRgba: "rgba(192, 132, 252, 0.28)",
    question:
      "Which word is the action verb in 'The purple dragon soared high'?",
    options: ["purple", "dragon", "soared"],
    correctIndex: 2,
    explanation: "'Soared' tells the action the dragon performed.",
    summary:
      "Piece together enchanted manuscripts, match context clues, and outwit the arcane dragon guarding the library spire.",
    topics: [
      "Context clues & reading",
      "Sentence structure",
      "Vivid vocabulary",
    ],
  },
];

const QUEST_STEPS = [
  {
    step: "1",
    title: "Explore the 2D world & meet your mentor",
    detail:
      "Students run and jump across subject-themed Tiled maps using keyboard or touch controls to receive structured quest goals from in-world guides.",
    badge: "Phaser 2D World",
    sprite: "/game/assets/characters/swordsman/portrait.png",
    accent: "#38BDF8",
  },
  {
    step: "2",
    title: "Study guided, bite-sized lessons",
    detail:
      "Before any test begins, learners read teacher-authored lessons with clear examples, visual diagrams, and curated classroom resources.",
    badge: "Structured Lesson",
    sprite: "/game/assets/characters/scholar/portrait.png",
    accent: "#60A5FA",
  },
  {
    step: "3",
    title: "Practice inside interactive mini-games",
    detail:
      "Reusable Multiple Choice, Matching, and Sorting challenges let students test concepts with instant feedback and keyboard-accessible controls.",
    badge: "Skill Practice",
    sprite: "/game/assets/characters/archer/portrait.png",
    accent: "#34D399",
  },
  {
    step: "4",
    title: "Face the subject guardian in a Boss Trial",
    detail:
      "Formative and summative quizzes come alive as animated RPG encounters—while server-verified academic scores always determine mastery and XP.",
    badge: "Verified Mastery",
    sprite: "/game/assets/bosses/knowledge-golem/portrait.png",
    accent: "#F5B731",
  },
] as const;

const PARADE_CAST = [
  {
    name: "Swordsman",
    role: "Playable Adventurer",
    trait: "Courage & determination",
    src: "/game/assets/characters/swordsman/portrait.png",
    accent: "#38BDF8",
  },
  {
    name: "Knowledge Golem",
    role: "Mathematics Guardian",
    trait: "Numberland Valley Boss",
    src: "/game/assets/bosses/knowledge-golem/portrait.png",
    accent: "#38BDF8",
  },
  {
    name: "Mage",
    role: "Playable Adventurer",
    trait: "Curiosity & creativity",
    src: "/game/assets/characters/mage/portrait.png",
    accent: "#C084FC",
  },
  {
    name: "Eco Titan",
    role: "Science Guardian",
    trait: "Verdant Canopy Boss",
    src: "/game/assets/bosses/eco-titan/portrait.png",
    accent: "#34D399",
  },
  {
    name: "Archer",
    role: "Playable Adventurer",
    trait: "Focus & precision",
    src: "/game/assets/characters/archer/portrait.png",
    accent: "#34D399",
  },
  {
    name: "Grammar Wyrm",
    role: "English Guardian",
    trait: "Lexicon Spire Boss",
    src: "/game/assets/bosses/grammar-wyrm/portrait.png",
    accent: "#C084FC",
  },
  {
    name: "Healer",
    role: "Playable Adventurer",
    trait: "Support & perseverance",
    src: "/game/assets/characters/healer/portrait.png",
    accent: "#F5B731",
  },
  {
    name: "Scholar",
    role: "Playable Adventurer",
    trait: "Problem-solving & logic",
    src: "/game/assets/characters/scholar/portrait.png",
    accent: "#60A5FA",
  },
];

const ARENA_STARS = [
  { top: "14%", left: "18%", size: 4, delay: "0s" },
  { top: "24%", left: "44%", size: 3, delay: "0.9s" },
  { top: "16%", left: "68%", size: 4, delay: "1.6s" },
  { top: "36%", left: "31%", size: 3, delay: "2.1s" },
  { top: "30%", left: "56%", size: 3, delay: "0.4s" },
] as const;

export function LandingExperience() {
  const rootRef = useRef<HTMLDivElement | null>(null);

  const [heroIndex, setHeroIndex] = useState(0);
  const [realmIndex, setRealmIndex] = useState(0);
  const [bossHp, setBossHp] = useState(100);
  const [strikeKey, setStrikeKey] = useState(0);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [feedbackState, setFeedbackState] = useState<{
    correct: boolean;
    text: string;
  } | null>(null);
  const [activeQuestStep, setActiveQuestStep] = useState(0);

  const activeHero =
    ALL_PLAYABLE_CHARACTERS[heroIndex] ?? ALL_PLAYABLE_CHARACTERS[0]!;
  const activeRealm = REALMS[realmIndex] ?? REALMS[0]!;

  // GPU-friendly pointer tracking + scroll-triggered section reveals
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;

    const prefersReduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    // Reveal sections smoothly on scroll
    const revealNodes = Array.from(el.querySelectorAll<HTMLElement>(".ql-reveal"));
    if (prefersReduced || typeof IntersectionObserver === "undefined") {
      revealNodes.forEach((node) => node.setAttribute("data-visible", "true"));
    } else {
      const observer = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (entry.isIntersecting) {
              entry.target.setAttribute("data-visible", "true");
              observer.unobserve(entry.target);
            }
          }
        },
        { threshold: 0.12, rootMargin: "0px 0px -40px 0px" }
      );
      revealNodes.forEach((node) => observer.observe(node));

      let rafId = 0;
      let targetX = 0;
      let targetY = 0;

      const flush = () => {
        rafId = 0;
        el.style.setProperty("--mx", targetX.toFixed(3));
        el.style.setProperty("--my", targetY.toFixed(3));
      };

      const onPointerMove = (e: PointerEvent) => {
        targetX = (e.clientX / window.innerWidth - 0.5) * 2;
        targetY = (e.clientY / window.innerHeight - 0.5) * 2;
        if (!rafId) rafId = window.requestAnimationFrame(flush);
      };

      window.addEventListener("pointermove", onPointerMove, { passive: true });

      return () => {
        observer.disconnect();
        window.removeEventListener("pointermove", onPointerMove);
        if (rafId) window.cancelAnimationFrame(rafId);
      };
    }
  }, []);

  function handleSelectRealm(nextIdx: number) {
    setRealmIndex(nextIdx);
    setBossHp(100);
    setSelectedOption(null);
    setFeedbackState(null);
  }

  function handleAnswerTrial(optionIndex: number) {
    setSelectedOption(optionIndex);
    const isCorrect = optionIndex === activeRealm.correctIndex;
    if (isCorrect) {
      setStrikeKey((k) => k + 1);
      setBossHp((hp) => (hp <= 35 ? 100 : hp - 35));
      setFeedbackState({
        correct: true,
        text: `Direct hit! ${activeRealm.explanation}`,
      });
    } else {
      setFeedbackState({
        correct: false,
        text: "Not quite—try another choice to launch your strike!",
      });
    }
  }

  return (
    <div
      ref={rootRef}
      style={
        {
          "--mx": "0",
          "--my": "0",
        } as React.CSSProperties
      }
      className="relative min-h-screen overflow-x-clip bg-[#080D1A] text-[#F8FAFC] selection:bg-[#F5B731] selection:text-[#080D1A]"
    >
      {/* Ambient Layered Starlight & Shifting Realm Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      >
        <div
          className="absolute -top-44 left-1/4 h-[34rem] w-[34rem] rounded-full blur-[130px] transition-colors duration-700"
          style={{ backgroundColor: activeRealm.glowRgba }}
        />
        <div
          className="absolute right-[-10%] top-[28%] h-[28rem] w-[28rem] rounded-full blur-[140px] transition-colors duration-700"
          style={{
            backgroundColor: `${activeHero.attackStyle.effectColorHex}22`,
          }}
        />
        <div
          className="absolute inset-0 opacity-[0.14]"
          style={{
            backgroundImage:
              "radial-gradient(#94A3B8 1px, transparent 1px), radial-gradient(#38BDF8 1px, transparent 1px)",
            backgroundSize: "48px 48px, 96px 96px",
            backgroundPosition: "0 0, 24px 24px",
          }}
        />
      </div>

      {/* Top Navigation */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#080D1A]/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-5 sm:px-8">
          <Link href="/" className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-[#111B33] p-1.5 shadow-inner">
              <Image
                src="/game/assets/ui/shield-emblem.png"
                alt="QuestLearn crest"
                width={26}
                height={26}
                unoptimized
                style={{ imageRendering: "pixelated" }}
                className="h-6 w-6 object-contain"
              />
            </div>
            <span className="font-display text-lg font-bold tracking-tight text-white">
              QuestLearn
            </span>
          </Link>

          <nav className="hidden items-center gap-8 text-sm font-medium text-[#94A3B8] md:flex">
            <a href="#quest-loop" className="transition-colors hover:text-white">
              How quests work
            </a>
            <a href="#realms" className="transition-colors hover:text-white">
              Subject realms
            </a>
            <a href="#teachers" className="transition-colors hover:text-white">
              For classrooms
            </a>
          </nav>

          <div className="flex items-center gap-3">
            <Link
              href="/login"
              className="rounded-lg px-3.5 py-2 text-sm font-medium text-[#E2E8F0] transition-colors hover:bg-white/10 hover:text-white"
            >
              Sign in
            </Link>
            <Link
              href="/register"
              className="rounded-lg bg-[#F5B731] px-4 py-2 text-sm font-semibold text-[#080D1A] shadow-[0_0_24px_rgba(245,183,49,0.35)] transition-transform hover:-translate-y-0.5 hover:bg-[#fbbf24]"
            >
              Start playing
            </Link>
          </div>
        </div>
      </header>

      {/* HERO: Tightly Balanced Above-the-Fold Composition + Overflowing Battle Stage */}
      <section className="relative z-10 mx-auto max-w-7xl px-5 pb-16 pt-8 sm:px-8 lg:pb-24 lg:pt-14">
        <div className="grid items-center gap-12 lg:grid-cols-12 lg:gap-10">
          {/* Left Column: Editorial Headline + CTAs + 5-Hero Party Dock */}
          <div className="space-y-6 lg:col-span-6">
            <div className="inline-flex items-center gap-2.5 rounded-full border border-white/15 bg-[#111B33]/90 px-3.5 py-1.5 text-xs font-medium text-[#CBD5E1]">
              <span
                className="h-2 w-2 rounded-full transition-colors duration-300"
                style={{ backgroundColor: activeRealm.accentHex }}
              />
              <span>K–12 interactive 2D worlds, quests, and boss trials</span>
            </div>

            <h1 className="font-display text-[2.5rem] font-extrabold leading-[0.98] tracking-[-0.035em] text-white sm:text-5xl xl:text-[4rem]">
              Turn schoolwork into a living 2D adventure.
            </h1>

            <p className="max-w-lg text-base leading-relaxed text-[#94A3B8]">
              Students pick a pixel-art hero, explore side-scrolling subject
              worlds, master guided lessons, and test what they learned in
              animated boss encounters—all backed by teacher-controlled
              curriculum and verified grading.
            </p>

            <div className="flex flex-wrap items-center gap-3.5">
              <Link
                href="/register"
                className="inline-flex h-11 items-center justify-center rounded-xl bg-[#F5B731] px-6 text-sm font-bold text-[#080D1A] shadow-[0_10px_28px_rgba(245,183,49,0.32)] transition-all hover:-translate-y-0.5 hover:bg-[#fbbf24] sm:h-12 sm:text-base"
              >
                Create student account
              </Link>
              <Link
                href="/login"
                className="inline-flex h-11 items-center justify-center rounded-xl border border-white/15 bg-[#111B33]/80 px-6 text-sm font-semibold text-white transition-colors hover:border-white/30 hover:bg-[#182646] sm:h-12 sm:text-base"
              >
                Sign in to portal
              </Link>
            </div>

            {/* Aligned Single-Row 5-Hero Selector */}
            <div className="space-y-2.5 pt-2">
              <div className="flex items-center justify-between text-xs text-[#94A3B8]">
                <span>
                  Active hero:{" "}
                  <strong className="text-white">{activeHero.name}</strong> (
                  {activeHero.attackStyle.label})
                </span>
                <span className="hidden sm:inline">Equal physics &amp; rewards</span>
              </div>

              <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                {ALL_PLAYABLE_CHARACTERS.map((char, idx) => {
                  const selected = idx === heroIndex;
                  return (
                    <button
                      key={char.slug}
                      type="button"
                      onClick={() => setHeroIndex(idx)}
                      className={`group relative flex flex-col items-center justify-center gap-1 rounded-xl border px-2 py-2.5 text-center transition-all duration-200 ${
                        selected
                          ? "border-[#F5B731] bg-[#162342] shadow-[0_0_22px_rgba(245,183,49,0.2)] -translate-y-0.5"
                          : "border-white/10 bg-[#0E162B]/80 hover:-translate-y-0.5 hover:border-white/25 hover:bg-[#131E3A]"
                      }`}
                    >
                      <Image
                        src={char.portraitPath}
                        alt={char.name}
                        width={40}
                        height={40}
                        unoptimized
                        style={{ imageRendering: "pixelated" }}
                        className="h-9 w-9 object-contain transition-transform duration-200 group-hover:scale-110"
                      />
                      <p className="text-xs font-semibold leading-tight text-white">
                        {char.name}
                      </p>
                      <p className="text-[10px] leading-none text-[#94A3B8]">
                        {char.slug === "swordsman"
                          ? "Valor"
                          : char.slug === "mage"
                            ? "Arcane"
                            : char.slug === "archer"
                              ? "Precision"
                              : char.slug === "healer"
                                ? "Radiant"
                                : "Wisdom"}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right Column: Overflowing 2D Interactive Battle Stage */}
          <div className="relative lg:col-span-6 lg:pl-2">
            {/* Main Stage Card — Pointer 3D Perspective + Clean Top/Right Overflow */}
            <div
              className="relative rounded-3xl border border-[#243660] bg-gradient-to-b from-[#13203D] via-[#0D172E] to-[#091022] p-5 shadow-[0_30px_90px_rgba(0,0,0,0.65)] transition-transform duration-300 sm:p-6"
              style={{
                transform:
                  "perspective(1100px) rotateY(calc(var(--mx) * -2deg)) rotateX(calc(var(--my) * 1.6deg))",
              }}
            >
              {/* Realm Switcher Header */}
              <div className="relative z-20 flex flex-wrap items-center justify-between gap-2 pb-3.5">
                <div className="flex flex-wrap gap-1.5">
                  {REALMS.map((r, i) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => handleSelectRealm(i)}
                      className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-all ${
                        i === realmIndex
                          ? "bg-white text-[#080D1A] shadow"
                          : "bg-white/5 text-[#94A3B8] hover:bg-white/10 hover:text-white"
                      }`}
                    >
                      {r.subject}
                    </button>
                  ))}
                </div>
                <span className="font-mono text-xs text-[#94A3B8]">
                  {activeRealm.realmName}
                </span>
              </div>

              {/* Dedicated HP HUD Strip — 100% unobstructed above sprites */}
              <div className="relative z-20 grid grid-cols-2 gap-3 pb-3">
                <div className="rounded-xl border border-white/10 bg-[#080D1A]/85 px-3 py-2">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-semibold">
                    <span className="truncate text-emerald-300">
                      {activeHero.name}
                    </span>
                    <span className="font-mono text-white/80">100/100 HP</span>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                    <div className="h-full w-full bg-emerald-400" />
                  </div>
                </div>

                <div className="rounded-xl border border-white/10 bg-[#080D1A]/85 px-3 py-2">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-semibold">
                    <span
                      className="truncate"
                      style={{ color: activeRealm.accentHex }}
                    >
                      {activeRealm.bossName}
                    </span>
                    <span className="font-mono text-white/80">
                      {bossHp}/100 HP
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full bg-rose-500 transition-all duration-500"
                      style={{ width: `${bossHp}%` }}
                    />
                  </div>
                </div>
              </div>

              {/* Battle Arena Viewport */}
              <div className="relative mt-2 h-60 rounded-2xl border border-white/10 bg-gradient-to-b from-[#17284E]/80 via-[#101C38] to-[#0B1325] sm:h-64">
                {/* Twinkling Arena Starlight */}
                {ARENA_STARS.map((star, idx) => (
                  <span
                    key={idx}
                    aria-hidden="true"
                    className="ql-animate-twinkle pointer-events-none absolute rounded-full bg-white/80"
                    style={{
                      top: star.top,
                      left: star.left,
                      width: `${star.size}px`,
                      height: `${star.size}px`,
                      animationDelay: star.delay,
                    }}
                  />
                ))}

                {/* Ambient Horizon Glow */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-10 bottom-8 h-24 rounded-full blur-2xl transition-colors duration-500"
                  style={{ backgroundColor: activeRealm.glowRgba }}
                />

                {/* Stone Arena Ground Platform with crisp tile highlight */}
                <div className="absolute inset-x-0 bottom-0 h-11 rounded-b-2xl border-t-4 border-[#365085] bg-[#162340]" />

                {/* Grounded Elliptical Shadows directly beneath boots & boss feet */}
                <div
                  aria-hidden="true"
                  className="ql-animate-aura pointer-events-none absolute bottom-5 left-9 h-3.5 w-24 rounded-full blur-[2px] sm:left-11 sm:w-28"
                  style={{
                    background: `radial-gradient(closest-side, ${activeHero.attackStyle.effectColorHex}66, rgba(0,0,0,0.75))`,
                  }}
                />
                <div
                  aria-hidden="true"
                  className="ql-animate-aura pointer-events-none absolute bottom-4 right-5 h-4 w-40 rounded-full blur-[3px] sm:right-6 sm:w-48"
                  style={{
                    background: `radial-gradient(closest-side, ${activeRealm.accentHex}66, rgba(0,0,0,0.8))`,
                  }}
                />

                {/* Strike Energy Projectile & Impact Flash Ring */}
                {strikeKey > 0 ? (
                  <>
                    <div
                      key={`beam-${strikeKey}`}
                      aria-hidden="true"
                      className="ql-animate-beam pointer-events-none absolute left-[24%] top-[54%] z-30 flex items-center"
                    >
                      <div
                        className="h-3.5 w-24 rounded-full"
                        style={{
                          background: `linear-gradient(90deg, transparent, ${activeHero.attackStyle.effectColorHex}, #ffffff)`,
                          boxShadow: `0 0 24px ${activeHero.attackStyle.effectColorHex}`,
                        }}
                      />
                    </div>
                    <div
                      key={`ring-${strikeKey}`}
                      aria-hidden="true"
                      className="ql-animate-impact-ring pointer-events-none absolute right-24 top-[48%] z-30 h-20 w-20 rounded-full border-2"
                      style={{
                        borderColor: activeHero.attackStyle.effectColorHex,
                        boxShadow: `0 0 24px ${activeHero.attackStyle.effectColorHex}`,
                      }}
                    />
                    <div
                      key={`xp-${strikeKey}`}
                      className="ql-animate-xp-pop pointer-events-none absolute right-14 top-4 z-30 rounded-full bg-[#F5B731] px-3 py-1 font-mono text-xs font-bold text-[#080D1A] shadow-lg"
                    >
                      +60 XP · Hit!
                    </div>
                  </>
                ) : null}

                {/* Playable Hero — grounded cleanly on platform, slight left edge bleed */}
                <div
                  key={`hero-${activeHero.slug}-${strikeKey}`}
                  className={`pointer-events-none absolute -left-2 bottom-6 z-20 sm:-left-4 ${
                    strikeKey > 0
                      ? "ql-animate-hero-lunge"
                      : "ql-animate-float-delayed"
                  }`}
                >
                  <Image
                    src={activeHero.portraitPath}
                    alt={activeHero.name}
                    width={168}
                    height={168}
                    unoptimized
                    priority
                    style={{ imageRendering: "pixelated" }}
                    className="h-36 w-36 object-contain drop-shadow-[0_14px_18px_rgba(0,0,0,0.65)] sm:h-40 sm:w-40"
                  />
                </div>

                {/* Towering Subject Boss — grounded cleanly on platform & overflows right edge */}
                <div
                  key={`boss-${activeRealm.id}-${strikeKey}`}
                  className={`pointer-events-none absolute -right-4 bottom-5 z-20 sm:-right-8 ${
                    strikeKey > 0 ? "ql-animate-boss-hit" : "ql-animate-float"
                  }`}
                >
                  <Image
                    src={activeRealm.bossPortrait}
                    alt={activeRealm.bossName}
                    width={272}
                    height={272}
                    unoptimized
                    priority
                    style={{ imageRendering: "pixelated" }}
                    className="h-56 w-56 object-contain drop-shadow-[0_20px_28px_rgba(0,0,0,0.75)] sm:h-68 sm:w-68"
                  />
                </div>
              </div>

              {/* Interactive Live Trial Prompt */}
              <div className="relative z-20 mt-4 rounded-2xl border border-white/10 bg-[#080D1A]/90 p-4">
                <div className="flex items-center justify-between gap-2 text-xs text-[#94A3B8]">
                  <span>Try a live question strike right now:</span>
                  <span className="font-mono text-[11px] text-[#F5B731]">
                    Interactive preview
                  </span>
                </div>
                <p className="mt-1.5 text-sm font-semibold text-white">
                  {activeRealm.question}
                </p>
                <div className="mt-3 grid grid-cols-3 gap-2">
                  {activeRealm.options.map((opt, idx) => {
                    const isSelected = selectedOption === idx;
                    const isRight = idx === activeRealm.correctIndex;
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => handleAnswerTrial(idx)}
                        className={`rounded-xl border px-3 py-2 text-xs font-semibold transition-all duration-200 hover:-translate-y-0.5 ${
                          isSelected && isRight
                            ? "border-emerald-400 bg-emerald-500/20 text-emerald-200"
                            : isSelected && !isRight
                              ? "border-amber-400/70 bg-amber-500/15 text-amber-200"
                              : "border-white/15 bg-[#121D38] text-white hover:border-[#F5B731] hover:bg-[#19284D]"
                        }`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
                {feedbackState ? (
                  <p
                    role="status"
                    className={`mt-2.5 text-xs font-medium ${
                      feedbackState.correct
                        ? "text-emerald-300"
                        : "text-amber-300"
                    }`}
                  >
                    {feedbackState.text}
                  </p>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 2: Full-Bleed Overflowing Cast & Guardian Kinetic Parade */}
      <section
        aria-label="Playable heroes and subject guardians"
        className="ql-reveal relative z-10 border-y border-white/10 bg-[#0B1224]/90 py-16"
      >
        <div className="mx-auto mb-10 flex max-w-7xl flex-wrap items-end justify-between gap-4 px-5 sm:px-8">
          <div>
            <h2 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Five heroes, three guardians, zero pay-to-win stats.
            </h2>
            <p className="mt-1 text-sm text-[#94A3B8]">
              Every adventurer moves, jumps, and earns rewards on equal
              footing—so students pick the hero they love.
            </p>
          </div>
          <span className="text-xs text-[#94A3B8]">
            Hover track to pause &amp; inspect
          </span>
        </div>

        {/* Full-bleed marquee with centered top-overflowing sprites */}
        <div className="overflow-x-clip pt-12">
          <div className="ql-marquee-track-left gap-6 px-3">
            {[...PARADE_CAST, ...PARADE_CAST].map((item, idx) => (
              <div
                key={`${item.name}-${idx}`}
                className="group relative flex w-60 shrink-0 flex-col items-center rounded-2xl border border-white/10 bg-[#111B33] px-5 pb-5 pt-20 text-center transition-all duration-300 hover:-translate-y-1 hover:border-white/25"
              >
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute left-1/2 top-2 h-20 w-20 -translate-x-1/2 rounded-full opacity-35 blur-xl transition-opacity duration-300 group-hover:opacity-80"
                  style={{ backgroundColor: item.accent }}
                />
                <div className="pointer-events-none absolute -top-12 left-1/2 -translate-x-1/2 transition-transform duration-300 group-hover:-translate-y-2 group-hover:scale-110">
                  <Image
                    src={item.src}
                    alt={item.name}
                    width={116}
                    height={116}
                    unoptimized
                    style={{ imageRendering: "pixelated" }}
                    className="h-28 w-28 object-contain drop-shadow-[0_12px_14px_rgba(0,0,0,0.6)]"
                  />
                </div>
                <p
                  className="text-[11px] font-semibold"
                  style={{ color: item.accent }}
                >
                  {item.role}
                </p>
                <h3 className="mt-0.5 font-display text-lg font-bold text-white">
                  {item.name}
                </h3>
                <p className="mt-1 text-xs text-[#94A3B8]">{item.trait}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* SECTION 3: Interactive 4-Step Quest Loop */}
      <section
        id="quest-loop"
        className="ql-reveal relative z-10 mx-auto max-w-7xl px-5 py-24 sm:px-8"
      >
        <div className="max-w-2xl">
          <h2 className="font-display text-3xl font-extrabold tracking-tight text-white sm:text-5xl">
            One connected loop from lesson to mastery.
          </h2>
          <p className="mt-3 text-base text-[#94A3B8]">
            Quests aren&apos;t random quizzes slapped onto a game. Every quest
            guides students through instruction, practice, and verified
            assessment in order.
          </p>
        </div>

        <div className="mt-12 grid items-stretch gap-10 lg:grid-cols-12">
          <div className="space-y-3 lg:col-span-6">
            {QUEST_STEPS.map((item, idx) => {
              const active = idx === activeQuestStep;
              return (
                <button
                  key={item.step}
                  type="button"
                  onClick={() => setActiveQuestStep(idx)}
                  className={`w-full rounded-2xl border p-5 text-left transition-all duration-200 ${
                    active
                      ? "border-[#38BDF8]/60 bg-[#13203D] shadow-[0_16px_40px_rgba(0,0,0,0.35)]"
                      : "border-white/10 bg-[#0D162C]/60 hover:border-white/20 hover:bg-[#111B33]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg font-mono text-xs font-bold text-[#080D1A]"
                        style={{ backgroundColor: item.accent }}
                      >
                        {item.step}
                      </span>
                      <h3 className="font-display text-base font-bold text-white sm:text-lg">
                        {item.title}
                      </h3>
                    </div>
                    <span className="hidden shrink-0 rounded-full border border-white/10 bg-white/5 px-2.5 py-0.5 text-[11px] text-[#CBD5E1] sm:inline">
                      {item.badge}
                    </span>
                  </div>
                  <p className="mt-2.5 pl-10 text-sm leading-relaxed text-[#94A3B8]">
                    {item.detail}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Overflowing Stage Preview with crisp transition on stage change */}
          <div className="relative flex lg:col-span-6">
            <div
              key={activeQuestStep}
              className="ql-animate-stage-enter relative flex w-full flex-col justify-between overflow-visible rounded-3xl border border-[#243660] bg-gradient-to-br from-[#142242] to-[#0A1224] p-7 sm:p-9"
            >
              <div className="ql-animate-float pointer-events-none absolute -right-3 -top-14 z-20 sm:-right-6 sm:-top-16">
                <Image
                  src={QUEST_STEPS[activeQuestStep]!.sprite}
                  alt={QUEST_STEPS[activeQuestStep]!.title}
                  width={176}
                  height={176}
                  unoptimized
                  style={{ imageRendering: "pixelated" }}
                  className="h-36 w-36 object-contain drop-shadow-[0_18px_24px_rgba(0,0,0,0.7)] sm:h-44 sm:w-44"
                />
              </div>

              <div className="pr-24 sm:pr-32">
                <span
                  className="inline-block rounded-lg px-2.5 py-1 font-mono text-xs font-bold text-[#080D1A]"
                  style={{
                    backgroundColor: QUEST_STEPS[activeQuestStep]!.accent,
                  }}
                >
                  Stage {QUEST_STEPS[activeQuestStep]!.step} of 4
                </span>

                <h3 className="mt-4 font-display text-2xl font-bold leading-snug text-white sm:text-3xl">
                  {QUEST_STEPS[activeQuestStep]!.title}
                </h3>

                <p className="mt-3 text-sm leading-relaxed text-[#CBD5E1]">
                  {QUEST_STEPS[activeQuestStep]!.detail}
                </p>
              </div>

              {/* Simulated In-Game Checklist Preview */}
              <div className="mt-7 space-y-2.5 rounded-2xl border border-white/10 bg-[#080D1A]/85 p-4">
                {[
                  "Talk to World Mentor in Numberland Valley",
                  "Complete guided lesson: Understanding Equal Parts",
                  "Score 70%+ in Fraction Builder Sprint mini-game",
                  "Pass Knowledge Golem Boss Trial (+100 XP)",
                ].map((label, i) => {
                  const done = i <= activeQuestStep;
                  return (
                    <div
                      key={label}
                      className="flex items-center justify-between gap-3 rounded-xl border border-white/5 bg-white/[0.03] px-3.5 py-2.5 text-xs transition-colors"
                    >
                      <span
                        className={
                          done ? "font-semibold text-white" : "text-[#94A3B8]"
                        }
                      >
                        {label}
                      </span>
                      <span
                        className={`shrink-0 rounded-md px-2 py-0.5 font-mono text-[11px] ${
                          done
                            ? "bg-emerald-400/20 text-emerald-300"
                            : "bg-white/5 text-[#64748B]"
                        }`}
                      >
                        {done ? "Ready" : "Locked"}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 4: Three Subject Realms — Optically Aligned Boss Horizon */}
      <section
        id="realms"
        className="ql-reveal relative z-10 border-t border-white/10 bg-[#0A1122] py-24"
      >
        <div className="mx-auto max-w-7xl px-5 sm:px-8">
          <div className="max-w-2xl">
            <h2 className="font-display text-3xl font-extrabold tracking-tight text-white sm:text-5xl">
              Three academic realms ready out of the box.
            </h2>
            <p className="mt-3 text-base text-[#94A3B8]">
              Teachers assign quests to specific classes and match assessments
              to subject guardians—or configure custom bosses through the admin
              portal.
            </p>
          </div>

          <div className="mt-24 grid gap-16 md:grid-cols-3 md:gap-8">
            {REALMS.map((realm, idx) => (
              <div
                key={realm.id}
                className="group relative flex flex-col justify-between rounded-3xl border border-white/10 bg-[#111B33] p-6 pt-32 transition-all duration-300 hover:-translate-y-1.5 hover:border-white/25"
              >
                {/* Radial Glow */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute left-1/2 top-0 h-28 w-28 -translate-x-1/2 -translate-y-1/3 rounded-full opacity-45 blur-2xl transition-opacity duration-300 group-hover:opacity-90"
                  style={{ backgroundColor: realm.accentHex }}
                />

                {/* Guardian Boss aligned to exact baseline across all 3 columns */}
                <div
                  className="ql-animate-float pointer-events-none absolute -top-20 left-1/2 flex h-44 w-44 -translate-x-1/2 items-end justify-center"
                  style={{ animationDelay: `${idx * 0.45}s` }}
                >
                  <Image
                    src={realm.bossPortrait}
                    alt={realm.bossName}
                    width={176}
                    height={176}
                    unoptimized
                    style={{ imageRendering: "pixelated" }}
                    className="h-44 w-44 object-contain drop-shadow-[0_18px_20px_rgba(0,0,0,0.75)] transition-transform duration-300 group-hover:scale-105"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs">
                    <span
                      className="font-semibold"
                      style={{ color: realm.accentHex }}
                    >
                      {realm.subject}
                    </span>
                    <span className="font-mono text-[#94A3B8]">
                      {realm.bossName}
                    </span>
                  </div>

                  <h3 className="mt-1.5 font-display text-2xl font-bold text-white">
                    {realm.realmName}
                  </h3>

                  <p className="mt-2.5 text-sm leading-relaxed text-[#94A3B8]">
                    {realm.summary}
                  </p>
                </div>

                <ul className="mt-6 space-y-2 border-t border-white/10 pt-4 text-xs text-[#CBD5E1]">
                  {realm.topics.map((topic) => (
                    <li key={topic} className="flex items-center gap-2">
                      <span
                        className="h-1.5 w-1.5 shrink-0 rounded-full"
                        style={{ backgroundColor: realm.accentHex }}
                      />
                      <span>{topic}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* SECTION 5: Classroom Architecture & Teacher Control */}
      <section
        id="teachers"
        className="ql-reveal relative z-10 mx-auto max-w-7xl px-5 py-24 sm:px-8"
      >
        <div className="grid items-start gap-10 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <h2 className="font-display text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
              Playful for students. Structured for teachers.
            </h2>
            <p className="mt-3 text-base leading-relaxed text-[#94A3B8]">
              Game animations never get in the way of academic integrity.
              Teachers author content without writing code, and every XP point
              or grade is verified on the server.
            </p>
          </div>

          <div className="grid gap-5 sm:grid-cols-2 lg:col-span-7">
            <div className="rounded-2xl border border-white/10 bg-[#111B33]/80 p-6 transition-colors hover:border-white/20">
              <h3 className="font-display text-lg font-bold text-white">
                No-code Learning CMS
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#94A3B8]">
                Create learning units, guided lessons, mini-games, quests, and
                boss-fight assessments from dedicated forms with live previews
                and version snapshots.
              </p>
            </div>

            <div className="rounded-2xl border border-white/10 bg-[#111B33]/80 p-6 transition-colors hover:border-white/20">
              <h3 className="font-display text-lg font-bold text-white">
                Academic score comes first
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#94A3B8]">
                Visual HP bars make quizzes exciting, while actual pass/fail
                outcomes strictly follow teacher-configured passing percentages
                and server-side grading.
              </p>
            </div>

            <div className="rounded-2xl border border-white/10 bg-[#111B33]/80 p-6 transition-colors hover:border-white/20">
              <h3 className="font-display text-lg font-bold text-white">
                Class &amp; student analytics
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#94A3B8]">
                Track classroom completion rates, individual attempt histories,
                and incomplete activities across enrolled sections in real time.
              </p>
            </div>

            <div className="rounded-2xl border border-white/10 bg-[#111B33]/80 p-6 transition-colors hover:border-white/20">
              <h3 className="font-display text-lg font-bold text-white">
                Protected reward ledger
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#94A3B8]">
                Idempotent XP transactions and configurable level thresholds
                prevent duplicate badge grants or client-side score tampering.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* FINALE CTA: Synchronized 5-Hero Wave Horizon */}
      <section className="ql-reveal relative z-10 mx-auto max-w-6xl px-5 pb-20 pt-20 sm:px-8">
        <div className="relative rounded-3xl border border-[#2C4275] bg-gradient-to-b from-[#17284E] to-[#0C152B] px-6 pb-12 pt-28 text-center shadow-[0_30px_90px_rgba(0,0,0,0.6)] sm:px-12">
          {/* Synchronized 5-Hero Wave Grid standing on the top ridge */}
          <div className="pointer-events-none absolute -top-16 left-1/2 grid w-full max-w-2xl -translate-x-1/2 grid-cols-5 items-end justify-items-center px-4 sm:-top-20">
            {ALL_PLAYABLE_CHARACTERS.map((char, idx) => (
              <div
                key={char.slug}
                className="ql-animate-float flex flex-col items-center"
                style={{ animationDelay: `${idx * 0.28}s` }}
              >
                <Image
                  src={char.portraitPath}
                  alt={char.name}
                  width={112}
                  height={112}
                  unoptimized
                  style={{ imageRendering: "pixelated" }}
                  className="h-20 w-20 object-contain drop-shadow-[0_14px_16px_rgba(0,0,0,0.75)] sm:h-28 sm:w-28"
                />
              </div>
            ))}
          </div>

          <h2 className="mx-auto max-w-2xl font-display text-3xl font-extrabold tracking-tight text-white sm:text-5xl">
            Ready to choose your hero and start your first quest?
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-base text-[#CBD5E1]">
            Jump into Numberland Valley as a student, or sign in as a teacher or
            administrator to manage classes, quests, and boss guardians.
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
            <Link
              href="/register"
              className="inline-flex h-12 items-center justify-center rounded-xl bg-[#F5B731] px-7 text-base font-bold text-[#080D1A] shadow-[0_10px_30px_rgba(245,183,49,0.35)] transition-transform hover:-translate-y-0.5 hover:bg-[#fbbf24]"
            >
              Create student account
            </Link>
            <Link
              href="/login"
              className="inline-flex h-12 items-center justify-center rounded-xl border border-white/20 bg-white/5 px-7 text-base font-semibold text-white transition-colors hover:bg-white/10"
            >
              Sign in
            </Link>
          </div>
        </div>

        <footer className="mt-12 flex flex-wrap items-center justify-between gap-4 text-xs text-[#64748B]">
          <p>QuestLearn · 2D Quest-Based Learning Platform for K–12 Schools</p>
          <div className="flex items-center gap-5">
            <Link href="/login" className="hover:text-white">
              Sign in
            </Link>
            <Link href="/register" className="hover:text-white">
              Student registration
            </Link>
          </div>
        </footer>
      </section>
    </div>
  );
}
