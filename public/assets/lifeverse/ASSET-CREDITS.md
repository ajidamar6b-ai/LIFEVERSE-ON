# LIFEVERSE downloaded 3D assets

- `glb/cesium-man.glb`: Khronos glTF-Sample-Assets, CesiumMan rigged humanoid. Used as a replaceable real GLB character asset.
- `glb/muscle-car.glb`: Free Game Assets Mega Starter CC0, legacy model not loaded by the current game.
- `glb/street-lamp.glb`, `fire-hydrant.glb`, `bus-stop.glb`, `corner-shop.glb`, `hotel.glb`, `hospital.glb`, `school.glb`, `playground.glb`: CC0 kit-cidade-lowpoly models.
- `glb/owl.glb`, `glb/fox.glb`: Free Game Assets Mega Starter CC0.
- Residential, apartment, street furniture, power-pole, and Brazilian vegetation GLBs: `kit-cidade-lowpoly`, CC0 1.0.
- `glb/soldier.glb`: Three.js Khronos/Mixamo humanoid sample with idle, walk, and run animations.
- `glb/ferrari.glb`: legacy Three.js sample asset; not loaded by the current game.

## Realistic CC0 asset additions

The following optimized GLBs are sourced from Poly Haven, which releases its assets under CC0 1.0. Their source textures are embedded in the GLBs; optimization reduces texture resolution to 1K and simplifies meshes for browser performance.

- `glb/spectral-gt-rs.glb`: original, unbranded sports car by JaronKBragg7337, [source repository](https://github.com/JaronKBragg7337/spectral-gt-rs), dedicated to the public domain under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). The model is not a GTA asset or a branded vehicle.
- `glb/polyhaven/jacaranda-tree.glb`: Jacaranda tree, [Poly Haven](https://polyhaven.com/a/jacaranda_tree).
- `glb/polyhaven/urban-apartments-facade.glb`: modular urban apartment facade, [Poly Haven](https://polyhaven.com/a/modular_urban_apartments_facade).
- `glb/polyhaven/urban-apartments-facade-lite.glb`: browser-optimized, reduced-polygon version of the same CC0 facade set; this is the version instanced across mapped building footprints.
- `glb/polyhaven/street-lamp.glb`: street lamp, [Poly Haven](https://polyhaven.com/a/street_lamp_02).
- `glb/polyhaven/power-poles.glb`: modular electricity poles, [Poly Haven](https://polyhaven.com/a/modular_electricity_poles).
- `glb/polyhaven/armchair.glb`: modern armchair, [Poly Haven](https://polyhaven.com/a/modern_arm_chair_01).
- `glb/polyhaven/sofa.glb`: sofa, [Poly Haven](https://polyhaven.com/a/sofa_03).
- `glb/polyhaven/service-pistol.glb`: service pistol, [Poly Haven](https://polyhaven.com/a/service_pistol). In-game shooting is restricted to training targets; NPCs are not damageable.

The active city uses reduced-polygon wall and window facade modules, spatially streamed around the player, to assemble its building exteriors from OSM footprints. The original, full-detail facade GLB is retained as a source asset. The active drivable car uses the original unbranded CC0 sports-car model; its left/right door hinge nodes animate on interaction.

## City map data

- `maps/semanggi-city.json`: a local extract of OpenStreetMap roads, pedestrian paths, and building footprints for Semanggi and Bendungan Hilir, Jakarta. The source is [OpenStreetMap](https://www.openstreetmap.org/#map=16/-6.2185/106.8125), © OpenStreetMap contributors, available under the [Open Database License (ODbL) 1.0](https://opendatacommons.org/licenses/odbl/1-0/). The in-game map and generated city layout are derived from this data.

The map attribution is also shown in the in-game minimap and phone map. OpenStreetMap data is separate from the CC0 3D assets and retains its ODbL attribution/share-alike requirements.
