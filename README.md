# LIFEVERSE — City Stories

A playable Phase 1 browser-game foundation: explore a procedurally built Indonesian-inspired city block as a third-person character. The 3D avatar and environment are original procedural placeholders; there are no external game assets or multiplayer services.

## Run locally

```bash
npm install
npm run dev
```

Open the local URL printed by Vite. Create a production build with `npm run build`.

## Controls

- **WASD** or arrow keys: move
- **Shift**: run (uses stamina)
- **Space**: jump
- **Drag the mouse**: orbit the third-person camera
- **Esc**: pause or return to the game
- On touch screens: use the on-screen joystick, **Run**, and **Jump** buttons

Choose **Bahasa Indonesia** or **English** in Settings. The selection is saved in browser local storage.

## Foundation scope

The current build includes a small original city scene, basic building collision, a procedural animated humanoid, third-person movement, a stamina-aware HUD, a minimap-style placeholder, pause/settings screens, and responsive touch controls. The map, character art/rig, minimap, health/needs simulation, traffic, NPCs, vehicles, and multiplayer are not yet full game systems; later phases can replace or extend these foundation pieces.
