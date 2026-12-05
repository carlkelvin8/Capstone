import {
  resolveBossDefinition,
  type BossCharacterDefinition,
} from "@/modules/bosses/registry";
import type { RunSubject } from "@/game/quest-run/questions";
import type {
  CompassReading,
  GoblinNodeData,
  MonsterNodeData,
  OpenWorldDirection,
  QuestTargetReading,
  ResourceNodeData,
  ShrineNodeData,
} from "./types";

export const WORLD_WIDTH = 2400;
export const WORLD_HEIGHT = 1800;
export const SPAWN_X = WORLD_WIDTH / 2;
export const SPAWN_Y = WORLD_HEIGHT / 2;
export const QUARRY_BRIDGE = { startX: 2114, endX: 2195, halfWidth: 42, stones: 9 };

export const CHAPTER_ORDER: OpenWorldDirection[] = [
  "north",
  "east",
  "south",
  "west",
];

export const ASTRAL_SENTINEL_BOSS: BossCharacterDefinition = {
  slug: "astral-sentinel",
  name: "Astral Sentinel",
  defaultSubjectTheme: "Mixed Lore",
  description:
    "Ancient celestial guardian of the Astral Overlook, weaving science, math, and wordcraft into starlight trials.",
  assessmentTheme: "Cross-realm mastery of Science, Mathematics, and English.",
  portraitPath: "/game/assets/bosses/grammar-wyrm/portrait.png",
  gameplayTexturePath: "/game/assets/bosses/grammar-wyrm/idle.png",
  poses: {
    idle: "/game/assets/bosses/grammar-wyrm/idle.png",
    attack: "/game/assets/bosses/grammar-wyrm/attack.png",
    hurt: "/game/assets/bosses/grammar-wyrm/hurt.png",
    defeat: "/game/assets/bosses/grammar-wyrm/defeat.png",
  },
  spriteDimensions: { width: 192, height: 192 },
  origin: { x: 0.5, y: 0.95 },
  animationMode: "procedural",
  visualEffectType: "purple_arcane_letters",
  effectColorHex: "#c084fc",
  effectTexturePath: "/game/assets/effects/energy-purple.png",
  defaultVisualHealth: 100,
  isActive: true,
};

export const DIRECTION_META: Record<
  OpenWorldDirection,
  {
    title: string;
    subject: RunSubject;
    subjectLabel: string;
    color: string;
    chapterTitle: string;
    chapterOpening: string;
  }
> = {
  north: {
    title: "Whispering Pines",
    subject: "science",
    subjectLabel: "Science",
    color: "#34d399",
    chapterTitle: "Chapter I · The Whispering Pines",
    chapterOpening:
      "At camp, a lantern whispers your name. Animonia is forgetting itself: rivers have lost their courses and birds their songs. Follow the first lost memory into the Pines.",
  },
  east: {
    title: "Numberland Quarry",
    subject: "math",
    subjectLabel: "Mathematics",
    color: "#38bdf8",
    chapterTitle: "Chapter II · The Numberland Quarry",
    chapterOpening:
      "The quarry’s water wheel has stopped. A worker presses a cracked measuring rune into your hand: without it, the village cannot rebuild.",
  },
  south: {
    title: "Lexicon Ruins",
    subject: "english",
    subjectLabel: "English",
    color: "#fbbf24",
    chapterTitle: "Chapter III · The Lexicon Ruins",
    chapterOpening:
      "The ruins contain letters that never reached home. A young courier asks you to recover her brother’s message before its words disappear.",
  },
  west: {
    title: "Astral Overlook",
    subject: "science",
    subjectLabel: "Mixed Lore",
    color: "#c084fc",
    chapterTitle: "Chapter IV · The Astral Overlook",
    chapterOpening:
      "The restored memories point to the Astral Overlook. Here, the first lantern was lit by students who dared to ask why.",
  },
};

const GOBLIN_TITLES = [
  "Scout Goblin",
  "Briar Goblin",
  "Lantern Goblin",
  "Torch Goblin",
  "Slinger Goblin",
  "Shield Goblin",
  "Runic Goblin",
  "Captain Goblin",
  "Elite Gatekeeper Goblin",
];

