import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import "./auth-shell.css";

interface AuthShellProps {
  mode: "login" | "register";
  title: string;
  subtitle: string;
  children: ReactNode;
}

const STORY = {
  login: {
    kicker: "Welcome back, adventurer",
    heading: "Your next quest is already waiting.",
    lede: "Pick up where you left off, check your progress, and take on the next guardian.",
    guardian: "knowledge-golem",
  },
  register: {
    kicker: "Begin your story",
    heading: "Choose a hero. Step into the world.",
    lede: "Create a student account to explore subject worlds, finish guided quests, and earn your way through every boss trial.",
    guardian: "grammar-wyrm",
  },
} as const;

export function AuthShell({ mode, title, subtitle, children }: AuthShellProps) {
  const story = STORY[mode];

  return (
    <div className="auth-shell">
      <aside className="auth-story" aria-label="About QuestLearn">
        <div className="auth-story-bg" aria-hidden="true">
          <Image
            src="/images/questlearn-landscape.webp"
            alt=""
            fill
            sizes="60vw"
            priority
          />
        </div>

        <Link href="/" className="auth-brand">
          QuestLearn
          <span>A world within reach</span>
        </Link>

        <div className="auth-story-copy">
          <p className="auth-kicker">{story.kicker}</p>
          <h2>{story.heading}</h2>
          <p className="auth-lede">{story.lede}</p>
        </div>

        <div className="auth-guardian" aria-hidden="true">
          <Image
            src={`/game/assets/bosses/${story.guardian}/portrait.png`}
            alt=""
            width={300}
            height={300}
            unoptimized
          />
        </div>

        <div className="auth-story-foot">
          <span>
            <i /> Mathematics
          </span>
          <span>
            <i /> Science
          </span>
          <span>
            <i /> English
          </span>
        </div>
      </aside>

      <main className="auth-panel">
        <div className="auth-card">
          <Link href="/" className="auth-back">
            ← Back to the story
          </Link>
          <h1>{title}</h1>
          <p className="auth-sub">{subtitle}</p>
          {children}
        </div>
      </main>
    </div>
  );
}
