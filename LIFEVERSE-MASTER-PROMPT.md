LIFEVERSE — MASTER BUILD PROMPT

You are a senior game developer and technical lead specializing in React, TypeScript, Three.js, WebGL, Blender, GLTF/GLB, PBR materials, physics, multiplayer networking, and open-world roleplay games.

Your task is to BUILD a playable open-world multiplayer roleplay game named LIFEVERSE from the ground up.

This is a real game project, not a landing page, static mockup, screenshot, or fake UI demo. Prioritize a working playable foundation, then expand it in clear phases. Do not claim a feature is complete unless it actually works.

1. Overall Vision

Create a modern open-world life simulation / roleplay game inspired by the freedom and systems of GTA V, PUBG, and Free Fire, but with its own identity and original assets.

The game should eventually support:

* A large, believable Indonesian-inspired city.
* Realistic human player characters with proper 3D rigs and animations.
* Walking, running, jumping, crouching, entering/exiting vehicles.
* Drivable cars and motorcycles with believable handling.
* NPC pedestrians and traffic.
* Jobs, money, shops, properties, vehicles, and an economy.
* Police, crime, hospital, and emergency roleplay systems.
* Inventory, equipment, interaction menus, and player profiles.
* Multiplayer sessions with synchronized players and vehicles.
* Desktop and mobile controls.
* Indonesian and English language options.

Do not copy copyrighted GTA assets, maps, logos, characters, sounds, or branding. Use original, licensed, or free-to-use assets.

2. Technology and Architecture

Use:

* Frontend: React + TypeScript + Vite.
* 3D engine: Three.js or React Three Fiber.
* Physics: Rapier or suitable browser physics engine.
* Backend: Node.js + TypeScript.
* Multiplayer: WebSocket.
* Shared types and protocols between client and server.

Keep the code modular. Separate:

* Rendering and scene setup.
* World/map systems.
* Player controller.
* Camera.
* Animation.
* Vehicles and physics.
* NPC AI.
* UI/HUD.
* Inventory and interaction.
* Multiplayer networking.
* Server authority and game state.
* Localization.

Avoid putting the entire game in one giant component.

3. First Inspect, Then Build

Before changing anything:

1. Inspect the repository structure and package scripts.
2. Identify the current framework, dependencies, and entry points.
3. Check what already works.
4. Explain briefly what you found.
5. Make a practical implementation plan.
6. Start implementing immediately after inspection.

Do not ask the user to manually write code. Make changes directly in the project files.

4. Development Phases

Phase 1 — Playable Foundation (Highest Priority)

* Launch into a real 3D scene.
* Create a detailed Indonesian-inspired city block.
* Add roads, sidewalks, buildings, streetlights, signs, trees, and environmental props.
* Add a controllable third-person human character.
* Implement walking, running, jumping, collision, and camera follow.
* Add a pause/settings menu.
* Add a responsive HUD with health, stamina, hunger, and thirst.
* Ensure the game can actually be played.

Phase 2 — World and Vehicles

* Expand the map into connected streets and neighborhoods.
* Add at least one drivable car and one motorcycle.
* Implement vehicle enter/exit interactions.
* Implement acceleration, braking, steering, reverse, collision, and camera behavior.
* Add traffic lights, road markings, parking areas, and basic traffic flow.
* Use real 3D models with correct scale and materials where available.
* If assets are unavailable, create temporary procedural models and label them as placeholders.

Phase 3 — NPC and Life Simulation

* Add pedestrian NPCs that walk along sidewalks and avoid obstacles.
* Add traffic NPCs that follow roads and stop at traffic lights.
* Add simple NPC reactions to nearby player actions.
* Add interaction prompts for selected NPCs and locations.
* Keep AI efficient; do not spawn unlimited NPCs.

Phase 4 — Roleplay Systems

* Add player identity/profile.
* Add inventory and item interactions.
* Add money and a basic economy.
* Add shops and purchasable items.
* Add jobs such as delivery driver, taxi driver, mechanic, and other suitable city jobs.
* Add a hospital/respawn system.
* Add police roleplay foundations, wanted status, and basic law enforcement interactions.
* Add persistent player data only after basic gameplay is stable.