const GOBLIN_STORY_BEATS: Record<OpenWorldDirection, string[]> = {
  north: [
    "At camp, a lantern whispers your name. Animonia is forgetting itself: rivers have lost their courses and birds their songs. Follow the first lost memory into the Pines.",
    "A scout guards a seed that will not sprout. The forest remembers that living things need more than wishes. Use science to wake its first root.",
    "The creek runs cloudy. A goblin insists the water is safe because it shines. Look beyond appearances; the villagers downstream are counting on your evidence.",
    "A lantern reveals empty nests. The creatures did not vanish at random: something broke their connections. Recover the clue hidden in this trial.",
    "You find a child’s drawing of Eco Titan sheltering the village. Why would its protector silence the forest? A scout holds the missing corner.",
    "The restored drawing shows a storm of blank pages. Titan sealed the forest to keep the storm out, trapping its own memories inside.",
    "A frightened goblin lowers its club. “We were told questions were dangerous.” Show it that testing an idea can protect the forest.",
    "The captain admits each seal holds a piece of the guardian’s memory. Your discoveries have been returning those pieces, one answer at a time.",
    "The last gatekeeper offers the oldest seed. “Do not destroy our guardian. Help it remember.” Beyond the roots, Titan stirs."
],
  east: [
    "The quarry’s water wheel has stopped. A worker presses a cracked measuring rune into your hand: without it, the village cannot rebuild.",
    "A scout has divided supplies unfairly. Restore the quantities so every family receives enough to begin again.",
    "The bridge stones carry a broken pattern. The golem once taught apprentices here; now its instructions repeat without meaning.",
    "A lantern shines on two conflicting plans. Choose through reasoning, because a bridge must hold real people, not just look complete.",
    "Inside a cart you discover Titan’s warning: “The storm feeds on certainty without understanding.” Someone removed the rest.",
    "A goblin confesses that the golem locked every tool away after one apprentice made a mistake. The quarry has stood silent ever since.",
    "The runic locks respond to your reasoning. A mistake is a clue to repair, you realize, not a reason to stop building.",
    "The captain brings the missing warning: “Leave room to learn again.” The golem has forgotten its own lesson.",
    "The gatekeeper returns the apprentice’s unfinished plan. Carry it into the forge and show the guardian that understanding can be rebuilt."
],
  south: [
    "The ruins contain letters that never reached home. A young courier asks you to recover her brother’s message before its words disappear.",
    "A scout holds a sentence with its meaning twisted. Read carefully: someone may be asking for help, not issuing a threat.",
    "Two accounts describe the same night differently. Find what each actually says before deciding whom to believe.",
    "A librarian’s lantern reveals erased names. The Wyrm kept every story safe, but began removing any passage that caused disagreement.",
    "The courier recognizes her brother’s handwriting: he was an apprentice at the quarry. His mistake became a story nobody was allowed to question.",
    "A broken letter reveals that he returned to help. The ending was lost when the Wyrm sealed the archive.",
    "The goblins have memorized the official account. Use language and evidence to open space for the voices it left out.",
    "The captain gives you the final page. The guardians acted together to stop the storm; fear slowly changed protection into silence.",
    "The courier’s message reads: “I am still learning. Please keep the light on.” Bring those words to the Wyrm, keeper of unfinished stories."
],
  west: [
    "The restored memories point to the Astral Overlook. Here, the first lantern was lit by students who dared to ask why.",
    "A shadow scout repeats an old answer to a new problem. Use what you have learned, but examine what has changed.",
    "The stolen starlight reveals the storm’s true name: the Hush. It grows whenever fear keeps a question unasked.",
    "The Sentinel built the seals to contain it. Each locked memory made the Hush stronger while Animonia grew quieter.",
    "You hear the apprentice, the courier, and the forest scout through the lantern. The world is returning because its people are sharing what they know.",
    "A shield goblin asks what happens if you fail. The lantern answers: “We explain, we listen, and we try again.”",
    "The last runes require the habits of every realm: observe closely, reason carefully, and understand the words before you act.",
    "The captain steps aside. “The Sentinel believes it must know everything alone.” Carry the voices of Animonia into its final trial.",
    "At the summit, the lantern opens into a sky of unfinished questions. You are not here to prove you never make mistakes. You are here to bring learning back."
],
};

