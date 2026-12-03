# LIFEVERSE — City Stories

A browser-based 3D city exploration game. Its street layout and building footprints are based on an offline OpenStreetMap extract of Semanggi and Bendungan Hilir, Jakarta. The scene uses locally bundled CC0 GLB architecture and props, Poly Haven PBR textures, a partly-cloudy HDRI, and an original unbranded sports-car model. No GTA map, character, logo, or vehicle assets are used. See the [LIFEVERSE asset credits](./public/assets/lifeverse/ASSET-CREDITS.md), [Poly Haven credits](./public/assets/polyhaven/ASSET-CREDITS.md), and [Kenney credits](./public/assets/kenney/ASSET-CREDITS.md).

## Run locally

```bash
npm install
npm run dev
```

Open the local URL printed by Vite. Create a production build with `npm run build`.

## Controls

- **WASD** or arrow keys: move; **Shift**: run; **Space**: jump
- **E**: interact with nearby residents, enter a parked vehicle/building, or exit
- **G** or the on-screen **Pintu / Door** button: open or close a nearby vehicle door
- **WASD** while driving: steer and accelerate; **S** brakes/reverses
- **Drag** the mouse or touch screen to look around; **Esc** pauses
- On touch devices: use the on-screen joystick and action buttons for movement, running, jumping, interaction, and driving

Choose **Bahasa Indonesia** or **English** in Settings. The selection is saved in browser local storage.

## Current game systems

- An approximately 1.08 km square Jakarta district built from OpenStreetMap roads, pedestrian paths, and building footprints; textured asphalt, raised pavement sidewalks and curbs, and elevated bridge/road segments
- Modular CC0 GLB facades placed along mapped building footprints, plus mapped pedestrian and vehicle routes
- Play begins after the city, local GLB assets, and initial visible scene are loaded and GPU-warmed; nearby building chunks are then reused as the player travels
- Instanced 3D trees and street props, a CC0 sports-car GLB with animated door hinges and wheels, PBR road surfaces, and a partly-cloudy sky HDRI
- Animated player and 48 residents with simple walking, work, and interaction behaviors
- Parked and moving traffic, NPC drivers, traffic lights, and arcade-style player driving
- An in-game phone with a player-position-aware map, camera, messages, wallet, and jobs; a furnished shared interior; Indonesian/English interface; and mobile controls
- Responsive HUD, position minimap, bilingual interaction prompts, and touch controls

This is a playable prototype, not a finished commercial-scale simulation. OpenStreetMap supplies the 2D street and footprint layout, not scanned 3D buildings; facade modules are repeated along those footprints, and bridge heights are estimated from OSM layer/bridge tags. The player/NPC rigs are sample assets rather than a custom character pack. Building entrances share one interior layout, traffic uses simple arcade movement, phone apps are local game UI, and there is no multiplayer, persistence, or full health/needs simulation yet. Vehicle and architecture assets are generic and unbranded; exact Toyota/BMW/Honda models require separately licensed or CC0 model files.
