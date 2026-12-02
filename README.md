# LIFEVERSE — City Stories

A browser-based 3D city exploration game. The scene uses locally bundled Kenney CC0 3D models for the character, buildings, cars, trees, and interior furniture; see [asset credits](./public/assets/kenney/ASSET-CREDITS.md).

## Run locally

```bash
npm install
npm run dev
```

Open the local URL printed by Vite. Create a production build with `npm run build`.

## Controls

- **WASD** or arrow keys: move; **Shift**: run; **Space**: jump
- **E**: interact with nearby residents, enter a parked vehicle/building, or exit
- **WASD** while driving: steer and accelerate; **S** brakes/reverses
- **Drag** the mouse or touch screen to look around; **Esc** pauses
- On touch devices: use the on-screen joystick and action buttons for movement, running, jumping, interaction, and driving

Choose **Bahasa Indonesia** or **English** in Settings. The selection is saved in browser local storage.

## Current game systems

- A larger, grid-based city with roads, crosswalks, trees, streetlights, and 32 accessible building entrances
- Animated player and 24 residents with simple walking, work, and interaction behaviors
- Parked and moving traffic, NPC drivers, traffic lights, and arcade-style player driving
- A furnished shared interior scene, dynamic sky, clouds, and day/night lighting
- Responsive HUD, position minimap, bilingual interaction prompts, and touch controls

This is a playable prototype, not a finished commercial-scale simulation. Residents reuse the bundled character model, building entrances lead to a shared interior layout, driving and traffic use simple arcade movement, and there is no multiplayer, persistence, or full health/needs simulation yet.
