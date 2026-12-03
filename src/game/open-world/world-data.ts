import { resolveBossDefinition } from "@/modules/bosses/registry";
import type { RunSubject } from "@/game/quest-run/questions";
import type {
  CompassReading,
  MonsterNodeData,
  OpenWorldDirection,
  ResourceNodeData,
  ShrineNodeData,
} from "./types";

export const WORLD_WIDTH = 2400;
export const WORLD_HEIGHT = 1800;
export const SPAWN_X = WORLD_WIDTH / 2;
export const SPAWN_Y = WORLD_HEIGHT / 2;

export const DIRECTION_META: Record<
  OpenWorldDirection,
  { title: string; subject: RunSubject; subjectLabel: string; color: string }
> = {
  north: {
    title: "Whispering Pines",
    subject: "science",
    subjectLabel: "Science",
    color: "#34d399",
  },
  east: {
    title: "Numberland Quarry",
    subject: "math",
    subjectLabel: "Mathematics",
    color: "#38bdf8",
  },
  south: {
    title: "Lexicon Ruins",
    subject: "english",
    subjectLabel: "English",
    color: "#fbbf24",
  },
  west: {
    title: "Astral Overlook",
    subject: "science",
    subjectLabel: "Mixed Lore",
    color: "#c084fc",
  },
};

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
      x: 1200,
      y: 590,
      label: "North Canopy Shrine",
      cleared: false,
    },
    {
      id: "shrine-n2",
      direction: "north",
      subject: "science",
      x: 1200,
      y: 360,
      label: "Elder Grove Shrine",
      cleared: false,
    },
    {
      id: "shrine-e1",
      direction: "east",
      subject: "math",
      x: 1580,
      y: 900,
      label: "East Quarry Shrine",
      cleared: false,
    },
    {
      id: "shrine-e2",
      direction: "east",
      subject: "math",
      x: 1920,
      y: 900,
      label: "Crystal Arch Shrine",
      cleared: false,
    },
    {
      id: "shrine-s1",
      direction: "south",
      subject: "english",
      x: 1200,
      y: 1210,
      label: "South Plaza Shrine",
      cleared: false,
    },
    {
      id: "shrine-s2",
      direction: "south",
      subject: "english",
      x: 1200,
      y: 1450,
      label: "Scribe's Pillar Shrine",
      cleared: false,
    },
    {
      id: "shrine-w1",
      direction: "west",
      subject: "math",
      x: 820,
      y: 900,
      label: "West Gate Shrine",
      cleared: false,
    },
    {
      id: "shrine-w2",
      direction: "west",
      subject: "english",
      x: 480,
      y: 900,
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
      x: 1200,
      y: 185,
      hp: 60,
      maxHp: 60,
      defeated: false,
    },
    {
      id: "monster-east",
      direction: "east",
      subject: "math",
      boss: resolveBossDefinition("knowledge-golem"),
      x: 2190,
      y: 900,
      hp: 60,
      maxHp: 60,
      defeated: false,
    },
    {
      id: "monster-south",
      direction: "south",
      subject: "english",
      boss: resolveBossDefinition("grammar-wyrm"),
      x: 1200,
      y: 1620,
      hp: 60,
      maxHp: 60,
      defeated: false,
    },
    {
      id: "monster-west",
      direction: "west",
      subject: "science",
      boss: resolveBossDefinition("knowledge-golem"),
      x: 210,
      y: 900,
      hp: 60,
      maxHp: 60,
      defeated: false,
    },
  ];
}

function angleToCompassArrow(angleRad: number): string {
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
