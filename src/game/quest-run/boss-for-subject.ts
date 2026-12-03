import { resolveBossDefinition } from "@/modules/bosses/registry";
import type { BossCharacterDefinition } from "@/modules/bosses/registry";

/** Picks the guardian that matches a world's subject; falls back to the Golem. */
export function bossForSubject(subjectName: string): BossCharacterDefinition {
  const name = subjectName.toLowerCase();
  if (name.includes("sci")) return resolveBossDefinition("eco-titan");
  if (name.includes("eng") || name.includes("lang")) {
    return resolveBossDefinition("grammar-wyrm");
  }
  return resolveBossDefinition("knowledge-golem");
}