export function createInitialGoblins(): GoblinNodeData[] {
  const goblins: GoblinNodeData[] = [];

  // North: from (1200, 740) up to (1200, 260)
  for (let i = 0; i < 9; i++) {
    const step = i + 1;
    const xOffset = i % 2 === 0 ? -42 : 42;
    goblins.push({
      id: `goblin-north-${step}`,
      direction: "north",
      stepIndex: step,
      subject: "science",
      name: `${GOBLIN_TITLES[i]} (${step}/9)`,
      storyBeat: GOBLIN_STORY_BEATS.north[i]!,
      x: 1200 + xOffset,
      y: 740 - i * 58,
      defeated: false,
    });
  }

  // East: from (1390, 900) right to (2070, 900)
  for (let i = 0; i < 9; i++) {
    const step = i + 1;
    const yOffset = i % 2 === 0 ? -40 : 40;
    goblins.push({
      id: `goblin-east-${step}`,
      direction: "east",
      stepIndex: step,
      subject: "math",
      name: `${GOBLIN_TITLES[i]} (${step}/9)`,
      storyBeat: GOBLIN_STORY_BEATS.east[i]!,
      x: 1390 + i * 84,
      y: 900 + yOffset,
      defeated: false,
    });
  }

  // South: from (1200, 1060) down to (1200, 1540)
  for (let i = 0; i < 9; i++) {
    const step = i + 1;
    const xOffset = i % 2 === 0 ? 42 : -42;
    goblins.push({
      id: `goblin-south-${step}`,
      direction: "south",
      stepIndex: step,
      subject: "english",
      name: `${GOBLIN_TITLES[i]} (${step}/9)`,
      storyBeat: GOBLIN_STORY_BEATS.south[i]!,
      x: 1200 + xOffset,
      y: 1060 + i * 58,
      defeated: false,
    });
  }

  // West: from (1010, 900) left to (330, 900)
  const westSubjects: RunSubject[] = ["science", "math", "english"];
  for (let i = 0; i < 9; i++) {
    const step = i + 1;
    const yOffset = i % 2 === 0 ? 40 : -40;
    goblins.push({
      id: `goblin-west-${step}`,
      direction: "west",
      stepIndex: step,
      subject: westSubjects[i % 3]!,
      name: `${GOBLIN_TITLES[i]} (${step}/9)`,
      storyBeat: GOBLIN_STORY_BEATS.west[i]!,
      x: 1010 - i * 84,
      y: 900 + yOffset,
      defeated: false,
    });
  }

  return goblins;
}

