import Link from "next/link";
import { CinematicMenu } from "@/shared/ui/cinematic-menu";
import type { StudentHomeDashboardData } from "../service";

export function StudentHomeView({ data }: { data: StudentHomeDashboardData }) {
  return <div className="rpg-home">
    <CinematicMenu player={{level:data.level,xp:data.totalXp,progress:data.xpIntoLevel / Math.max(1,data.xpForNextLevel)*100,continueHref:data.continueHref,character:data.selectedCharacter}}/>
    <section className="rpg-recent" aria-label="Recent learning progress">
      <div><p className="rpg-kicker">Your story so far</p><h2>Footprints on the path.</h2></div>
      {data.recentProgress.length ? <ol>{data.recentProgress.slice(0,4).map(item=><li key={item.id}><span>{item.status === "completed" ? "✦" : "◇"}</span><div><strong>{item.questTitle}</strong><small>{item.status.replaceAll("_"," ")} / {item.xpEarned} XP earned</small></div></li>)}</ol> : <p>Your first chapter is waiting. Enter a learning world to start your journey.</p>}
      <Link href="/student/progress">Open your chronicle ↗</Link>
    </section>
  </div>;
}
