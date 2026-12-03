export type CharacterSlug =
  | "swordsman"
  | "mage"
  | "archer"
  | "healer"
  | "scholar"
  | "carl-manahan";

export type CharacterAnimState =
  | "idle"
  | "walk"
  | "jump"
  | "fall"
  | "attack"
  | "hurt"
  | "victory";

export interface CharacterAnimationSpec {
  frames: number;
  frameRate: number;
  repeat: number;
}

export interface PlayableCharacterDefinition {
  id: string;
  slug: CharacterSlug;
  name: string;
  theme: string;
  description: string;
  portraitPath: string;
  gameplayTexturePath: string;
  poses: Record<Exclude<CharacterAnimState, "fall">, string>;
  spriteDimensions: { width: number; height: number };
  displayScale: number;
  origin: { x: number; y: number };
  collision: { width: number; height: number };
  animationMode: "procedural" | "spritesheet";
  animations: Record<CharacterAnimState, CharacterAnimationSpec>;
  attackStyle: {
    label: string;
    victoryLabel: string;
    effectColorHex: string;
    effectTexturePath: string;
    projectile: boolean;
  };
  isActive: boolean;
}

export const PLAYABLE_CHARACTER_REGISTRY: Record<
  CharacterSlug,
  PlayableCharacterDefinition
