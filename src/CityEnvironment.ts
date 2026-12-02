import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { BuildingDoor, GameAssets, PbrTextureSet } from './gameTypes';

const BLOCK_COUNT = 10;
const BLOCK_SIZE = 100;
const ROAD_WIDTH = 14;
const SIDEWALK_WIDTH = 4;
const SIDEWALK_OFFSET = 10.4;
const CITY_SIZE = BLOCK_COUNT * BLOCK_SIZE + ROAD_WIDTH * 4;
const ROAD_LINES = Array.from(
  { length: BLOCK_COUNT + 1 },
  (_, index) => (index - BLOCK_COUNT / 2) * BLOCK_SIZE,
);

export const CITY_LIMIT = 540;

export class CityEnvironment {
  readonly root = new THREE.Group();
  readonly interior = new THREE.Group();
  readonly colliders: THREE.Box3[] = [];
  readonly doors: BuildingDoor[] = [];
  readonly pedestrianRoutes: THREE.Vector3[][] = [];
  private readonly scene: THREE.Scene;
  private readonly assets: GameAssets;
  private readonly ownedTextures = new Set<THREE.Texture>();
  private readonly buildingNames = [
    'Warung Senja', 'Kedai Rasa', 'Toko Makmur', 'Kopi Pagi',
    'Bengkel Jaya', 'Minimarket Pelangi', 'Apotek Sehat', 'Rumah Baca',
    'Klinik Harmoni', 'Laundry Bersih', 'Kantor Pos', 'Toko Buah',
    'Roti Pagi', 'Pasar Kecil', 'Studio Karya', 'Koperasi Warga',
  ];

  constructor(scene: THREE.Scene, assets: GameAssets) {
    this.scene = scene;
    this.assets = assets;
    this.root.name = 'Nusantara City';
    this.interior.name = 'Building Interior';
    this.interior.visible = false;
    scene.add(this.root, this.interior);
  }

  build(): void {
    this.buildGroundAndRoads();
    this.buildBuildings();
    this.buildTrees();
    this.buildStreetProps();
    this.buildInterior();
  }

  addGlbLandmarks(): void {
    const poleTemplate = this.assets.glbModels.powerPole;
    const lampTemplate = this.assets.glbModels.streetLamp;
    this.root.traverse((object) => {
      if (object.name === 'procedural-street-pole-layer' && poleTemplate) object.visible = false;
      if (object.name === 'procedural-street-lamp-layer' && lampTemplate) object.visible = false;
    });

    const landmarkNames: Array<[string, number, number, number]> = [
      ['cornerShop', -310, -310, 0],
      ['hotel', 310, -310, Math.PI],
      ['hospital', 310, 310, -Math.PI / 2],
      ['school', -310, 310, Math.PI / 2],
      ['tallBuilding', -410, 210, 0],
      ['apartment', 410, -210, Math.PI],
    ];
    for (const [name, x, z, yaw] of landmarkNames) {
      const template = this.assets.glbModels[name];
      if (!template) continue;
      const model = template.clone(true);
      this.fitGlb(model, name === 'school' || name === 'hospital' ? 18 : 15);
      model.position.set(x, 0, z);
      model.rotation.y = yaw;
      model.traverse((object) => {
        if (object instanceof THREE.Mesh) {
          object.castShadow = true;
          object.receiveShadow = true;
        }
      });
      this.root.add(model);
    }

    const trees = ['yellowIpe', 'buriti', 'araucaria'];
    for (let index = 0; index < 28; index += 1) {
      const template = this.assets.glbModels[trees[index % trees.length]];
      if (!template) continue;
      const model = template.clone(true);
      this.fitGlb(model, 7 + (index % 4) * 0.8);
      const ring = 60 + (index % 5) * 72;
      const angle = (index / 28) * Math.PI * 2;
      model.position.set(Math.cos(angle) * ring, 0, Math.sin(angle) * ring);
      model.rotation.y = angle + 0.4;
      this.root.add(model);
    }


    const owlTemplate = this.assets.glbModels.owl;
    if (owlTemplate) {
      for (let index = 0; index < 8; index += 1) {
        const owl = owlTemplate.clone(true);
        this.fitGlb(owl, 1.15);
        const angle = (index / 8) * Math.PI * 2;
        owl.position.set(0 + Math.cos(angle) * (150 + index * 18), 18 + (index % 3) * 5, 80 + Math.sin(angle) * 100);
        owl.rotation.y = angle + Math.PI;
        owl.userData.birdAngle = angle;
        owl.userData.birdRadius = 150 + index * 18;
        owl.userData.birdHeight = 18 + (index % 3) * 5;
        this.root.add(owl);
      }
    }

    this.addGlbStreetProps(poleTemplate, lampTemplate);
  }

