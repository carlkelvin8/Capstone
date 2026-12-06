"use client";

import { Music, VolumeX } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { questMusic, type MusicMood } from "./ambient-music";

const MOOD_LABELS: Record<MusicMood, string> = {
  overworld: "Astral Valley",
  adventure: "Starlight Run",
  sanctuary: "Sanctuary",
};

function resolveMood(pathname: string | null): MusicMood {
  if (!pathname) return "overworld";
  if (
    pathname.startsWith("/student/play") ||
    pathname.startsWith("/student/sky-run") ||
    pathname.startsWith("/student/open-world")
  ) {
    return "adventure";
  }
  if (
    pathname.startsWith("/teacher") ||
    pathname.startsWith("/admin") ||
    pathname.startsWith("/student/progress")
  ) {
    return "sanctuary";
  }
  return "overworld";
}

export function AmbientMusicPlayer() {
  const pathname = usePathname();
  const [state, setState] = useState<{
    muted: boolean;
    playing: boolean;
    mood: MusicMood;
  }>({ muted: false, playing: false, mood: "overworld" });

  useEffect(() => {
    setState(questMusic.getState());
    return questMusic.subscribe(setState);
  }, []);

  useEffect(() => {
    questMusic.setMood(resolveMood(pathname));
  }, [pathname]);

  useEffect(() => {
    const tryUnlock = () => {
      if (!questMusic.isMuted()) {
        questMusic.start();
      }
    };

    tryUnlock();

    window.addEventListener("pointerdown", tryUnlock, { once: true });
    window.addEventListener("keydown", tryUnlock, { once: true });
    return () => {
      window.removeEventListener("pointerdown", tryUnlock);
      window.removeEventListener("keydown", tryUnlock);
    };
  }, []);

  const isOn = !state.muted;

  return (
    <button
      type="button"
      onClick={() => questMusic.toggleMuted()}
      aria-label={isOn ? "Mute ambient music" : "Play ambient music"}
      aria-pressed={isOn}
      title={
        isOn
          ? `Playing: ${MOOD_LABELS[state.mood]} (click to mute)`
          : "Ambient music muted (click to play)"
      }
      className="ambient-music-toggle inline-flex min-h-12 items-center gap-2 rounded-full border border-[#d3bd86]/35 bg-[#0a171f]/88 px-3.5 py-2 text-[11px] font-medium text-[#efe6c4] shadow-xl backdrop-blur-md transition-all hover:border-[#d3bd86]/70 hover:bg-[#102430] lg:fixed lg:bottom-4 lg:right-4 lg:z-50 lg:min-h-0"
    >
      {isOn ? (
        <Music
          className={`h-3.5 w-3.5 text-[#f3d89b] ${
            state.playing ? "animate-pulse" : ""
          }`}
          aria-hidden="true"
        />
      ) : (
        <VolumeX className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
      )}
      <span className="ambient-music-label font-mono tracking-wide">
        {isOn ? MOOD_LABELS[state.mood] : "Music Off"}
      </span>
    </button>
  );
}