export function createInitialResources(): ResourceNodeData[] {
  const trees: Array<[string, OpenWorldDirection, number, number, boolean]> = [
    // North - Whispering Pines
    ["tree-n1", "north", 1070, 650, false],
    ["tree-n2", "north", 1330, 630, true],
    ["tree-n3", "north", 1020, 440, false],
    ["tree-n4", "north", 1370, 410, false],
    ["tree-n5", "north", 1110, 290, true],
    // East - Numberland Quarry
    ["tree-e1", "east", 1560, 770, false],
    ["tree-e2", "east", 1790, 1020, true],
    ["tree-e3", "east", 2010, 750, false],
    // South - Lexicon Ruins
    ["tree-s1", "south", 1050, 1180, false],
    ["tree-s2", "south", 1360, 1210, true],
    ["tree-s3", "south", 1030, 1430, false],
    ["tree-s4", "south", 1380, 1460, false],
    // West - Astral Overlook
    ["tree-w1", "west", 840, 770, false],
    ["tree-w2", "west", 620, 1010, true],
    ["tree-w3", "west", 420, 760, false],
    ["tree-w4", "west", 380, 1030, false],
  ];

  const rocks: Array<[string, OpenWorldDirection, number, number, boolean]> = [
    // North
    ["rock-n1", "north", 1290, 720, false],
    ["rock-n2", "north", 1120, 500, true],
    ["rock-n3", "north", 1320, 270, false],
    // East - Quarry has more rocks
    ["rock-e1", "east", 1480, 980, false],
    ["rock-e2", "east", 1680, 820, true],
    ["rock-e3", "east", 1860, 960, false],
    ["rock-e4", "east", 2040, 1040, true],
    ["rock-e5", "east", 2140, 820, false],
    // South
    ["rock-s1", "south", 1310, 1130, false],
    ["rock-s2", "south", 1110, 1340, true],
    ["rock-s3", "south", 1290, 1540, false],
    // West
    ["rock-w1", "west", 910, 990, false],
    ["rock-w2", "west", 690, 830, true],
    ["rock-w3", "west", 490, 960, false],
  ];

  return [
    ...trees.map(([id, direction, x, y, hasQuestion]) => ({
      id,
      kind: "tree" as const,
      direction,
      x,
      y,
      label: hasQuestion ? "Ancient Spirit Tree" : "Wild Pine Tree",
      harvested: false,
      hasQuestion,
    })),
    ...rocks.map(([id, direction, x, y, hasQuestion]) => ({
      id,
      kind: "rock" as const,
      direction,
      x,
      y,
      label: hasQuestion ? "Runic Boulder" : "Mossy Rock",
      harvested: false,
      hasQuestion,
    })),
  ];
}

export function createInitialShrines(): ShrineNodeData[] {
  return [
    {
      id: "shrine-n1",
      direction: "north",
      subject: "science",
      x: 1120,
      y: 590,
      label: "North Canopy Shrine",
      cleared: false,
    },
    {
      id: "shrine-n2",
      direction: "north",
      subject: "science",
      x: 1280,
      y: 360,
      label: "Elder Grove Shrine",
      cleared: false,
    },
    {
      id: "shrine-e1",
      direction: "east",
      subject: "math",
      x: 1580,
      y: 820,
      label: "East Quarry Shrine",
      cleared: false,
    },
    {
      id: "shrine-e2",
      direction: "east",
      subject: "math",
      x: 1920,
      y: 980,
      label: "Crystal Arch Shrine",
      cleared: false,
    },
    {
      id: "shrine-s1",
      direction: "south",
      subject: "english",
      x: 1120,
      y: 1210,
      label: "South Plaza Shrine",
      cleared: false,
    },
    {
      id: "shrine-s2",
      direction: "south",
      subject: "english",
      x: 1280,
      y: 1450,
      label: "Scribe's Pillar Shrine",
      cleared: false,
    },
    {
      id: "shrine-w1",
      direction: "west",
      subject: "math",
      x: 820,
      y: 820,
      label: "West Gate Shrine",
      cleared: false,
    },
    {
      id: "shrine-w2",
      direction: "west",
      subject: "english",
      x: 480,
      y: 980,
      label: "Starlight Altar Shrine",
      cleared: false,
    },
  ];
}

