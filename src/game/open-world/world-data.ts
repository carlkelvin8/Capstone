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
      "Timber Goblins are blocking the forest trail! Defeat 9 scouts to awaken Eco Titan.",
  },
  east: {
    title: "Numberland Quarry",
    subject: "math",
    subjectLabel: "Mathematics",
    color: "#38bdf8",
    chapterTitle: "Chapter II · The Numberland Quarry",
    chapterOpening:
      "Quarry Goblins stole the crystal runes! Clear 9 scouts to face Knowledge Golem.",
  },
  south: {
    title: "Lexicon Ruins",
    subject: "english",
    subjectLabel: "English",
    color: "#fbbf24",
    chapterTitle: "Chapter III · The Lexicon Ruins",
    chapterOpening:
      "Scribe Goblins scrambled the ancient scrolls! Defeat 9 scouts to challenge Grammar Wyrm.",
  },
  west: {
    title: "Astral Overlook",
    subject: "science",
    subjectLabel: "Mixed Lore",
    color: "#c084fc",
    chapterTitle: "Chapter IV · The Astral Overlook",
    chapterOpening:
      "Shadow Goblins guard the starlit ridge! Vanquish 9 scouts to confront Astral Sentinel.",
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
    "A forest scout leaps from the ferns—answer to clear the trailhead!",
    "Leaves rustle as a second goblin blocks the mossy bridge.",
    "A lantern goblin guards the creek; your wisdom lights the way.",
    "Mid-forest ambush! Answer swiftly to power up your blade.",
    "Halfway through the Pines—a slinger goblin aims from the pines!",
    "A shield goblin stands before the Elder Grove.",
    "Runic symbols glow on a goblin's club—break its guard!",
    "The Captain Goblin rallies the last forest patrol.",
    "Final Gatekeeper! Defeat this goblin to summon Eco Titan!",
  ],
  east: [
    "A quarry scout blocks the eastern gate with a math riddle!",
    "Sparks fly as a second goblin guards the stone cart.",
    "A lantern goblin hides behind the crystal pillars.",
    "The quarry deepens—solve this puzzle to push forward!",
    "Halfway to the core! A slinger goblin guards the bridge.",
    "A shield goblin blocks the runic quarry steps.",
    "Glowing numbers swirl around a runic goblin.",
    "The Quarry Captain steps forward—your combo grows stronger!",
    "Final Gatekeeper! Clear this goblin to face Knowledge Golem!",
  ],
  south: [
    "A mischievous goblin clutches torn pages from the southern ruins.",
    "Echoes ring out as a briar goblin blocks the stone archway.",
    "A lantern goblin guards the fallen library pillars.",
    "Ancient ink glows—answer correctly to mend the scroll!",
    "Halfway through the Ruins! A slinger goblin challenges your words.",
    "A shield goblin stands watch at Scribe's Plaza.",
    "Arcane letters orbit a runic goblin—decode its riddle!",
    "The Ruin Captain blocks the grand staircase.",
    "Final Gatekeeper! Defeat this goblin to awaken Grammar Wyrm!",
  ],
  west: [
    "A shadow scout emerges from the starlit mist!",
    "Floating crystals hum as a second goblin bars the ridge.",
    "A lantern goblin holds a stolen starlight shard.",
    "The astral wind rises—answer to steady your footing!",
    "Halfway to the Overlook! A slinger goblin tests your lore.",
    "A shield goblin guards the Starlight Altar.",
    "Cosmic runes shimmer around an elite runic goblin.",
    "The Astral Captain stands before the final summit.",
    "Final Gatekeeper! Defeat this goblin to confront Astral Sentinel!",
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
        "The canopy trembles! Eco Titan rises to test your mastery of Science.",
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
        "Stone pillars ignite! Knowledge Golem challenges your Mathematics power.",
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
        "Arcane pages swirl! Grammar Wyrm descends to test your English mastery.",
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
        "Starlight converges! Astral Sentinel awaits at the edge of the world.",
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
