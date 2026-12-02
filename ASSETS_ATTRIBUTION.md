# Game Assets & Attribution

## Playable Character, NPC & Platform Sprite Sheets

- **Source**: Procedurally generated at runtime in `src/modules/game-engine/scenes/PreloadScene.ts` using HTML5 Canvas 2D API.
- **License**: Original project assets (CC0 / MIT-compatible, no external attribution required).
- **Optimization**: Generated once per Phaser texture manager lifecycle and reused across scenes via `AnimationSystem`.

## Tiled Map Editor Templates

- **Files**: `public/maps/*.json` (e.g., `public/maps/starter-meadow.json`)
- **Format**: Tiled Map Editor JSON (`1.10`), orthogonal orientation, `32x32` tile grid.
- **License**: Original project map templates (CC0 / MIT-compatible).

## Adding External CC0 / CC-BY Assets

If external sprite sheets or tilesets (e.g., Kenney.nl CC0 packs or OpenGameArt CC-BY 4.0) are added to `public/assets/game/`:
1. Record the asset pack name, author, license, and URL in this file.
2. Reference the asset path in `PreloadScene.ts` or the world's `assets_json` metadata.