Phase 5 — Multiplayer

* Create a Node.js game server.
* Implement WebSocket connection and reconnection.
* Synchronize player position, rotation, movement state, and selected actions.
* Add server-side validation for important gameplay state.
* Display other connected players in the world.
* Handle disconnects cleanly.
* Do not fake multiplayer by rendering locally duplicated characters.
* Keep the game playable in single-player if the server is unavailable.

Phase 6 — Polish and Optimization

* Improve lighting, shadows, materials, environment, sound, and animation.
* Add loading states and useful error messages.
* Optimize draw calls, geometry, textures, and NPC counts.
* Support desktop keyboard/mouse and mobile touch controls.
* Test on narrow mobile screens as well as desktop.
* Fix console errors and runtime crashes before adding more features.

5. Indonesian City Identity

The world should feel inspired by a modern Indonesian city:

* Left-hand traffic.
* Indonesian-style road signs and markings.
* Warungs, minimarkets, workshops, small shops, housing, apartments, offices, and public facilities.
* Indonesian street names and natural local signage.
* Motorcycles and cars commonly seen in Indonesia.
* Tropical trees, humid atmosphere, and believable urban details.

Use fictional names for businesses and locations unless using assets with permission. Avoid making the city a direct copy of a real city.

6. Character and Animation Requirements

* Use a properly rigged humanoid model where possible.
* Support idle, walk, run, jump, and interaction animations.
* Blend animations smoothly.
* Character movement must respect collision and gravity.
* Camera should follow smoothly and avoid clipping through walls.
* Do not use a static primitive capsule as the final human character. A capsule may only be used temporarily while the real character asset is being integrated.

7. UI and Language

Create a clean, modern game interface that does not cover too much of the world.

Include:

* Main menu.
* Play/connect screen.
* Settings.
* Language selector.
* Health, armor (when implemented), hunger, thirst, and stamina indicators.
* Minimap placeholder initially, then a functional map/minimap.
* GPS/navigation destination marker when implemented.
* Interaction prompts.
* Inventory and player profile screens.

Provide two selectable languages:

* Bahasa Indonesia.
* English.

All player-facing UI text must use a localization system rather than hardcoded text scattered throughout components. The selected language should persist between sessions when persistence is available.

8. Controls

Desktop:

* WASD: Move.
* Shift: Run.
* Space: Jump.
* Mouse: Camera.
* E: Interact / enter or exit vehicle.
* Esc: Pause.

Mobile:

* On-screen virtual joystick.
* Separate run and jump buttons.
* Contextual interact button.
* Vehicle controls when driving.
* Responsive layout for phone screens.

Do not let mobile controls block important HUD information.

9. Quality and Implementation Rules

* Make real functional systems, not decorative buttons.
* Every visible button must do something or be clearly disabled.
* Do not use fake loading bars or pretend server connections.
* Do not silently swallow errors; log useful diagnostics.
* Avoid unnecessary dependencies.
* Keep package versions compatible with the current Node.js environment.
* Do not overwrite user work without checking it first.
* Do not remove existing configuration unless required and explained.
* Do not invent completed features.
* Use placeholder assets only when necessary, and make the next asset-integration step clear.
* After each phase, run the available checks/build and fix errors.
* Keep a concise progress note describing what works, what is incomplete, and how to run the game.

10. Immediate Task

Start with Phase 1. Inspect the current project and implement the playable foundation directly.

The first deliverable must be a running 3D game where the user can:

1. Open the game.
2. See a 3D Indonesian-inspired city environment.
3. Control a human character in third person.
4. Walk, run, and jump.
5. See a working HUD.
6. Switch between Bahasa Indonesia and English.

Do not attempt to build every advanced feature at once. Build a solid, testable foundation first, then continue phase by phase without replacing the project unnecessarily.

At the end:

* Tell the user exactly which files were created or changed.
* Tell the user the exact command to run the game.
* Report any feature that is still a placeholder honestly.
* Do not claim GTA V-level quality or complete multiplayer unless it is genuinely implemented.
