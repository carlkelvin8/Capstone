import Link from "next/link";
import { EmptyState } from "@/shared/ui/empty-state";
import { RpgEnvironment } from "@/shared/ui/rpg-environment";
import type { StudentWorldSummary } from "../db";
import { STUDENT_ROUTES } from "../routes";

export function WorldSelectionGrid({worlds}:{worlds:StudentWorldSummary[]}) {
  if(!worlds.length) return <EmptyState title="No learning worlds available" description="Worlds unlocked by your enrolled classrooms will appear here."/>;
  return <section className="rpg-world-map" aria-label="Learning world destinations"><RpgEnvironment/>
    <div className="rpg-map-compass" aria-hidden="true">N<br/>✧<br/><small>Follow your curiosity</small></div>
    <ol className="rpg-destinations">{worlds.map((world,index)=><li key={world.id} className={`rpg-destination ${world.isActive ? "is-available" : "is-locked"}`}>
      <span className="rpg-path-line" aria-hidden="true"/>
      <div className="rpg-destination-marker" aria-hidden="true">{!world.isActive ? "⊘" : world.completionPercent===100 ? "✓" : "✦"}<small>0{index+1}</small></div>
      <div><p className="rpg-kicker">{world.subjectName} / {world.isActive ? world.completionPercent===100 ? "Completed" : "Available" : "Locked"}</p><h2>{world.title}</h2><p>{world.description ?? "Discover the quests waiting in this realm."}</p><div className="rpg-map-meta">{world.completedQuests}/{world.totalQuests} quests complete · {world.unitCount} units</div><div className="rpg-xp-track" role="progressbar" aria-label={`${world.title} completion`} aria-valuenow={world.completionPercent} aria-valuemin={0} aria-valuemax={100}><span style={{width:`${world.completionPercent}%`}}/></div>
      {world.isActive ? <Link className="rpg-map-link" href={STUDENT_ROUTES.worldDetail(world.id)}>Explore World <span>↗</span></Link> : <span className="rpg-map-meta">This realm is not available yet.</span>}</div>
    </li>)}</ol>
  </section>;
}