  updateGlbLife(delta: number, elapsed: number): void {
    this.root.children.forEach((object) => {
      if (typeof object.userData.birdAngle !== 'number') return;
      object.userData.birdAngle += delta * 0.08;
      const angle = object.userData.birdAngle;
      const radius = object.userData.birdRadius as number;
      object.position.set(Math.cos(angle) * radius, object.userData.birdHeight as number + Math.sin(elapsed * 1.7 + radius) * 2, 80 + Math.sin(angle) * radius);
      object.rotation.y = angle + Math.PI;
    });
  }

  private fitGlb(model: THREE.Object3D, targetHeight: number): void {
    model.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(model);
    const size = bounds.getSize(new THREE.Vector3());
    const height = Math.max(size.y, 0.01);
    model.scale.multiplyScalar(targetHeight / height);
    model.updateMatrixWorld(true);
    const fitted = new THREE.Box3().setFromObject(model);
    model.position.y -= fitted.min.y;
  }

  private addGlbStreetProps(
    poleTemplate: THREE.Object3D | undefined,
    lampTemplate: THREE.Object3D | undefined,
  ): void {
    if (!poleTemplate && !lampTemplate) return;

    for (const line of ROAD_LINES) {
      for (let distance = -450; distance <= 450; distance += 180) {
        for (const side of [-1, 1]) {
          if (poleTemplate) {
            const pole = poleTemplate.clone(true);
            this.fitGlb(pole, 5.2);
            pole.position.set(line + side * SIDEWALK_OFFSET, 0, distance);
            pole.traverse((object) => {
              if (object instanceof THREE.Mesh) {
                object.castShadow = true;
                object.receiveShadow = true;
              }
            });
            this.root.add(pole);

            const crossPole = poleTemplate.clone(true);
            this.fitGlb(crossPole, 5.2);
            crossPole.position.set(distance, 0, line + side * SIDEWALK_OFFSET);
            crossPole.traverse((object) => {
              if (object instanceof THREE.Mesh) {
                object.castShadow = true;
                object.receiveShadow = true;
              }
            });
            this.root.add(crossPole);
          }

          if (lampTemplate) {
            const lamp = lampTemplate.clone(true);
            this.fitGlb(lamp, 1.4);
            lamp.position.set(line + side * SIDEWALK_OFFSET + side * 0.75, 4.95, distance);
            lamp.traverse((object) => {
              if (object instanceof THREE.Mesh) {
                object.castShadow = true;
                object.receiveShadow = true;
              }
            });
            this.root.add(lamp);

            const crossLamp = lampTemplate.clone(true);
            this.fitGlb(crossLamp, 1.4);
            crossLamp.position.set(distance, 4.95, line + side * SIDEWALK_OFFSET + side * 0.75);
            crossLamp.rotation.y = Math.PI / 2;
            crossLamp.traverse((object) => {
              if (object instanceof THREE.Mesh) {
                object.castShadow = true;
                object.receiveShadow = true;
              }
            });
            this.root.add(crossLamp);
          }
        }
      }
    }
  }

  dispose(): void {
    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();
    for (const group of [this.root, this.interior]) {
      group.traverse((object) => {
        if (!(object instanceof THREE.Mesh)) return;
        geometries.add(object.geometry);
        const meshMaterials = Array.isArray(object.material) ? object.material : [object.material];
        meshMaterials.forEach((material) => materials.add(material));
      });
      this.scene.remove(group);
    }
    geometries.forEach((geometry) => geometry.dispose());
    materials.forEach((material) => material.dispose());
    this.ownedTextures.forEach((texture) => texture.dispose());
    this.ownedTextures.clear();
  }

  setTrafficLight(red: boolean): void {
    const redLight = this.root.getObjectByName('traffic-signal-red');
    const greenLight = this.root.getObjectByName('traffic-signal-green');
    if (redLight instanceof THREE.Mesh && redLight.material instanceof THREE.MeshStandardMaterial) {
      redLight.material.emissiveIntensity = red ? 2 : 0.12;
    }
    if (greenLight instanceof THREE.Mesh && greenLight.material instanceof THREE.MeshStandardMaterial) {
      greenLight.material.emissiveIntensity = red ? 0.12 : 2;
    }
  }