export function createInitialMonsters(): MonsterNodeData[] {
  return [
    {
      id: "monster-north",
      direction: "north",
      subject: "science",
      boss: resolveBossDefinition("eco-titan"),
      storyIntro:
        "Eco Titan rises around the oldest seed. “If I open the forest, how will I keep it safe?” Each science answer restores a memory of how living things survive together. Break the seal, not the guardian.",
      x: 1200,
      y: 175,
      hp: 100,
      maxHp: 100,
      defeated: false,
    },
    {
      id: "monster-east",
      direction: "east",
      subject: "math",
      boss: resolveBossDefinition("knowledge-golem"),
      storyIntro:
        "Knowledge Golem holds the unfinished bridge plan. “One wrong stone could hurt them.” Use mathematics to restore its trust in careful reasoning, revision, and the apprentices it once taught.",
      x: 2210,
      y: 900,
      hp: 100,
      maxHp: 100,
      defeated: false,
    },
    {
      id: "monster-south",
      direction: "south",
      subject: "english",
      boss: resolveBossDefinition("grammar-wyrm"),
      storyIntro:
        "Grammar Wyrm coils around the unsent letter. “A story with no ending cannot hurt anyone.” Use your understanding of language to return the missing voices and let their story continue.",
      x: 1200,
      y: 1625,
      hp: 100,
      maxHp: 100,
      defeated: false,
    },
    {
      id: "monster-west",
      direction: "west",
      subject: "science",
      boss: ASTRAL_SENTINEL_BOSS,
      storyIntro:
        "The Astral Sentinel asks you to surrender the lantern. “I can keep them safe if no one questions the seals.” Answer with the knowledge gathered across Animonia. Help its final guardian choose trust over silence.",
      x: 190,
      y: 900,
      hp: 100,
      maxHp: 100,
      defeated: false,
    },
  ];
}

export function angleToCompassArrow(angleRad: number): string {
  const deg = ((angleRad * 180) / Math.PI + 360) % 360;
  if (deg >= 337.5 || deg < 22.5) return "→";
  if (deg >= 22.5 && deg < 67.5) return "↘";
  if (deg >= 67.5 && deg < 112.5) return "↓";
  if (deg >= 112.5 && deg < 157.5) return "↙";
  if (deg >= 157.5 && deg < 202.5) return "←";
  if (deg >= 202.5 && deg < 247.5) return "↖";
  if (deg >= 247.5 && deg < 292.5) return "↑";
  return "↗";
}

export function computeCompassReadings(
  heroX: number,
  heroY: number,
  monsters: MonsterNodeData[]
): CompassReading[] {
  return monsters
    .map((m) => {
      const dx = m.x - heroX;
      const dy = m.y - heroY;
      const distPx = Math.hypot(dx, dy);
      const angleRad = Math.atan2(dy, dx);
      return {
        monsterId: m.id,
        name: m.boss.name,
        direction: m.direction,
        subject: m.subject,
        distanceMeters: Math.max(1, Math.round(distPx / 12)),
        angleRad,
        arrow: angleToCompassArrow(angleRad),
        defeated: m.defeated,
      };
    })
    .sort((a, b) => {
      if (a.defeated !== b.defeated) return a.defeated ? 1 : -1;
      return a.distanceMeters - b.distanceMeters;
    });
}

export function computeQuestTarget(
  heroX: number,
  heroY: number,
  goblins: GoblinNodeData[],
  monsters: MonsterNodeData[],
  activeDirection: OpenWorldDirection
): QuestTargetReading | null {
  const chapterMonster = monsters.find(
    (m) => m.direction === activeDirection && !m.defeated
  );
  if (!chapterMonster) {
    return null;
  }

  const nextGoblin = goblins
    .filter((g) => g.direction === activeDirection && !g.defeated)
    .sort((a, b) => a.stepIndex - b.stepIndex)[0];

  const target = nextGoblin
    ? {
        kind: "goblin" as const,
        targetId: nextGoblin.id,
        label: nextGoblin.name,
        stepNumber: nextGoblin.stepIndex,
        x: nextGoblin.x,
        y: nextGoblin.y,
      }
    : {
        kind: "monster" as const,
        targetId: chapterMonster.id,
        label: `BOSS: ${chapterMonster.boss.name}`,
        stepNumber: 10,
        x: chapterMonster.x,
        y: chapterMonster.y,
      };

  const dx = target.x - heroX;
  const dy = target.y - heroY;
  const angleRad = Math.atan2(dy, dx);
  return {
    kind: target.kind,
    targetId: target.targetId,
    direction: activeDirection,
    label: target.label,
    stepNumber: target.stepNumber,
    totalSteps: 10,
    distanceMeters: Math.max(1, Math.round(Math.hypot(dx, dy) / 12)),
    angleRad,
    arrow: angleToCompassArrow(angleRad),
    x: target.x,
    y: target.y,
  };
}
