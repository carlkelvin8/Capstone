import Link from "next/link";
import type { StudentWorldQuestItem } from "../db";

export function QuestTrail({quests,playHref}:{quests:StudentWorldQuestItem[];playHref:string}) {
  return <ol className="rpg-quest-trail" aria-label="Quest destinations">{quests.map((quest,index)=><li key={quest.id} data-state={quest.progressStatus}>
    <span className="rpg-quest-node" aria-hidden="true">{quest.progressStatus === "completed" ? "✓" : quest.progressStatus === "locked" ? "⊘" : String(index+1).padStart(2,"0")}</span>
    <div><p className="rpg-kicker">{quest.progressStatus.replaceAll("_"," ")} / {quest.xp_reward} XP</p><h3>{quest.title}</h3><p>{quest.description}</p>
    {quest.progressStatus === "locked" ? <small>Complete the prerequisite quest to unlock this destination.</small> : <Link href={playHref}>{quest.progressStatus === "completed" ? "Return to world" : "Enter the adventure"} ↗</Link>}</div>
  </li>)}</ol>;
}