  private buildGroundAndRoads(): void {
    const groundMaterial = this.createPbrMaterial(this.assets.grass, 0.2);
    const ground = new THREE.Mesh(this.createTiledPlane(CITY_SIZE + 180, CITY_SIZE + 180, 9), groundMaterial);
    ground.position.y = -0.13;
    ground.receiveShadow = true;
    this.root.add(ground);

    const roadMaterial = this.createPbrMaterial(this.assets.asphalt, 0.34);
    const sidewalkMaterial = this.createPbrMaterial(this.assets.pavement, 0.22);
    for (const line of ROAD_LINES) {
      const northSouth = new THREE.Mesh(this.createTiledPlane(ROAD_WIDTH, CITY_SIZE, 7), roadMaterial);
      northSouth.position.set(line, -0.035, 0);
      northSouth.receiveShadow = true;
      this.root.add(northSouth);

      const eastWest = new THREE.Mesh(this.createTiledPlane(CITY_SIZE, ROAD_WIDTH, 7), roadMaterial);
      eastWest.position.set(0, -0.032, line);
      eastWest.receiveShadow = true;
      this.root.add(eastWest);

      for (const side of [-1, 1]) {
        const sidewalkZ = new THREE.Mesh(
          this.createTiledPlane(SIDEWALK_WIDTH, CITY_SIZE, 3.2),
          sidewalkMaterial,
        );
        sidewalkZ.position.set(line + side * SIDEWALK_OFFSET, 0.015, 0);
        sidewalkZ.receiveShadow = true;
        this.root.add(sidewalkZ);

        const sidewalkX = new THREE.Mesh(
          this.createTiledPlane(CITY_SIZE, SIDEWALK_WIDTH, 3.2),
          sidewalkMaterial,
        );
        sidewalkX.position.set(0, 0.018, line + side * SIDEWALK_OFFSET);
        sidewalkX.receiveShadow = true;
        this.root.add(sidewalkX);
      }
    }

    this.buildRoadMarkings();
  }

  private buildRoadMarkings(): void {
    const dashTransforms: THREE.Matrix4[] = [];
    const centerGeometry = new THREE.BoxGeometry(0.13, 0.024, 4.5);
    const centerMaterial = new THREE.MeshStandardMaterial({ color: '#dfcf9e', roughness: 0.82 });
    for (const line of ROAD_LINES) {
      for (let distance = -CITY_LIMIT; distance <= CITY_LIMIT; distance += 14) {
        if (ROAD_LINES.some((roadLine) => Math.abs(distance - roadLine) < 9)) continue;
        dashTransforms.push(new THREE.Matrix4().makeTranslation(line, 0.013, distance));
        dashTransforms.push(
          new THREE.Matrix4()
            .makeRotationY(Math.PI / 2)
            .setPosition(distance, 0.013, line),
        );
      }
    }
    this.addInstanced(this.root, centerGeometry, centerMaterial, dashTransforms);

    const crossingGeometry = new THREE.BoxGeometry(4.5, 0.026, 0.42);
    const crossingMaterial = new THREE.MeshStandardMaterial({ color: '#e5e2d6', roughness: 0.88 });
    const crossingTransforms: THREE.Matrix4[] = [];
    for (const z of ROAD_LINES) {
      for (const x of ROAD_LINES) {
        for (let index = 0; index < 6; index += 1) {
          const offset = (index - 2.5) * 0.78;
          for (const sign of [-1, 1]) {
            crossingTransforms.push(
              new THREE.Matrix4().makeTranslation(x + sign * 9.4, 0.025, z + offset),
            );
            crossingTransforms.push(
              new THREE.Matrix4()
                .makeRotationY(Math.PI / 2)
                .setPosition(x + offset, 0.025, z + sign * 9.4),
            );
          }
        }
      }
    }
    this.addInstanced(this.root, crossingGeometry, crossingMaterial, crossingTransforms);
  }

