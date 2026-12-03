"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { MotionControl, RpgEnvironment, RpgGatewayLink } from "@/shared/ui/rpg-environment";
import { ALL_PLAYABLE_CHARACTERS } from "@/modules/characters/registry";
import "./cinematic-landing.css";
import "./editorial-landing.css";
import "./scroll-storytelling.css";

const WORLDS = [
  {
    title: "Numberland Valley",
    subject: "Mathematics",
    theme: "mathematics",
    slug: "knowledge-golem",
    boss: "Knowledge Golem",
    line: "Every problem opens a path.",
    description:
      "Decode fraction runes, cross ancient bridges, and put your reasoning to the test.",
    beats: [
      "Read the carved runes",
      "Rebuild the fraction bridge",
      "Face the Golem's riddle",
    ],
    orb: "/game/assets/effects/energy-blue.png",
    symbol: "½",
    color: "#a5d9e8",
  },
  {
    title: "Verdant Canopy",
    subject: "Science",
    theme: "forest",
    slug: "eco-titan",
    boss: "Eco Titan",
    line: "Stay curious. Find the connection.",
    description:
      "Follow the flow of energy, explore living ecosystems, and discover how your world works.",
    beats: [
      "Trace the forest sunlight",
      "Balance the living web",
      "Awaken the Eco Titan",
    ],
    orb: "/game/assets/effects/energy-green.png",
    symbol: "✳",
    color: "#bfdda1",
  },
  {
    title: "Lexicon Spire",
    subject: "English",
    theme: "english",
    slug: "grammar-wyrm",
    boss: "Grammar Wyrm",
    line: "There is power in your words.",
    description:
      "Unlock enchanted stories, build stronger sentences, and find meaning beyond the page.",
    beats: [
      "Gather scattered verses",
      "Weave stronger sentences",
      "Outwit the Grammar Wyrm",
    ],
    orb: "/game/assets/effects/energy-purple.png",
    symbol: "Aa",
    color: "#ddc2f5",
  },
];

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / Math.max(0.0001, edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Computes per-realm storytelling state across normalized journey progress [0..1]:
 * - alpha: seamless cross-dissolve opacity between realms (no hard slide seams)
 * - act: intra-realm story progression [0..1] driving sequential copy, beats & guardian awakening
 * - depth: continuous camera depth [-1..1] from entry mist (-1) through center (0) to forward exit (+1)
 * - warp: portal transition pulse [0..1] peaking right as realms cross-dissolve
 */
function computeRealmStoryState(
  progress: number,
  index: number
): { alpha: number; act: number; depth: number; warp: number } {
  const p = Math.max(0, Math.min(1, progress));
  const gate1 = Math.exp(-Math.pow((p - 0.33) / 0.055, 2));
  const gate2 = Math.exp(-Math.pow((p - 0.67) / 0.055, 2));

  if (index === 0) {
    const fadeOut = 1 - smoothstep(0.29, 0.36, p);
    const act = smoothstep(0.0, 0.27, p);
    const exitPush = smoothstep(0.28, 0.38, p);
    return {
      alpha: fadeOut,
      act,
      depth: -0.42 * (1 - smoothstep(0.0, 0.14, p)) + exitPush * 1.05,
      warp: gate1,
    };
  }

  if (index === 1) {
    const fadeIn = smoothstep(0.32, 0.39, p);
    const fadeOut = 1 - smoothstep(0.63, 0.7, p);
    const act = smoothstep(0.34, 0.61, p);
    const enterPull = 1 - smoothstep(0.31, 0.44, p);
    const exitPush = smoothstep(0.62, 0.72, p);
    return {
      alpha: Math.min(fadeIn, fadeOut),
      act,
      depth: -enterPull * 1.02 + exitPush * 1.05,
      warp: Math.max(gate1, gate2),
    };
  }

  const fadeIn = smoothstep(0.66, 0.73, p);
  const act = smoothstep(0.68, 0.95, p);
  const enterPull = 1 - smoothstep(0.65, 0.78, p);
  return {
    alpha: fadeIn,
    act,
    depth: -enterPull * 1.02 + smoothstep(0.92, 1.0, p) * 0.3,
    warp: gate2,
  };
}

function hexToRgbTuple(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  const num = Number.parseInt(clean, 16);
  if (!Number.isFinite(num)) return [224, 212, 166];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

export function CinematicLanding() {
  const rootRef = useRef<HTMLDivElement>(null);
  const journeyRef = useRef<HTMLElement>(null);
  const storyRef = useRef<HTMLElement>(null);
  const particleCanvasRef = useRef<HTMLCanvasElement>(null);
  const [heroIndex, setHeroIndex] = useState(0);
  const hero = ALL_PLAYABLE_CHARACTERS[heroIndex]!;

  useEffect(() => {
    const root = rootRef.current;
    const journey = journeyRef.current;
    if (!root || !journey) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const narrow = window.matchMedia("(max-width: 700px)");
    const scenes = Array.from(
      root.querySelectorAll<HTMLElement>("[data-scroll-scene]")
    );
    const reveals = Array.from(
      root.querySelectorAll<HTMLElement>("[data-landing-reveal]")
    );
    const worlds = Array.from(
      journey.querySelectorAll<HTMLElement>(".landing-world")
    );
    const stops = Array.from(
      journey.querySelectorAll<HTMLButtonElement>(".landing-stop")
    );
    const worldLinks = Array.from(
      journey.querySelectorAll<HTMLAnchorElement>(".landing-world-copy>a")
    );
    const storyArticles = Array.from(
      root.querySelectorAll<HTMLElement>(".landing-story-steps article")
    );

    const clamp = (value: number) => Math.max(0, Math.min(1, value));
    let frame = 0;
    let smoothY = window.scrollY;
    let targetY = window.scrollY;
    let pointerTargetX = 0;
    let pointerTargetY = 0;
    let pointerX = 0;
    let pointerY = 0;
    let currentVelocity = 0;
    let activeRealmColor: [number, number, number] = [228, 213, 156];
    let inLightStorySection = 0;
    let initialized = false;

    const realmPalette: Array<[number, number, number]> = WORLDS.map((w) =>
      hexToRgbTuple(w.color)
    );

    const renderAtScroll = (currentY: number, velocity: number) => {
      const vh = Math.max(1, window.innerHeight);
      const maxDocScroll = Math.max(
        1,
        document.documentElement.scrollHeight - vh
      );
      const paused = document.documentElement.dataset.rpgPaused === "true";
      const instantMode = reduced.matches || paused;
      const normVelocity = instantMode
        ? 0
        : Math.max(-1, Math.min(1, velocity / 85));
      const speedMag = Math.min(1, Math.abs(normVelocity));
      currentVelocity = normVelocity;

      root.style.setProperty(
        "--page-progress",
        clamp(currentY / maxDocScroll).toFixed(4)
      );
      root.style.setProperty("--scroll-velocity", normVelocity.toFixed(3));
      root.style.setProperty("--scroll-speed", speedMag.toFixed(3));

      // Compute virtual top offsets from smoothed scroll position
      const deltaY = currentY - window.scrollY;

      const journeyTop = journey.getBoundingClientRect().top - deltaY;
      const rawJourneyProgress = clamp(
        -journeyTop / Math.max(1, journey.offsetHeight - vh)
      );

      if (!instantMode && !narrow.matches) {
        root.style.setProperty(
          "--hero-depth",
          clamp(currentY / vh).toFixed(4)
        );
        journey.style.setProperty(
          "--journey-progress",
          rawJourneyProgress.toFixed(4)
        );
      } else {
        root.style.setProperty("--hero-depth", "0");
        journey.style.setProperty("--journey-progress", "0");
      }

      const active =
        rawJourneyProgress < 0.33
          ? 0
          : rawJourneyProgress < 0.67
            ? 1
            : 2;
      journey.dataset.active = String(active);

      const journeyVisible =
        journeyTop < vh * 0.65 &&
        journeyTop > -(journey.offsetHeight - vh * 0.35);
      activeRealmColor = journeyVisible
        ? (realmPalette[active] ?? [228, 213, 156])
        : [228, 213, 156];

      let maxWarp = 0;
      worlds.forEach((node, index) => {
        if (instantMode || narrow.matches) {
          node.dataset.focused = "true";
          node.style.setProperty("--realm-alpha", "1");
          node.style.setProperty("--realm-act", "1");
          node.style.setProperty("--realm-depth", "0");
          node.style.setProperty("--realm-warp", "0");
          node.style.setProperty("--scene-progress", "0");
          return;
        }

        const state = computeRealmStoryState(rawJourneyProgress, index);
        maxWarp = Math.max(maxWarp, state.warp);
        node.dataset.focused = String(state.alpha > 0.45);
        node.style.setProperty("--realm-alpha", state.alpha.toFixed(4));
        node.style.setProperty("--realm-act", state.act.toFixed(4));
        node.style.setProperty("--realm-depth", state.depth.toFixed(4));
        node.style.setProperty("--realm-warp", state.warp.toFixed(4));
        node.style.setProperty("--scene-progress", state.depth.toFixed(4));
      });
      journey.style.setProperty("--journey-warp", maxWarp.toFixed(4));

      stops.forEach((node, index) => {
        node.setAttribute("aria-current", String(index === active));
        const fill =
          index === 0
            ? clamp(rawJourneyProgress / 0.33)
            : index === 1
              ? clamp((rawJourneyProgress - 0.33) / 0.34)
              : clamp((rawJourneyProgress - 0.67) / 0.33);
        node.style.setProperty("--stop-fill", fill.toFixed(3));
      });

      worldLinks.forEach((node, index) => {
        node.tabIndex =
          instantMode || narrow.matches || index === active ? 0 : -1;
      });

      scenes.forEach((node) => {
        const rect = node.getBoundingClientRect();
        const virtualTop = rect.top - deltaY;
        const sceneScroll = instantMode
          ? 0
          : Math.max(
              -1,
              Math.min(1, (vh / 2 - virtualTop - rect.height / 2) / vh)
            );
        const chapterProgress = instantMode
          ? 1
          : clamp(-virtualTop / Math.max(1, rect.height - vh));
        node.style.setProperty("--scene-scroll", sceneScroll.toFixed(4));
        node.style.setProperty(
          "--chapter-progress",
          chapterProgress.toFixed(4)
        );
      });

      if (storyRef.current) {
        const sRect = storyRef.current.getBoundingClientRect();
        const sVirtualTop = sRect.top - deltaY;
        const storyProgress = instantMode
          ? 1
          : clamp((vh * 0.74 - sVirtualTop) / Math.max(1, sRect.height * 0.78));
        storyRef.current.style.setProperty(
          "--story-progress",
          storyProgress.toFixed(4)
        );
        // Dim dark-theme fireflies gently while over the light parchment section
        const overParchment =
          sVirtualTop < vh * 0.65 && sVirtualTop + sRect.height > vh * 0.35;
        inLightStorySection = overParchment ? 1 : 0;
      }

      storyArticles.forEach((article) => {
        const aRect = article.getBoundingClientRect();
        const aVirtualTop = aRect.top - deltaY;
        const stepP = instantMode
          ? 1
          : smoothstep(0, 1, clamp((vh * 0.88 - aVirtualTop) / (vh * 0.42)));
        article.style.setProperty("--step-p", stepP.toFixed(4));
      });

      reveals.forEach((node) => {
        const rect = node.getBoundingClientRect();
        const virtualTop = rect.top - deltaY;
        const rawReveal = instantMode
          ? 1
          : clamp((vh * 0.94 - virtualTop) / (vh * 0.52));
        const easedReveal = instantMode
          ? 1
          : smoothstep(0, 1, rawReveal);
        node.style.setProperty("--scroll-reveal", easedReveal.toFixed(4));
        if (easedReveal > 0.06) {
          node.dataset.inView = "true";
        }
      });
    };

    const tick = () => {
      frame = 0;
      targetY = window.scrollY;
      const paused = document.documentElement.dataset.rpgPaused === "true";

      if (!initialized || reduced.matches || paused) {
        smoothY = targetY;
        pointerX = 0;
        pointerY = 0;
        root.style.setProperty("--cam-x", "0");
        root.style.setProperty("--cam-y", "0");
        initialized = true;
        renderAtScroll(smoothY, 0);
        return;
      }

      const diff = targetY - smoothY;
      // Silky game-camera spring damping (~60fps)
      smoothY += diff * 0.092;
      pointerX += (pointerTargetX - pointerX) * 0.075;
      pointerY += (pointerTargetY - pointerY) * 0.075;

      root.style.setProperty("--cam-x", pointerX.toFixed(4));
      root.style.setProperty("--cam-y", pointerY.toFixed(4));

      const stillMoving =
        Math.abs(diff) >= 0.1 ||
        Math.abs(pointerTargetX - pointerX) >= 0.002 ||
        Math.abs(pointerTargetY - pointerY) >= 0.002;

      if (!stillMoving) {
        smoothY = targetY;
        renderAtScroll(smoothY, 0);
        return;
      }

      renderAtScroll(smoothY, diff);
      frame = requestAnimationFrame(tick);
    };

    const schedule = () => {
      targetY = window.scrollY;
      if (!frame) frame = requestAnimationFrame(tick);
    };

    const onPointerMove = (e: PointerEvent) => {
      if (reduced.matches || narrow.matches) return;
      pointerTargetX = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
      pointerTargetY = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
      if (!frame) frame = requestAnimationFrame(tick);
    };

    // Ambient RPG Firefly & Arcane Mote Canvas Layer (scroll-velocity reactive)
    let particleRaf = 0;
    const canvas = particleCanvasRef.current;
    const ctx =
      canvas && !/jsdom/i.test(navigator.userAgent)
        ? canvas.getContext("2d")
        : null;

    const motes = Array.from({ length: 28 }, (_, i) => ({
      x: ((i * 137.5) % 100) / 100,
      y: ((i * 73.1) % 100) / 100,
      r: 1.2 + (i % 4) * 0.75,
      speedY: 0.00018 + (i % 5) * 0.00007,
      phase: i * 0.9,
      depth: 0.45 + (i % 4) * 0.22,
    }));

    let tintR = 228;
    let tintG = 213;
    let tintB = 156;
    let fadeMul = 1;

    const resizeCanvas = () => {
      if (!canvas) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(window.innerWidth * dpr);
      canvas.height = Math.floor(window.innerHeight * dpr);
    };

    const drawParticles = (time: number) => {
      particleRaf = 0;
      const paused = document.documentElement.dataset.rpgPaused === "true";
      if (!canvas || !ctx || reduced.matches || paused) return;

      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      tintR += (activeRealmColor[0] - tintR) * 0.04;
      tintG += (activeRealmColor[1] - tintG) * 0.04;
      tintB += (activeRealmColor[2] - tintB) * 0.04;
      const targetFade = inLightStorySection ? 0.14 : 0.85;
      fadeMul += (targetFade - fadeMul) * 0.06;

      const velBoost = currentVelocity * 0.0048;
      const streakLen = Math.min(26, Math.abs(currentVelocity) * 28);

      for (const m of motes) {
        m.y -= m.speedY + velBoost * m.depth;
        if (m.y < -0.04) m.y += 1.08;
        if (m.y > 1.04) m.y -= 1.08;

        const sway = Math.sin(time * 0.0012 + m.phase) * 0.012 * m.depth;
        const px = (m.x + sway - pointerX * 0.014 * m.depth) * w;
        const py = m.y * h;
        const pulse = 0.38 + 0.62 * (0.5 + 0.5 * Math.sin(time * 0.0026 + m.phase));
        const alpha = pulse * fadeMul * 0.62;
        const radius = m.r * (window.devicePixelRatio > 1 ? 1.5 : 1);

        if (streakLen > 1.5) {
          ctx.strokeStyle = `rgba(${Math.round(tintR)}, ${Math.round(tintG)}, ${Math.round(tintB)}, ${(alpha * 0.55).toFixed(3)})`;
          ctx.lineWidth = Math.max(1, radius * 0.85);
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(
            px,
            py + (currentVelocity >= 0 ? streakLen : -streakLen) * m.depth
          );
          ctx.stroke();
        }

        ctx.fillStyle = `rgba(${Math.round(tintR)}, ${Math.round(tintG)}, ${Math.round(tintB)}, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(px, py, radius, 0, Math.PI * 2);
        ctx.fill();
      }

      particleRaf = requestAnimationFrame(drawParticles);
    };

    resizeCanvas();
    if (ctx && !reduced.matches && document.documentElement.dataset.rpgPaused !== "true") {
      particleRaf = requestAnimationFrame(drawParticles);
    }

    const pauseObserver = new MutationObserver(() => {
      schedule();
      if (
        ctx &&
        !particleRaf &&
        !reduced.matches &&
        document.documentElement.dataset.rpgPaused !== "true"
      ) {
        particleRaf = requestAnimationFrame(drawParticles);
      }
    });
    pauseObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-rpg-paused"],
    });

    const onResize = () => {
      resizeCanvas();
      schedule();
    };

    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", onResize, { passive: true });
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    reduced.addEventListener("change", schedule);
    tick();

    return () => {
      pauseObserver.disconnect();
      cancelAnimationFrame(frame);
      cancelAnimationFrame(particleRaf);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("pointermove", onPointerMove);
      reduced.removeEventListener("change", schedule);
    };
  }, []);

  function jumpToRealm(index: number) {
    const section = journeyRef.current;
    if (!section) return;
    if (
      window.matchMedia("(prefers-reduced-motion: reduce), (max-width:700px)")
        .matches ||
      document.documentElement.dataset.rpgPaused === "true"
    ) {
      section
        .querySelectorAll(".landing-world")
        [index]?.scrollIntoView({ behavior: "auto" });
      return;
    }
    const anchors = [0.22, 0.54, 0.9];
    const top = window.scrollY + section.getBoundingClientRect().top;
    window.scrollTo({
      top: top + (section.offsetHeight - window.innerHeight) * (anchors[index] ?? 0),
      behavior: "smooth",
    });
  }

  function scrollSmoothToSection(
    event: React.MouseEvent<HTMLAnchorElement>,
    selector: string
  ) {
    const target = document.querySelector<HTMLElement>(selector);
    if (!target) return;
    event.preventDefault();
    const instant = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    target.scrollIntoView({ behavior: instant ? "auto" : "smooth" });
  }

  return (
    <div className="cinematic-landing" ref={rootRef}>
      <canvas
        ref={particleCanvasRef}
        className="landing-game-particles"
        aria-hidden="true"
      />
      <div className="landing-reading-progress" aria-hidden="true" />
      <section
        className="editorial-hero rpg-menu"
        id="landing-top"
        aria-label="Welcome to QuestLearn"
      >
        <div className="editorial-landscape" aria-hidden="true">
          <Image
            src="/images/questlearn-landscape.webp"
            alt=""
            fill
            sizes="100vw"
            priority
          />
          <div className="editorial-landscape-shade" />
        </div>
        <header className="editorial-header">
          <Link href="/" className="editorial-brand">
            <strong className="editorial-brand-mark">
              <i aria-hidden="true">✦</i> QuestLearn
            </strong>
            <span>A world within reach</span>
          </Link>
          <nav aria-label="Main navigation">
            <a
              href="#realms-journey"
              className="editorial-nav-link"
              onClick={(e) => scrollSmoothToSection(e, "#realms-journey")}
            >
              The worlds
            </a>
            <Link href="/login" className="editorial-nav-link">
              Sign in
            </Link>
            <Link href="/register" className="editorial-nav-cta">
              Sign up <span aria-hidden="true">↗</span>
            </Link>
          </nav>
        </header>
        <div className="editorial-hero-title">
          <p>An invitation to discover</p>
          <h1>
            A world
            <br />
            <span>within you.</span>
          </h1>
        </div>
        <svg
          className="editorial-foreground"
          viewBox="0 0 1600 400"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <g className="editorial-ridge-left">
            <path
              d="M0 120Q140 40 300 190T650 340H0Z"
              fill="#10272b"
            />
            <path
              d="M0 170Q150 100 300 240L500 400H0Z"
              fill="#0a1d23"
            />
          </g>
          <g className="editorial-ridge-right">
            <path
              d="M1600 90Q1410 110 1300 230T900 400H1600Z"
              fill="#10272b"
            />
            <path
              d="M1600 190Q1430 145 1300 280L1100 400H1600Z"
              fill="#0a1d23"
            />
          </g>
        </svg>
        <div className="editorial-hero-bottom">
          <p>
            Follow your curiosity.
            <br />
            Let the adventure unfold.
          </p>
          <RpgGatewayLink href="#realms-journey" className="editorial-enter">
            Enter the world <span>↓</span>
          </RpgGatewayLink>
          <MotionControl />
        </div>
      </section>

      <section
        className="landing-prologue"
        data-scroll-scene
        aria-labelledby="prologue-title"
      >
        <div className="landing-prologue-stage">
          <div className="landing-prologue-copy">
            <p className="rpg-kicker">A different kind of classroom</p>
            <h2 id="prologue-title">
              <span>You don&apos;t just</span>
              <span>learn the story.</span>
              <span>You step inside it.</span>
            </h2>
            <p>
              A lesson becomes a discovery. A question becomes a challenge. And
              every small breakthrough takes you somewhere new.
            </p>
          </div>
          <div className="landing-prologue-art" aria-hidden="true">
            <div className="landing-orbit landing-orbit-one" />
            <div className="landing-orbit landing-orbit-two" />
            <span className="landing-orbit-glyph">✧</span>
            <Image
              src="/game/assets/characters/scholar/portrait.png"
              alt=""
              width={280}
              height={280}
              unoptimized
            />
            <span className="landing-floating-rune rune-a">½</span>
            <span className="landing-floating-rune rune-b">Aa</span>
            <span className="landing-floating-rune rune-c">✳</span>
          </div>
          <span className="landing-section-index">The beginning / 01</span>
          <div className="landing-chapter-line" aria-hidden="true">
            <i />
          </div>
        </div>
      </section>

      <section
        ref={journeyRef}
        id="realms-journey"
        className="landing-journey"
        aria-label="Journey through three learning worlds"
      >
        <div className="landing-journey-sticky">
          <div className="landing-portal-bloom" aria-hidden="true" />
          <div className="landing-journey-top">
            <span>Three worlds. One curious mind.</span>
            <a
              href="#choose-your-hero"
              onClick={(e) => scrollSmoothToSection(e, "#choose-your-hero")}
            >
              Skip to the heroes ↓
            </a>
          </div>
          <div className="landing-world-track">
            {WORLDS.map((world, index) => (
              <article
                className="landing-world"
                key={world.slug}
                style={{ "--world-light": world.color } as CSSProperties}
                aria-labelledby={`world-${index}`}
              >
                <RpgEnvironment theme={world.theme} />
                <div
                  className={`editorial-realm-image editorial-realm-${index}`}
                  aria-hidden="true"
                >
                  <Image
                    src="/images/questlearn-landscape.webp"
                    alt=""
                    fill
                    sizes="100vw"
                  />
                </div>
                <div className="landing-world-word" aria-hidden="true">
                  {world.subject}
                </div>
                <div className="landing-world-copy">
                  <p className="rpg-kicker landing-story-kicker">
                    Realm 0{index + 1} / {world.subject}
                  </p>
                  <h2 id={`world-${index}`} className="landing-story-title">
                    {world.title}
                  </h2>
                  <h3 className="landing-story-line">{world.line}</h3>
                  <p className="landing-story-desc">{world.description}</p>
                  <ol
                    className="landing-realm-beats"
                    aria-label={`${world.title} story progression`}
                  >
                    {world.beats.map((beat, bIdx) => (
                      <li
                        key={beat}
                        className={`landing-realm-beat landing-realm-beat-${bIdx}`}
                      >
                        <span>0{bIdx + 1}</span>
                        {beat}
                      </li>
                    ))}
                  </ol>
                  <Link href="/register" className="landing-story-cta">
                    Begin your journey <span>↗</span>
                  </Link>
                </div>
                <div className="landing-guardian">
                  <span className="landing-guardian-aura" />
                  <span className="landing-guardian-halo" aria-hidden="true" />
                  <Image
                    src={world.orb}
                    alt=""
                    aria-hidden="true"
                    width={36}
                    height={36}
                    unoptimized
                    className="landing-guardian-wisp wisp-left"
                  />
                  <Image
                    src={world.orb}
                    alt=""
                    aria-hidden="true"
                    width={28}
                    height={28}
                    unoptimized
                    className="landing-guardian-wisp wisp-right"
                  />
                  <Image
                    src={`/game/assets/bosses/${world.slug}/portrait.png`}
                    alt={world.boss}
                    width={440}
                    height={440}
                    unoptimized
                    className="landing-guardian-sprite"
                  />
                  <span
                    className="landing-guardian-reflection"
                    aria-hidden="true"
                  />
                  <p>
                    <span>The guardian</span>
                    {world.boss}
                  </p>
                </div>
                <span className="landing-world-glyph" aria-hidden="true">
                  {world.symbol}
                </span>
              </article>
            ))}
          </div>
          <nav
            className="landing-journey-progress"
            aria-label="Jump to a learning realm"
          >
            {WORLDS.map((world, index) => (
              <button
                type="button"
                onClick={() => jumpToRealm(index)}
                key={world.slug}
                className={`landing-stop landing-stop-${index}`}
              >
                <b>0{index + 1}</b>
                {world.subject}
                <span className="landing-stop-bar" aria-hidden="true">
                  <em />
                </span>
                <i />
              </button>
            ))}
          </nav>
        </div>
      </section>

      <section
        className="landing-heroes"
        data-scroll-scene
        id="choose-your-hero"
        aria-labelledby="heroes-title"
        style={
          { "--hero-accent": hero.attackStyle.effectColorHex } as CSSProperties
        }
      >
        <div className="landing-hero-heading" data-landing-reveal>
          <p className="rpg-kicker">Five heroes. Your story.</p>
          <h2 id="heroes-title">
            Who will you
            <br />
            <em>become?</em>
          </h2>
          <p>
            Choose the adventurer that feels like you. Every hero shares the
            same opportunities to explore, learn, and grow.
          </p>
        </div>
        <div className="landing-hero-display" key={hero.slug}>
          <div className="landing-hero-light" />
          <span className="landing-hero-ghost" aria-hidden="true">
            {hero.name}
          </span>
          <Image
            src={hero.portraitPath}
            alt={`${hero.name} preview`}
            width={320}
            height={320}
            unoptimized
          />
          <div className="landing-hero-caption">
            <h3>{hero.name}</h3>
            <p>{hero.theme}</p>
            <span>{hero.attackStyle.label}</span>
          </div>
        </div>
        <div className="landing-hero-picker" aria-label="Preview an adventurer">
          {ALL_PLAYABLE_CHARACTERS.map((character, index) => (
            <button
              type="button"
              key={character.slug}
              aria-pressed={index === heroIndex}
              onClick={() => setHeroIndex(index)}
            >
              <Image
                src={character.portraitPath}
                alt=""
                width={65}
                height={65}
                unoptimized
              />
              <span>{character.name}</span>
            </button>
          ))}
        </div>
      </section>

      <section
        ref={storyRef}
        className="landing-quest-story"
        aria-labelledby="quest-story-title"
      >
        <div className="landing-story-heading" data-landing-reveal>
          <p className="rpg-kicker">Knowledge changes everything</p>
          <h2 id="quest-story-title">
            A little courage.
            <br />A real breakthrough.
          </h2>
        </div>
        <div className="landing-story-steps">
          <div className="landing-story-rail" aria-hidden="true">
            <i />
          </div>
          {[
            {
              title: "Explore with purpose.",
              text: "Meet your mentor, discover your quest, and step into a subject-themed world.",
              image: "swordsman",
              mark: "01",
            },
            {
              title: "Learn. Then try.",
              text: "Build understanding through guided lessons and interactive practice before the guardian calls.",
              image: "scholar",
              mark: "02",
            },
            {
              title: "Make your move.",
              text: "Your answers power the battle. Correct answers land a strike; mistakes bring feedback and a chance to grow.",
              image: "mage",
              mark: "03",
            },
          ].map((step) => (
            <article key={step.mark} data-landing-reveal>
              <span className="landing-story-number">{step.mark}</span>
              <div>
                <h3>{step.title}</h3>
                <p>{step.text}</p>
              </div>
              <Image
                src={`/game/assets/characters/${step.image}/portrait.png`}
                alt=""
                width={125}
                height={125}
                unoptimized
              />
            </article>
          ))}
        </div>
      </section>

      <section
        className="landing-teacher"
        data-scroll-scene
        aria-labelledby="teacher-title"
      >
        <div data-landing-reveal>
          <p className="rpg-kicker">For the guides behind every adventure</p>
          <h2 id="teacher-title">
            You bring the lessons.
            <br />
            <em>We bring the world.</em>
          </h2>
          <p>
            Create quests, assign classroom activities, and follow real learning
            progress. The adventure gives every lesson a destination.
          </p>
          <Link href="/login">Enter the teacher portal ↗</Link>
        </div>
        <div className="landing-teacher-seal" aria-hidden="true">
          <span>✦</span>
          <p>Explore / Learn / Grow</p>
          <b>QuestLearn</b>
        </div>
      </section>

      <section className="landing-finale" data-scroll-scene>
        <RpgEnvironment theme="healer" />
        <div data-landing-reveal>
          <p className="rpg-kicker">Your next chapter is waiting</p>
          <h2>
            There is a whole
            <br />
            world in you.
          </h2>
          <Link className="landing-final-link" href="/register">
            Let&apos;s discover it <span>↗</span>
          </Link>
          <a
            href="#landing-top"
            onClick={(event) => {
              event.preventDefault();
              window.scrollTo({
                top: 0,
                behavior: window.matchMedia("(prefers-reduced-motion: reduce)")
                  .matches
                  ? "auto"
                  : "smooth",
              });
            }}
          >
            Back to the beginning ↑
          </a>
        </div>
      </section>

      <footer className="landing-footer" aria-label="Site footer">
        <div className="landing-footer-inner">
          <div className="landing-footer-cta" data-landing-reveal>
            <div>
              <h3>Ready for your first quest?</h3>
              <p>Pick a hero, enter a realm, and learn by playing.</p>
            </div>
            <div className="landing-footer-cta-actions">
              <Link href="/register" className="landing-footer-btn is-primary">
                Create student account
              </Link>
              <Link href="/login" className="landing-footer-btn">
                Sign in
              </Link>
            </div>
          </div>

          <div className="landing-footer-crest">
            <div className="landing-footer-brand">
              <span>✦ QuestLearn</span>
              <p>
                Where K–12 lessons unfold as side-scrolling worlds, guided
                quests, and fair mastery trials.
              </p>
            </div>
            <div className="landing-footer-party" aria-hidden="true">
              {ALL_PLAYABLE_CHARACTERS.map((char) => (
                <div key={char.slug} className="landing-footer-hero">
                  <Image
                    src={char.portraitPath}
                    alt=""
                    width={52}
                    height={52}
                    unoptimized
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="landing-footer-grid">
            <div className="landing-footer-col">
              <h4>The Realms</h4>
              <ul>
                {WORLDS.map((w, idx) => (
                  <li key={w.slug}>
                    <button type="button" onClick={() => jumpToRealm(idx)}>
                      <span>0{idx + 1}</span> {w.title}
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            <div className="landing-footer-col">
              <h4>The Journey</h4>
              <ul>
                <li>
                  <a
                    href="#prologue-title"
                    onClick={(e) => scrollSmoothToSection(e, ".landing-prologue")}
                  >
                    The Prologue
                  </a>
                </li>
                <li>
                  <a
                    href="#choose-your-hero"
                    onClick={(e) => scrollSmoothToSection(e, "#choose-your-hero")}
                  >
                    Five Adventurers
                  </a>
                </li>
                <li>
                  <a
                    href="#quest-story-title"
                    onClick={(e) =>
                      scrollSmoothToSection(e, ".landing-quest-story")
                    }
                  >
                    How Quests Work
                  </a>
                </li>
                <li>
                  <a
                    href="#teacher-title"
                    onClick={(e) => scrollSmoothToSection(e, ".landing-teacher")}
                  >
                    For Classrooms
                  </a>
                </li>
              </ul>
            </div>

            <div className="landing-footer-col">
              <h4>Portals</h4>
              <ul>
                <li>
                  <Link href="/register">Create student account ↗</Link>
                </li>
                <li>
                  <Link href="/login">Student &amp; teacher sign in ↗</Link>
                </li>
                <li>
                  <Link href="/forgot-password">Account recovery</Link>
                </li>
              </ul>
            </div>

            <div className="landing-footer-col">
              <h4>Classroom Promise</h4>
              <p className="landing-footer-note">
                Cosmetic-only hero choices, equal physics across all five
                adventurers, and server-verified academic grading.
              </p>
              <a
                href="#landing-top"
                className="landing-footer-top"
                onClick={(event) => {
                  event.preventDefault();
                  window.scrollTo({
                    top: 0,
                    behavior: window.matchMedia(
                      "(prefers-reduced-motion: reduce)"
                    ).matches
                      ? "auto"
                      : "smooth",
                  });
                }}
              >
                Return to top ↑
              </a>
            </div>
          </div>

          <div className="landing-footer-bottom">
            <span>© QuestLearn · Interactive 2D Learning Platform for K–12</span>
            <span className="landing-footer-subjects">
              <i style={{ background: "#a5d9e8" }} /> Mathematics
              <i style={{ background: "#bfdda1" }} /> Science
              <i style={{ background: "#ddc2f5" }} /> English
            </span>
          </div>
        </div>
        <div className="landing-footer-wordmark" aria-hidden="true" data-landing-reveal>
          QuestLearn
        </div>
      </footer>
      <a
        href="#realms-journey"
        className="landing-discover"
        aria-label="Scroll to explore the learning worlds"
      >
        Explore the world <span>↓</span>
      </a>
    </div>
  );
}