> = {
  swordsman: {
    id: "swordsman",
    slug: "swordsman",
    name: "Swordsman",
    theme: "Courage and determination",
    description:
      "Brown hair, silver armor, red cape, and crystal sword. Balances steady resolve with bold spirit.",
    portraitPath: "/game/assets/characters/swordsman/portrait.png",
    gameplayTexturePath: "/game/assets/characters/swordsman/idle.png",
    poses: {
      idle: "/game/assets/characters/swordsman/idle.png",
      walk: "/game/assets/characters/swordsman/walk.png",
      jump: "/game/assets/characters/swordsman/jump.png",
      attack: "/game/assets/characters/swordsman/attack.png",
      hurt: "/game/assets/characters/swordsman/hurt.png",
      victory: "/game/assets/characters/swordsman/victory.png",
    },
    spriteDimensions: { width: 128, height: 128 },
    displayScale: 0.38,
    origin: { x: 0.5, y: 0.95 },
    collision: { width: 24, height: 34 },
    animationMode: "procedural",
    animations: {
      idle: { frames: 1, frameRate: 4, repeat: -1 },
      walk: { frames: 1, frameRate: 8, repeat: -1 },
      jump: { frames: 1, frameRate: 6, repeat: 0 },
      fall: { frames: 1, frameRate: 4, repeat: 0 },
      attack: { frames: 1, frameRate: 10, repeat: 0 },
      hurt: { frames: 1, frameRate: 8, repeat: 0 },
      victory: { frames: 1, frameRate: 6, repeat: 0 },
    },
    attackStyle: {
      label: "Crystal Sword Slash",
      victoryLabel: "Raises crystal sword",
      effectColorHex: "#38bdf8",
      effectTexturePath: "/game/assets/effects/energy-blue.png",
      projectile: false,
    },
    isActive: true,
  },
  mage: {
    id: "mage",
    slug: "mage",
    name: "Mage",
    theme: "Curiosity and knowledge",
    description:
      "Purple wizard outfit, pointed star hat, and magical orb staff for arcane inquiry.",
    portraitPath: "/game/assets/characters/mage/portrait.png",
    gameplayTexturePath: "/game/assets/characters/mage/idle.png",
    poses: {
      idle: "/game/assets/characters/mage/idle.png",
      walk: "/game/assets/characters/mage/walk.png",
      jump: "/game/assets/characters/mage/jump.png",
      attack: "/game/assets/characters/mage/attack.png",
      hurt: "/game/assets/characters/mage/hurt.png",
      victory: "/game/assets/characters/mage/victory.png",
    },
    spriteDimensions: { width: 128, height: 128 },
    displayScale: 0.38,
    origin: { x: 0.5, y: 0.95 },
    collision: { width: 24, height: 34 },
    animationMode: "procedural",
    animations: {
      idle: { frames: 1, frameRate: 4, repeat: -1 },
      walk: { frames: 1, frameRate: 8, repeat: -1 },
      jump: { frames: 1, frameRate: 6, repeat: 0 },
      fall: { frames: 1, frameRate: 4, repeat: 0 },
      attack: { frames: 1, frameRate: 10, repeat: 0 },
      hurt: { frames: 1, frameRate: 8, repeat: 0 },
      victory: { frames: 1, frameRate: 6, repeat: 0 },
    },
    attackStyle: {
      label: "Arcane Energy Projectile",
      victoryLabel: "Magical star celebration",
      effectColorHex: "#c084fc",
      effectTexturePath: "/game/assets/effects/energy-purple.png",
      projectile: true,
    },
    isActive: true,
  },
  archer: {
    id: "archer",
    slug: "archer",
    name: "Archer",
    theme: "Focus and observation",
    description:
      "Green hood, woodland adventure outfit, bow, and fletched arrows tuned for sharp observation.",
    portraitPath: "/game/assets/characters/archer/portrait.png",
    gameplayTexturePath: "/game/assets/characters/archer/idle.png",
    poses: {
      idle: "/game/assets/characters/archer/idle.png",
      walk: "/game/assets/characters/archer/walk.png",
      jump: "/game/assets/characters/archer/jump.png",
      attack: "/game/assets/characters/archer/attack.png",
      hurt: "/game/assets/characters/archer/hurt.png",
      victory: "/game/assets/characters/archer/victory.png",
    },
    spriteDimensions: { width: 128, height: 128 },
    displayScale: 0.38,
    origin: { x: 0.5, y: 0.95 },
    collision: { width: 24, height: 34 },
    animationMode: "procedural",
    animations: {
      idle: { frames: 1, frameRate: 4, repeat: -1 },
      walk: { frames: 1, frameRate: 8, repeat: -1 },
      jump: { frames: 1, frameRate: 6, repeat: 0 },
      fall: { frames: 1, frameRate: 4, repeat: 0 },
      attack: { frames: 1, frameRate: 10, repeat: 0 },
      hurt: { frames: 1, frameRate: 8, repeat: 0 },
      victory: { frames: 1, frameRate: 6, repeat: 0 },
    },
    attackStyle: {
      label: "Arrow Projectile",
      victoryLabel: "Raises bow in triumph",
      effectColorHex: "#22c55e",
      effectTexturePath: "/game/assets/effects/energy-green.png",
      projectile: true,
    },
    isActive: true,
  },
  healer: {
    id: "healer",
    slug: "healer",
    name: "Healer",
    theme: "Support and perseverance",
    description:
      "White and blue robes with golden details and a luminous staff embodying calm perseverance.",
    portraitPath: "/game/assets/characters/healer/portrait.png",
    gameplayTexturePath: "/game/assets/characters/healer/idle.png",
    poses: {
      idle: "/game/assets/characters/healer/idle.png",
      walk: "/game/assets/characters/healer/walk.png",
      jump: "/game/assets/characters/healer/jump.png",
      attack: "/game/assets/characters/healer/attack.png",
      hurt: "/game/assets/characters/healer/hurt.png",
      victory: "/game/assets/characters/healer/victory.png",
    },
    spriteDimensions: { width: 128, height: 128 },
    displayScale: 0.38,
    origin: { x: 0.5, y: 0.95 },
    collision: { width: 24, height: 34 },
    animationMode: "procedural",
    animations: {
      idle: { frames: 1, frameRate: 4, repeat: -1 },
      walk: { frames: 1, frameRate: 8, repeat: -1 },
      jump: { frames: 1, frameRate: 6, repeat: 0 },
      fall: { frames: 1, frameRate: 4, repeat: 0 },
      attack: { frames: 1, frameRate: 10, repeat: 0 },
      hurt: { frames: 1, frameRate: 8, repeat: 0 },
      victory: { frames: 1, frameRate: 6, repeat: 0 },
    },
    attackStyle: {
      label: "Light Energy Projectile",
      victoryLabel: "Healing light celebration",
      effectColorHex: "#facc15",
      effectTexturePath: "/game/assets/effects/energy-gold.png",
      projectile: true,
    },
    isActive: true,
  },
  scholar: {
    id: "scholar",
    slug: "scholar",
    name: "Scholar",
    theme: "Intelligence and problem-solving",
    description:
      "Blue academic coat, glasses, and enchanted book suited for analytical problem-solving.",
    portraitPath: "/game/assets/characters/scholar/portrait.png",
    gameplayTexturePath: "/game/assets/characters/scholar/idle.png",
    poses: {
      idle: "/game/assets/characters/scholar/idle.png",
      walk: "/game/assets/characters/scholar/walk.png",
      jump: "/game/assets/characters/scholar/jump.png",
      attack: "/game/assets/characters/scholar/attack.png",
      hurt: "/game/assets/characters/scholar/hurt.png",
      victory: "/game/assets/characters/scholar/victory.png",
    },
    spriteDimensions: { width: 128, height: 128 },
    displayScale: 0.38,
    origin: { x: 0.5, y: 0.95 },
    collision: { width: 24, height: 34 },
    animationMode: "procedural",
    animations: {
      idle: { frames: 1, frameRate: 4, repeat: -1 },
      walk: { frames: 1, frameRate: 8, repeat: -1 },
      jump: { frames: 1, frameRate: 6, repeat: 0 },
      fall: { frames: 1, frameRate: 4, repeat: 0 },
      attack: { frames: 1, frameRate: 10, repeat: 0 },
      hurt: { frames: 1, frameRate: 8, repeat: 0 },
      victory: { frames: 1, frameRate: 6, repeat: 0 },
    },
    attackStyle: {
      label: "Knowledge Wave",
      victoryLabel: "Glowing book celebration",
      effectColorHex: "#3b82f6",
      effectTexturePath: "/game/assets/effects/energy-blue.png",
      projectile: true,
    },
    isActive: true,
  },
  "carl-manahan": {
    id: "carl-manahan",
    slug: "carl-manahan",
    name: "Carl Manahan",
    theme: "AI Drone Specialist",
    description:
      "A tech-savvy learner who uses AI drones to solve problems, explore, and overcome challenges.",
    portraitPath: "/game/assets/characters/carl-manahan/portrait.png",
    gameplayTexturePath: "/game/assets/characters/carl-manahan/idle.png",
    poses: {
      idle: "/game/assets/characters/carl-manahan/idle.png",
      walk: "/game/assets/characters/carl-manahan/walk.png",
      jump: "/game/assets/characters/carl-manahan/jump.png",
      attack: "/game/assets/characters/carl-manahan/attack.png",
      hurt: "/game/assets/characters/carl-manahan/hurt.png",
      victory: "/game/assets/characters/carl-manahan/victory.png",
    },
    spriteDimensions: { width: 128, height: 128 },
    displayScale: 0.38,
    origin: { x: 0.5, y: 0.95 },
    collision: { width: 24, height: 34 },
    animationMode: "procedural",
    animations: {
      idle: { frames: 1, frameRate: 4, repeat: -1 },
      walk: { frames: 1, frameRate: 8, repeat: -1 },
      jump: { frames: 1, frameRate: 6, repeat: 0 },
      fall: { frames: 1, frameRate: 4, repeat: 0 },
      attack: { frames: 1, frameRate: 10, repeat: 0 },
      hurt: { frames: 1, frameRate: 8, repeat: 0 },
      victory: { frames: 1, frameRate: 6, repeat: 0 },
    },
    attackStyle: {
      label: "Drone Strike",
      victoryLabel: "AI Drones celebrate",
      effectColorHex: "#38bdf8",
      effectTexturePath: "/game/assets/effects/energy-blue.png",
      projectile: true,
    },
    isActive: true,
  },
};

export const ALL_PLAYABLE_CHARACTERS = Object.values(
  PLAYABLE_CHARACTER_REGISTRY
);

export function getCharacterDefinition(
  slug?: string | null
): PlayableCharacterDefinition {
  if (slug && slug in PLAYABLE_CHARACTER_REGISTRY) {
    return PLAYABLE_CHARACTER_REGISTRY[slug as CharacterSlug];
  }
  return PLAYABLE_CHARACTER_REGISTRY.swordsman;
}