  private buildBuildings(): void {
    const plasterGeometries: THREE.BufferGeometry[] = [];
    const brickGeometries: THREE.BufferGeometry[] = [];
    const flatRoofTransforms: THREE.Matrix4[] = [];
    const houseRoofTransforms: THREE.Matrix4[] = [];
    const roofTankTransforms: THREE.Matrix4[] = [];
    const windowFrameTransforms: THREE.Matrix4[] = [];
    const windowGlassTransforms: THREE.Matrix4[] = [];
    const doorTransforms: THREE.Matrix4[] = [];
    const awningTransforms: THREE.Matrix4[] = [];
    let buildingIndex = 0;

    for (let blockX = 0; blockX < BLOCK_COUNT; blockX += 1) {
      for (let blockZ = 0; blockZ < BLOCK_COUNT; blockZ += 1) {
        const west = ROAD_LINES[blockX];
        const east = ROAD_LINES[blockX + 1];
        const north = ROAD_LINES[blockZ];
        const south = ROAD_LINES[blockZ + 1];
        const centerX = (west + east) / 2;
        const centerZ = (north + south) / 2;
        this.pedestrianRoutes.push([
          new THREE.Vector3(west + SIDEWALK_OFFSET, 0, north + SIDEWALK_OFFSET),
          new THREE.Vector3(east - SIDEWALK_OFFSET, 0, north + SIDEWALK_OFFSET),
          new THREE.Vector3(east - SIDEWALK_OFFSET, 0, south - SIDEWALK_OFFSET),
          new THREE.Vector3(west + SIDEWALK_OFFSET, 0, south - SIDEWALK_OFFSET),
        ]);

        const lots: Array<{
          x: number;
          z: number;
          side: 'west' | 'east' | 'north' | 'south';
          width: number;
          depth: number;
        }> = [
          { x: west + 20, z: centerZ, side: 'west', width: 18, depth: 26 },
          { x: east - 20, z: centerZ, side: 'east', width: 18, depth: 26 },
          { x: centerX, z: north + 20, side: 'north', width: 26, depth: 18 },
          { x: centerX, z: south - 20, side: 'south', width: 26, depth: 18 },
        ];

        for (const lot of lots) {
          const kind = buildingIndex % 9 === 0
            ? 'house'
            : buildingIndex % 4 === 0
              ? 'shop'
              : 'tower';
          const height = kind === 'house'
            ? 7 + (buildingIndex % 3) * 0.6
            : kind === 'shop'
              ? 9 + (buildingIndex % 4) * 1.4
              : 18 + (buildingIndex % 8) * 4.5;
          const roofHeight = kind === 'house' ? 3.2 : 0.55;
          const width = lot.width + (buildingIndex % 3) * 1.3;
          const depth = lot.depth + (buildingIndex % 2) * 1.6;
          const name = this.buildingNames[buildingIndex % this.buildingNames.length];
          const geometry = new THREE.BoxGeometry(width, height, depth);
          this.tileBoxUv(geometry, 4.2);
          geometry.translate(lot.x, height / 2, lot.z);
          (buildingIndex % 3 === 0 ? brickGeometries : plasterGeometries).push(geometry);

          if (kind === 'house') {
            houseRoofTransforms.push(
              new THREE.Matrix4().compose(
                new THREE.Vector3(lot.x, height + roofHeight / 2, lot.z),
                new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 4),
                new THREE.Vector3(width / Math.SQRT2, roofHeight, depth / Math.SQRT2),
              ),
            );
          } else {
            flatRoofTransforms.push(
              new THREE.Matrix4().compose(
                new THREE.Vector3(lot.x, height + 0.2, lot.z),
                new THREE.Quaternion(),
                new THREE.Vector3(width + 0.75, 0.4, depth + 0.75),
              ),
            );
          }
          if (kind === 'tower') {
            roofTankTransforms.push(
              new THREE.Matrix4().compose(
                new THREE.Vector3(lot.x + width * 0.24, height + 1.7, lot.z - depth * 0.18),
                new THREE.Quaternion(),
                new THREE.Vector3(1, 3.2, 1),
              ),
            );
          }

          const sideSigns = {
            west: { x: -1, z: 0, yaw: -Math.PI / 2 },
            east: { x: 1, z: 0, yaw: Math.PI / 2 },
            north: { x: 0, z: -1, yaw: Math.PI },
            south: { x: 0, z: 1, yaw: 0 },
          }[lot.side];
          const halfSide = lot.side === 'west' || lot.side === 'east' ? width / 2 : depth / 2;
          const doorPosition = new THREE.Vector3(
            lot.x + sideSigns.x * (halfSide + 1.45),
            1.08,
            lot.z + sideSigns.z * (halfSide + 1.45),
          );
          doorTransforms.push(
            new THREE.Matrix4().compose(
              doorPosition,
              new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), sideSigns.yaw),
              new THREE.Vector3(1.05, 2.16, 1),
            ),
          );
          this.colliders.push(new THREE.Box3(
            new THREE.Vector3(lot.x - width / 2 - 0.45, 0, lot.z - depth / 2 - 0.45),
            new THREE.Vector3(lot.x + width / 2 + 0.45, height + roofHeight, lot.z + depth / 2 + 0.45),
          ));
          this.doors.push({
            name,
            position: new THREE.Vector3(
              lot.x + sideSigns.x * (halfSide + 1.7),
              0,
              lot.z + sideSigns.z * (halfSide + 1.7),
            ),
          });

          const floorHeight = 3.1;
          for (let windowY = 2.25; windowY < height - 1.25; windowY += floorHeight) {
            this.addFacadeWindows(
              lot.x,
              lot.z,
              width,
              depth,
              windowY,
              windowFrameTransforms,
              windowGlassTransforms,
            );
          }
          if (kind === 'shop') {
            const awningPosition = doorPosition.clone();
            awningPosition.y = 2.7;
            awningPosition.add(new THREE.Vector3(sideSigns.x * 0.48, 0, sideSigns.z * 0.48));
            awningTransforms.push(
              new THREE.Matrix4().compose(
                awningPosition,
                new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), sideSigns.yaw),
                new THREE.Vector3(4.2, 0.42, 0.95),
              ),
            );
          }
          buildingIndex += 1;
        }
      }
    }
    this.pedestrianRoutes.sort((first, second) => {
      const firstX = (first[0].x + first[2].x) / 2;
      const firstZ = (first[0].z + first[2].z) / 2;
      const secondX = (second[0].x + second[2].x) / 2;
      const secondZ = (second[0].z + second[2].z) / 2;
      return Math.hypot(firstX, firstZ) - Math.hypot(secondX, secondZ);
    });

    this.addMergedBuildings(plasterGeometries, this.createPbrMaterial(this.assets.plaster, 0.38));
    this.addMergedBuildings(brickGeometries, this.createPbrMaterial(this.assets.brick, 0.42));

    const roofMaterial = new THREE.MeshStandardMaterial({
      color: '#9a6249',
      roughness: 0.82,
    });
    const flatRoofs = this.addInstanced(this.root, new THREE.BoxGeometry(1, 1, 1), roofMaterial, flatRoofTransforms);
    if (flatRoofs) flatRoofs.name = 'procedural-roof-layer';
    const houseRoofs = this.addInstanced(
      this.root,
      new THREE.ConeGeometry(1, 1, 4),
      roofMaterial,
      houseRoofTransforms,
    );
    if (houseRoofs) houseRoofs.name = 'procedural-roof-layer';
    const tanks = this.addInstanced(
      this.root,
      new THREE.CylinderGeometry(0.62, 0.72, 1, 10),
      new THREE.MeshStandardMaterial({ color: '#aeb8b3', roughness: 0.7, metalness: 0.16 }),
      roofTankTransforms,
    );
    if (tanks) tanks.name = 'procedural-roof-layer';
    const doors = this.addInstanced(
      this.root,
      new THREE.BoxGeometry(1, 1, 0.12),
      new THREE.MeshStandardMaterial({ color: '#50372c', roughness: 0.74 }),
      doorTransforms,
    );
    if (doors) doors.name = 'procedural-door-layer';
    this.addWindowInstances(windowFrameTransforms, windowGlassTransforms);
    const awningMaterial = new THREE.MeshStandardMaterial({ color: '#c98255', roughness: 0.76 });
    const awnings = this.addInstanced(this.root, new THREE.BoxGeometry(1, 1, 1), awningMaterial, awningTransforms);
    if (awnings) awnings.name = 'procedural-awning-layer';
  }

  private addFacadeWindows(
    x: number,
    z: number,
    width: number,
    depth: number,
    y: number,
    frames: THREE.Matrix4[],
    glass: THREE.Matrix4[],
  ): void {
    const facade = (center: THREE.Vector3, columns: number, yaw: number): void => {
      const count = Math.max(1, Math.floor(columns));
      for (let index = 0; index < count; index += 1) {
        const offset = (index - (count - 1) / 2) * 3.2;
        const rotation = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
        const position = center.clone();
        if (Math.abs(yaw) === 0 || Math.abs(yaw) === Math.PI) position.x += offset;
        else position.z += offset;
        position.y = y;
        frames.push(
          new THREE.Matrix4().compose(
            position,
            rotation,
            new THREE.Vector3(1.42, 1.48, 1),
          ),
        );
        const panePosition = position.clone();
        panePosition.z += yaw === 0 ? 0.085 : yaw === Math.PI ? -0.085 : 0;
        panePosition.x += yaw === Math.PI / 2 ? 0.085 : yaw === -Math.PI / 2 ? -0.085 : 0;
        glass.push(
          new THREE.Matrix4().compose(
            panePosition,
            rotation,
            new THREE.Vector3(1.18, 1.22, 1),
          ),
        );
      }
    };

    facade(new THREE.Vector3(x, y, z + depth / 2 + 0.06), Math.floor(width / 3.2), 0);
    facade(new THREE.Vector3(x, y, z - depth / 2 - 0.06), Math.floor(width / 3.2), Math.PI);
    facade(new THREE.Vector3(x + width / 2 + 0.06, y, z), Math.floor(depth / 3.2), Math.PI / 2);
    facade(new THREE.Vector3(x - width / 2 - 0.06, y, z), Math.floor(depth / 3.2), -Math.PI / 2);
  }

  private addWindowInstances(frames: THREE.Matrix4[], glass: THREE.Matrix4[]): void {
    const windowFrames = this.addInstanced(
      this.root,
      new THREE.BoxGeometry(1, 1, 0.12),
      new THREE.MeshStandardMaterial({ color: '#8b9694', roughness: 0.48, metalness: 0.38 }),
      frames,
    );
    if (windowFrames) windowFrames.name = 'procedural-window-layer';
    const glassMesh = this.addInstanced(
      this.root,
      new THREE.BoxGeometry(1, 1, 0.08),
      new THREE.MeshPhysicalMaterial({
        color: '#91b0b8',
        roughness: 0.16,
        metalness: 0.25,
        clearcoat: 0.92,
      }),
      glass,
    );
    if (glassMesh) glassMesh.name = 'procedural-window-layer';
    if (glassMesh) {
      for (let index = 0; index < glassMesh.count; index += 1) {
        glassMesh.setColorAt(index, new THREE.Color(index % 5 === 0 ? '#a9bec0' : '#829da5'));
      }
      if (glassMesh.instanceColor) glassMesh.instanceColor.needsUpdate = true;
    }
  }

  private addMergedBuildings(geometries: THREE.BufferGeometry[], material: THREE.Material): void {
    if (geometries.length === 0) return;
    const merged = mergeGeometries(geometries, false);
    geometries.forEach((geometry) => geometry.dispose());
    if (!merged) throw new Error('Failed to combine city building geometry.');
    const buildings = new THREE.Mesh(merged, material);
    buildings.name = 'procedural-building-layer';
    buildings.castShadow = true;
    buildings.receiveShadow = true;
    this.root.add(buildings);
  }

  private buildTrees(): void {
    const treePositions: Array<{ x: number; z: number; height: number; tint: THREE.Color }> = [];
    for (let blockX = 0; blockX < BLOCK_COUNT; blockX += 1) {
      for (let blockZ = 0; blockZ < BLOCK_COUNT; blockZ += 1) {
        if ((blockX + blockZ) % 2 !== 0) continue;
        const west = ROAD_LINES[blockX];
        const east = ROAD_LINES[blockX + 1];
        const north = ROAD_LINES[blockZ];
        const south = ROAD_LINES[blockZ + 1];
        const corners = [
          [west + 28, north + 28],
          [east - 28, south - 28],
        ];
        for (const [x, z] of corners) {
          treePositions.push({
            x,
            z,
            height: 6.8 + ((blockX * 3 + blockZ * 5) % 4) * 0.5,
            tint: new THREE.Color(['#668653', '#78915c', '#7d8f56', '#587b58'][(blockX + blockZ) % 4]),
          });
        }
      }
    }

    const trunkGeometry = new THREE.CylinderGeometry(0.27, 0.48, 1, 7);
    const branchGeometry = new THREE.CylinderGeometry(0.12, 0.24, 1, 6);
    const canopyGeometry = new THREE.IcosahedronGeometry(1, 2);
    const trunkMaterial = new THREE.MeshStandardMaterial({ color: '#594635', roughness: 0.95 });
    const branchMaterial = new THREE.MeshStandardMaterial({ color: '#61503a', roughness: 0.92 });
    const canopyMaterial = new THREE.MeshStandardMaterial({ color: '#78905e', roughness: 0.91 });
    const trunks = new THREE.InstancedMesh(trunkGeometry, trunkMaterial, treePositions.length);
    const branches = new THREE.InstancedMesh(branchGeometry, branchMaterial, treePositions.length * 6);
    const foliage = new THREE.InstancedMesh(canopyGeometry, canopyMaterial, treePositions.length * 7);
    const up = new THREE.Vector3(0, 1, 0);
    let branchIndex = 0;
    let leafIndex = 0;

    treePositions.forEach((tree, treeIndex) => {
      const trunkMatrix = new THREE.Matrix4().compose(
        new THREE.Vector3(tree.x, tree.height / 2, tree.z),
        new THREE.Quaternion(),
        new THREE.Vector3(1, tree.height, 1),
      );
      trunks.setMatrixAt(treeIndex, trunkMatrix);
      trunks.setColorAt(treeIndex, new THREE.Color('#68523b'));
      for (let index = 0; index < 6; index += 1) {
        const angle = (index / 6) * Math.PI * 2 + treeIndex * 0.37;
        const direction = new THREE.Vector3(Math.cos(angle), 0.42 + (index % 2) * 0.12, Math.sin(angle));
        const length = 2.1 + (index % 3) * 0.22;
        const branchPosition = new THREE.Vector3(
          tree.x + direction.x * 0.85,
          tree.height * 0.68,
          tree.z + direction.z * 0.85,
        );
        const branchMatrix = new THREE.Matrix4().compose(
          branchPosition,
          new THREE.Quaternion().setFromUnitVectors(up, direction.clone().normalize()),
          new THREE.Vector3(1, length, 1),
        );
        branches.setMatrixAt(branchIndex, branchMatrix);
        branches.setColorAt(branchIndex, new THREE.Color('#67543a'));
        branchIndex += 1;

        const leafScale = 1.45 + (index % 3) * 0.22;
        const leafPosition = new THREE.Vector3(
          tree.x + direction.x * 1.55,
          tree.height * 0.74 + (index % 2) * 0.45,
          tree.z + direction.z * 1.55,
        );
        foliage.setMatrixAt(
          leafIndex,
          new THREE.Matrix4().compose(
            leafPosition,
            new THREE.Quaternion().setFromEuler(new THREE.Euler(
              (index % 3) * 0.14,
              angle,
              (index % 2) * 0.16,
            )),
            new THREE.Vector3(leafScale, leafScale * 0.82, leafScale),
          ),
        );
        foliage.setColorAt(leafIndex, tree.tint);
        leafIndex += 1;
      }
      foliage.setMatrixAt(
        leafIndex,
        new THREE.Matrix4().compose(
          new THREE.Vector3(tree.x, tree.height * 0.87, tree.z),
          new THREE.Quaternion(),
          new THREE.Vector3(1.75, 1.55, 1.75),
        ),
      );
      foliage.setColorAt(leafIndex, tree.tint.clone().multiplyScalar(1.08));
      leafIndex += 1;
    });

    for (const instances of [trunks, branches, foliage]) {
      instances.instanceMatrix.needsUpdate = true;
      if (instances.instanceColor) instances.instanceColor.needsUpdate = true;
      instances.castShadow = true;
      instances.receiveShadow = true;
      this.root.add(instances);
    }
  }

  private buildStreetProps(): void {
    const poleTransforms: THREE.Matrix4[] = [];
    const lampTransforms: THREE.Matrix4[] = [];
    for (const line of ROAD_LINES) {
      for (let distance = -450; distance <= 450; distance += 90) {
        for (const side of [-1, 1]) {
          const x = line + side * SIDEWALK_OFFSET;
          poleTransforms.push(
            new THREE.Matrix4().compose(
              new THREE.Vector3(x, 2.6, distance),
              new THREE.Quaternion(),
              new THREE.Vector3(0.16, 5.2, 0.16),
            ),
          );
          lampTransforms.push(
            new THREE.Matrix4().compose(
              new THREE.Vector3(x + side * 0.75, 5.08, distance),
              new THREE.Quaternion(),
              new THREE.Vector3(0.8, 0.13, 0.34),
            ),
          );
          const z = line + side * SIDEWALK_OFFSET;
          poleTransforms.push(
            new THREE.Matrix4().compose(
              new THREE.Vector3(distance, 2.6, z),
              new THREE.Quaternion(),
              new THREE.Vector3(0.16, 5.2, 0.16),
            ),
          );
          lampTransforms.push(
            new THREE.Matrix4().compose(
              new THREE.Vector3(distance, 5.08, z + side * 0.75),
              new THREE.Quaternion(),
              new THREE.Vector3(0.34, 0.13, 0.8),
            ),
          );
        }
      }
    }
    const proceduralPoles = this.addInstanced(
      this.root,
      new THREE.CylinderGeometry(0.12, 0.16, 1, 8),
      new THREE.MeshStandardMaterial({ color: '#4c5550', roughness: 0.82, metalness: 0.34 }),
      poleTransforms,
    );
    if (proceduralPoles) proceduralPoles.name = 'procedural-street-pole-layer';
    const proceduralLamps = this.addInstanced(
      this.root,
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshStandardMaterial({
        color: '#fff0bd',
        emissive: '#ffcb68',
        emissiveIntensity: 0.22,
        roughness: 0.38,
      }),
      lampTransforms,
    );
    if (proceduralLamps) proceduralLamps.name = 'procedural-street-lamp-layer';
    this.addTrafficLight();
  }

  private addTrafficLight(): void {
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.1, 0.12, 4.5, 8),
      new THREE.MeshStandardMaterial({ color: '#505652', roughness: 0.9 }),
    );
    pole.position.set(8.5, 2.25, 8.5);
    this.root.add(pole);
    const housing = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 1.2, 0.38),
      new THREE.MeshStandardMaterial({ color: '#293130', roughness: 0.85 }),
    );
    housing.position.set(8.5, 4.2, 8.5);
    this.root.add(housing);
    for (let index = 0; index < 3; index += 1) {
      const colors = ['#db574c', '#d2ab56', '#71b987'];
      const signal = new THREE.Mesh(
        new THREE.SphereGeometry(0.12, 10, 8),
        new THREE.MeshStandardMaterial({
          color: colors[index],
          emissive: colors[index],
          emissiveIntensity: 0.2,
        }),
      );
      signal.name = `traffic-signal-${['red', 'amber', 'green'][index]}`;
      signal.position.set(8.5, 4.57 - index * 0.37, 8.28);
      this.root.add(signal);
    }
  }

  private buildInterior(): void {
    const floor = new THREE.Mesh(
      this.createTiledPlane(15, 15, 3.2),
      this.createPbrMaterial(this.assets.pavement, 0.24),
    );
    floor.position.y = -0.14;
    floor.receiveShadow = true;
    this.interior.add(floor);
    const wallMaterial = new THREE.MeshStandardMaterial({ color: '#d8ccb4', roughness: 0.92 });
    for (const [x, z, width, depth] of [
      [0, -7.5, 15, 0.25], [-7.5, 0, 0.25, 15], [7.5, 0, 0.25, 15], [0, 7.5, 15, 0.25],
    ]) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(width, 5, depth), wallMaterial);
      wall.position.set(x, 2.5, z);
      wall.receiveShadow = true;
      this.interior.add(wall);
    }
    const backWall = new THREE.Mesh(
      new THREE.BoxGeometry(5.5, 2.7, 0.28),
      new THREE.MeshStandardMaterial({ color: '#ad6548', roughness: 0.88 }),
    );
    backWall.position.set(0, 1.65, -7.32);
    this.interior.add(backWall);
    this.placeFurniture(this.assets.sofa, -2.1, -3.1, 1.05, 0);
    this.placeFurniture(this.assets.chair, 2.1, -2.7, 1.15, Math.PI);
    this.placeFurniture(this.assets.chair, 2.1, 0.1, 1.15, Math.PI);
  }

  private createPbrMaterial(textures: PbrTextureSet, normalStrength: number): THREE.MeshStandardMaterial {
    const clone = (texture: THREE.Texture): THREE.Texture => {
      const copy = texture.clone();
      copy.wrapS = THREE.RepeatWrapping;
      copy.wrapT = THREE.RepeatWrapping;
      copy.needsUpdate = true;
      this.ownedTextures.add(copy);
      return copy;
    };
    const material = new THREE.MeshStandardMaterial({
      map: clone(textures.color),
      normalMap: clone(textures.normal),
      roughnessMap: clone(textures.roughness),
      roughness: 1,
      metalness: 0,
    });
    material.normalScale.set(normalStrength, normalStrength);
    return material;
  }

  private createTiledPlane(width: number, depth: number, tileSize: number): THREE.PlaneGeometry {
    const geometry = new THREE.PlaneGeometry(width, depth);
    const position = geometry.getAttribute('position');
    const uv = geometry.getAttribute('uv');
    for (let index = 0; index < position.count; index += 1) {
      uv.setXY(index, position.getX(index) / tileSize, position.getY(index) / tileSize);
    }
    uv.needsUpdate = true;
    geometry.rotateX(-Math.PI / 2);
    return geometry;
  }

  private tileBoxUv(geometry: THREE.BoxGeometry, tileSize: number): void {
    const position = geometry.getAttribute('position');
    const normal = geometry.getAttribute('normal');
    const uv = geometry.getAttribute('uv');
    for (let index = 0; index < position.count; index += 1) {
      const nx = Math.abs(normal.getX(index));
      const ny = Math.abs(normal.getY(index));
      const x = position.getX(index);
      const y = position.getY(index);
      const z = position.getZ(index);
      if (ny > 0.5) uv.setXY(index, x / tileSize, z / tileSize);
      else if (nx > 0.5) uv.setXY(index, z / tileSize, y / tileSize);
      else uv.setXY(index, x / tileSize, y / tileSize);
    }
    uv.needsUpdate = true;
  }

  private addInstanced(
    target: THREE.Group,
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    transforms: THREE.Matrix4[],
  ): THREE.InstancedMesh | null {
    if (transforms.length === 0) {
      geometry.dispose();
      material.dispose();
      return null;
    }
    const instances = new THREE.InstancedMesh(geometry, material, transforms.length);
    transforms.forEach((matrix, index) => instances.setMatrixAt(index, matrix));
    instances.instanceMatrix.needsUpdate = true;
    target.add(instances);
    return instances;
  }

  private placeFurniture(template: THREE.Object3D, x: number, z: number, height: number, yaw: number): void {
    const furniture = this.fitModel(template, height, x, z, yaw);
    this.interior.add(furniture);
  }

  private fitModel(template: THREE.Object3D, targetHeight: number, x: number, z: number, yaw: number): THREE.Object3D {
    const object = template.clone(true);
    object.updateMatrixWorld(true);
    const sourceBounds = new THREE.Box3().setFromObject(object);
    const sourceHeight = Math.max(sourceBounds.getSize(new THREE.Vector3()).y, 0.01);
    object.scale.multiplyScalar(targetHeight / sourceHeight);
    object.rotation.y = yaw;
    object.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(object);
    object.position.set(x, -bounds.min.y, z);
    object.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });
    return object;
  }
}
