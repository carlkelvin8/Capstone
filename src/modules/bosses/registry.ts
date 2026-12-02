export type BossAnimState = "idle" | "attack" | "hurt" | "defeat";

export type BossVisualEffectType =
  | "blue_math_energy"
  | "nature_leaf_energy"
  | "purple_arcane_letters";

export interface BossCharacterDefinition {
  slug: string;
  name: string;
  defaultSubjectTheme: string;
  description: string;
  assessmentTheme: string;
  portraitPath: string;
  gameplayTexturePath: string;
  poses: Record<BossAnimState, string>;
  spriteDimensions: { width: number; height: number };
  origin: { x: number; y: number };
  animationMode: "procedural" | "spritesheet";
  visualEffectType: BossVisualEffectType;
  effectColorHex: string;
  effectTexturePath: string;
  defaultVisualHealth: number;
  isActive: boolean;
}

export const BOSS_CHARACTER_REGISTRY: Record<string, BossCharacterDefinition> =
  {
    "knowledge-golem": {
      slug: "knowledge-golem",
      name: "Knowledge Golem",
      defaultSubjectTheme: "Mathematics",
      description:
        "Large stone guardian with glowing blue mathematical symbols and a luminous knowledge core.",
      assessmentTheme:
        "Mathematical reasoning, calculations, logic, and problem-solving.",
      portraitPath: "/game/assets/bosses/knowledge-golem/portrait.png",
      gameplayTexturePath: "/game/assets/bosses/knowledge-golem/idle.png",
      poses: {
        idle: "/game/assets/bosses/knowledge-golem/idle.png",
        attack: "/game/assets/bosses/knowledge-golem/attack.png",
        hurt: "/game/assets/bosses/knowledge-golem/hurt.png",
        defeat: "/game/assets/bosses/knowledge-golem/defeat.png",
      },
      spriteDimensions: { width: 192, height: 192 },
      origin: { x: 0.5, y: 0.95 },
      animationMode: "procedural",
      visualEffectType: "blue_math_energy",
      effectColorHex: "#38bdf8",
      effectTexturePath: "/game/assets/effects/energy-blue.png",
      defaultVisualHealth: 100,
      isActive: true,
    },
    "eco-titan": {
      slug: "eco-titan",
      name: "Eco Titan",
      defaultSubjectTheme: "Science",
      description:
        "Forest guardian forged of living wood, leaves, wildflowers, vines, and emerald energy.",
      assessmentTheme:
        "Scientific knowledge, ecosystems, living organisms, and natural processes.",
      portraitPath: "/game/assets/bosses/eco-titan/portrait.png",
      gameplayTexturePath: "/game/assets/bosses/eco-titan/idle.png",
      poses: {
        idle: "/game/assets/bosses/eco-titan/idle.png",
        attack: "/game/assets/bosses/eco-titan/attack.png",
        hurt: "/game/assets/bosses/eco-titan/hurt.png",
        defeat: "/game/assets/bosses/eco-titan/defeat.png",
      },
      spriteDimensions: { width: 192, height: 192 },
      origin: { x: 0.5, y: 0.95 },
      animationMode: "procedural",
      visualEffectType: "nature_leaf_energy",
      effectColorHex: "#22c55e",
      effectTexturePath: "/game/assets/effects/energy-green.png",
      defaultVisualHealth: 100,
      isActive: true,
    },
    "grammar-wyrm": {
      slug: "grammar-wyrm",
      name: "Grammar Wyrm",
      defaultSubjectTheme: "English",
      description:
        "Purple arcane dragon accompanied by an enchanted book of words and reading comprehension.",
      assessmentTheme:
        "Vocabulary, grammar, reading comprehension, and communication.",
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
    },
  };

export const ALL_DEFAULT_BOSSES = Object.values(BOSS_CHARACTER_REGISTRY);

export function resolveBossDefinition(
  slug?: string | null
): BossCharacterDefinition {
  if (slug && slug in BOSS_CHARACTER_REGISTRY) {
    return BOSS_CHARACTER_REGISTRY[slug]!;
  }
  return BOSS_CHARACTER_REGISTRY["knowledge-golem"]!;
}

export function getBossEffectStyle(effectType?: string | null): {
  colorHex: string;
  texturePath: string;
} {
  switch (effectType) {
    case "nature_leaf_energy":
      return {
        colorHex: "#22c55e",
        texturePath: "/game/assets/effects/energy-green.png",
      };
    case "purple_arcane_letters":
      return {
        colorHex: "#c084fc",
        texturePath: "/game/assets/effects/energy-purple.png",
      };
    default:
      return {
        colorHex: "#38bdf8",
        texturePath: "/game/assets/effects/energy-blue.png",
      };
  }
}
