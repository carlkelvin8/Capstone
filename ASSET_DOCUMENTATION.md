# Asset Documentation — 2D Character & Boss Pipeline

All 2D character, boss, and effect artwork resides under `public/game/assets/`.

## Source Artwork (`public/game/assets/source/`)

- `swordsman.png` (1024x1024 RGBA)
- `mage.png` (1024x1024 RGBA)
- `archer.png` (1024x1024 RGBA)
- `healer.png` (1024x1024 RGBA)
- `scholar.png` (1024x1024 RGBA)
- `knowledge-golem.jpg` (1024x1024 RGB, converted to alpha-transparent PNG assets via border + enclosed-pocket flood-fill)
- `eco-titan.jpg` (1024x1024 RGB, converted to alpha-transparent PNG assets)
- `grammar-wyrm.jpg` (1024x1024 RGB, converted to alpha-transparent PNG assets)

## Processed Playable Character Assets (`public/game/assets/characters/<slug>/`)

Each character (`swordsman`, `mage`, `archer`, `healer`, `scholar`) contains:
- `portrait.png` (`256x256` RGBA, transparent background, ground-aligned silhouette)
- `idle.png`, `walk.png`, `jump.png`, `attack.png`, `hurt.png`, `victory.png` (`128x128` RGBA, nearest-neighbor scaled for crisp pixel art)
- `manifest.json` (`animationMode: "procedural"`, frame & collision specs)

## Processed Boss Character Assets (`public/game/assets/bosses/<slug>/`)

Each boss (`knowledge-golem`, `eco-titan`, `grammar-wyrm`) contains:
- `portrait.png` (`256x256` RGBA, transparent background)
- `idle.png`, `attack.png`, `hurt.png`, `defeat.png` (`192x192` RGBA, ground-aligned transparent silhouettes)
- `manifest.json` (`animationMode: "procedural"`, visual effect metadata & future sprite-sheet specs)

## Animation Strategy & Sprite-Sheet Extension Path

Currently, characters and bosses ship as single-frame transparent pose textures paired with Phaser procedural tween choreography (`CharacterAnimationController` and `BossAnimationController`), explicitly labeled `animationMode: "procedural"` in manifests and registries. Both controllers automatically switch to frame-based `sprite.anims.play(...)` when multi-frame sprite sheets are added in the future (`animationMode: "spritesheet"`).

## Support Assets

- `public/game/assets/effects/{energy-blue,energy-green,energy-purple,energy-gold}.png`
- `public/game/assets/npcs/mentor-marker.png`
- `public/game/assets/ui/shield-emblem.png`
