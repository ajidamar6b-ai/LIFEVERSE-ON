import * as THREE from 'three';
import { SimplifyModifier } from 'three/addons/modifiers/SimplifyModifier.js';
import type {
  BuildingDoor,
  CityMapPoint,
  CityMapRoad,
  CityMapWalkway,
  GameAssets,
  PbrTextureSet,
} from './gameTypes';

export const CITY_LIMIT = 540;
const CITY_SIZE = CITY_LIMIT * 2;
const BUILDING_CHUNK_SIZE = 80;
const BUILDING_STREAM_RADIUS = 270;
const SIDEWALK_WIDTH = 2.4;
const CURB_WIDTH = 0.22;
const CURB_HEIGHT = 0.2;
const BRIDGE_HEIGHT = 5.2;
const SURFACE_CELL_SIZE = 32;
const FACADE_MAX_SOURCE_VERTICES = 4000;
const FACADE_HIGH_DETAIL_VERTEX_TARGET = 3000;
const FACADE_LOW_DETAIL_VERTEX_TARGET = 1200;
const WALKABLE_ROADS = new Set([
  'motorway', 'motorway_link', 'trunk', 'trunk_link', 'primary', 'primary_link',
  'secondary', 'secondary_link', 'tertiary', 'tertiary_link', 'residential',
  'unclassified', 'living_street', 'service',
]);
const TRAFFIC_ROADS = new Set([
  'motorway', 'motorway_link', 'trunk', 'trunk_link', 'primary', 'primary_link',
  'secondary', 'secondary_link', 'tertiary', 'tertiary_link', 'residential',
]);

interface SurfaceSegment {
  start: THREE.Vector3;
  end: THREE.Vector3;
  width: number;
  radius: number;
  kind: 'road' | 'walkway';
}

export class CityEnvironment {
  readonly root = new THREE.Group();
  readonly interior = new THREE.Group();
  readonly colliders: THREE.Box3[] = [];
  readonly doors: BuildingDoor[] = [];
  readonly pedestrianRoutes: THREE.Vector3[][] = [];
  readonly trafficRoutes: THREE.Vector3[][] = [];
  readonly spawn: THREE.Vector3;
  private readonly scene: THREE.Scene;
  private readonly assets: GameAssets;
  private readonly roads: CityMapRoad[];
  private readonly walkways: CityMapWalkway[];
  private readonly roadPaths = new Map<string, THREE.Vector3[]>();
  private readonly walkwayPaths = new Map<string, THREE.Vector3[]>();
  private readonly surfaceGrid = new Map<string, SurfaceSegment[]>();
  private readonly colliderGrid = new Map<string, THREE.Box3[]>();
  private readonly buildingChunks = new Map<string, { group: THREE.Group; center: THREE.Vector3 }>();
  private readonly modelBounds = new WeakMap<THREE.Object3D, { center: THREE.Vector3; minY: number }>();
  private lastBuildingChunk = '';
  private readonly ownedTextures = new Set<THREE.Texture>();
  private trafficLightPosition = new THREE.Vector3();
  private readonly buildingNames = [
    'Warung Senja', 'Kedai Rasa', 'Toko Makmur', 'Kopi Pagi',
    'Bengkel Jaya', 'Minimarket Pelangi', 'Apotek Sehat', 'Rumah Baca',
    'Klinik Harmoni', 'Laundry Bersih', 'Kantor Pos', 'Toko Buah',
    'Roti Pagi', 'Pasar Kecil', 'Studio Karya', 'Koperasi Warga',
  ];

  constructor(scene: THREE.Scene, assets: GameAssets) {
    this.scene = scene;
    this.assets = assets;
    this.roads = assets.cityMap.roads;
    this.walkways = assets.cityMap.walkways;
    this.roads.forEach((road) => this.roadPaths.set(road.id, this.createRoadPath(road)));
    this.walkways.forEach((walkway) => this.walkwayPaths.set(walkway.id, this.createWalkwayPath(walkway)));
    this.buildSurfaceGrid();
    this.spawn = new THREE.Vector3(assets.cityMap.spawn[0], 0, assets.cityMap.spawn[1]);
    this.roads
      .filter((road) => TRAFFIC_ROADS.has(road.kind) && this.pathLength(road.points) >= 55)
      .forEach((road) => this.trafficRoutes.push(this.getRoadPath(road)));
    this.walkways
      .filter((walkway) => this.pathLength(walkway.points) >= 24)
      .forEach((walkway) => this.pedestrianRoutes.push(
        this.getWalkwayPath(walkway).map((point) => point.clone().add(new THREE.Vector3(0, 0.21, 0))),
      ));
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

  updateBuildingStreaming(position: THREE.Vector3): void {
    const chunk = `${Math.floor(position.x / BUILDING_CHUNK_SIZE)},${Math.floor(position.z / BUILDING_CHUNK_SIZE)}`;
    if (chunk === this.lastBuildingChunk) return;
    this.lastBuildingChunk = chunk;
    for (const { group, center } of this.buildingChunks.values()) {
      group.visible = Math.hypot(center.x - position.x, center.z - position.z) <= BUILDING_STREAM_RADIUS;
    }
  }

  addGlbLandmarks(): void {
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

  }

  addRealisticAssets(assets: {
    tree?: THREE.Object3D;
    streetLamp?: THREE.Object3D;
    powerPoles?: THREE.Object3D;
  }): void {
    if (assets.tree) {
      this.removeNamedLayers(['procedural-tree-layer']);
      const bounds = new THREE.Box3().setFromObject(assets.tree);
      const scale = 10 / Math.max(bounds.getSize(new THREE.Vector3()).y, 0.01);
      const transforms = this.getTreePlacements().map((tree, index) =>
        this.modelPlacement(
          assets.tree!,
          tree.x,
          0,
          tree.z,
          (index % 4) * Math.PI / 2,
          [scale, scale, scale],
        ),
      );
      this.addModelInstances(assets.tree, transforms, 'cc0-jacaranda-instance');
    }

    if (assets.streetLamp) {
      this.removeNamedLayers(['procedural-street-lamp-layer']);
      const bounds = new THREE.Box3().setFromObject(assets.streetLamp);
      const scale = 5.2 / Math.max(bounds.getSize(new THREE.Vector3()).y, 0.01);
      const transforms: THREE.Matrix4[] = [];
      this.getRoadsidePlacements(100).forEach(({ position, yaw }) => {
        transforms.push(this.modelPlacement(
          assets.streetLamp!,
          position.x,
          position.y,
          position.z,
          yaw,
          [scale, scale, scale],
        ));
      });
      this.addModelInstances(assets.streetLamp, transforms, 'cc0-street-lamp-instance');
    }

    if (assets.powerPoles) {
      this.removeNamedLayers(['procedural-street-pole-layer']);
      const scale: [number, number, number] = [0.24, 0.85, 0.75];
      const transforms: THREE.Matrix4[] = [];
      this.getRoadsidePlacements(160).forEach(({ position, yaw }, index) => {
        if (index % 2 !== 0) return;
        transforms.push(this.modelPlacement(
          assets.powerPoles!,
          position.x,
          position.y,
          position.z,
          yaw,
          scale,
        ));
      });
      this.addModelInstances(assets.powerPoles, transforms, 'cc0-power-pole-instance');
    }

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

  get trafficSignal(): THREE.Vector3 {
    return this.trafficLightPosition;
  }

  isBuildingCollision(x: number, y: number, z: number): boolean {
    const candidates = this.colliderGrid.get(this.surfaceCellKey(x, z)) ?? [];
    return candidates.some((box) =>
      x >= box.min.x && x <= box.max.x &&
      y >= box.min.y && y <= box.max.y &&
      z >= box.min.z && z <= box.max.z,
    );
  }

  surfaceHeightAt(x: number, z: number, preferredHeight = 0): number {
    let height = 0;
    let bestScore = Number.POSITIVE_INFINITY;
    const candidates = this.surfaceGrid.get(this.surfaceCellKey(x, z)) ?? [];
    for (const segment of candidates) {
      const { start, end } = segment;
      const dx = end.x - start.x;
      const dz = end.z - start.z;
      const lengthSquared = dx * dx + dz * dz;
      const progress = lengthSquared === 0
        ? 0
        : THREE.MathUtils.clamp(((x - start.x) * dx + (z - start.z) * dz) / lengthSquared, 0, 1);
      const distance = Math.hypot(x - start.x - dx * progress, z - start.z - dz * progress);
      const candidateHeight = THREE.MathUtils.lerp(start.y, end.y, progress) +
        (segment.kind === 'walkway' ? 0.21 : distance <= segment.width / 2 ? 0.045 : 0.2);
      if (distance > segment.radius || candidateHeight < 0) continue;
      const score = distance + Math.abs(candidateHeight - preferredHeight) * 4;
      if (score >= bestScore) continue;
      height = candidateHeight;
      bestScore = score;
    }
    return height;
  }

  private buildSurfaceGrid(): void {
    for (const road of this.roads) {
      this.indexSurfacePath(
        this.getRoadPath(road),
        road.width / 2 + SIDEWALK_WIDTH + CURB_WIDTH + 1,
        road.width,
        'road',
      );
    }
    for (const walkway of this.walkways) {
      if (!walkway.bridge && walkway.layer === 0) continue;
      this.indexSurfacePath(this.getWalkwayPath(walkway), 2.2, 4.4, 'walkway');
    }
  }

  private indexSurfacePath(
    path: THREE.Vector3[],
    searchRadius: number,
    width: number,
    kind: SurfaceSegment['kind'],
  ): void {
    for (let index = 0; index < path.length - 1; index += 1) {
      const start = path[index];
      const end = path[index + 1];
      const segment = { start, end, width, radius: searchRadius, kind };
      const minCellX = Math.floor((Math.min(start.x, end.x) - searchRadius) / SURFACE_CELL_SIZE);
      const maxCellX = Math.floor((Math.max(start.x, end.x) + searchRadius) / SURFACE_CELL_SIZE);
      const minCellZ = Math.floor((Math.min(start.z, end.z) - searchRadius) / SURFACE_CELL_SIZE);
      const maxCellZ = Math.floor((Math.max(start.z, end.z) + searchRadius) / SURFACE_CELL_SIZE);
      for (let cellX = minCellX; cellX <= maxCellX; cellX += 1) {
        for (let cellZ = minCellZ; cellZ <= maxCellZ; cellZ += 1) {
          const key = `${cellX},${cellZ}`;
          const cell = this.surfaceGrid.get(key);
          if (cell) cell.push(segment);
          else this.surfaceGrid.set(key, [segment]);
        }
      }
    }
  }

  private surfaceCellKey(x: number, z: number): string {
    return `${Math.floor(x / SURFACE_CELL_SIZE)},${Math.floor(z / SURFACE_CELL_SIZE)}`;
  }

  private indexBuildingCollider(collider: THREE.Box3): void {
    const minCellX = Math.floor(collider.min.x / SURFACE_CELL_SIZE);
    const maxCellX = Math.floor(collider.max.x / SURFACE_CELL_SIZE);
    const minCellZ = Math.floor(collider.min.z / SURFACE_CELL_SIZE);
    const maxCellZ = Math.floor(collider.max.z / SURFACE_CELL_SIZE);
    for (let cellX = minCellX; cellX <= maxCellX; cellX += 1) {
      for (let cellZ = minCellZ; cellZ <= maxCellZ; cellZ += 1) {
        const key = `${cellX},${cellZ}`;
        const cell = this.colliderGrid.get(key);
        if (cell) cell.push(collider);
        else this.colliderGrid.set(key, [collider]);
      }
    }
  }

  private buildGroundAndRoads(): void {
    const groundMaterial = this.createPbrMaterial(this.assets.grass, 0.2);
    const ground = new THREE.Mesh(this.createTiledPlane(CITY_SIZE + 160, CITY_SIZE + 160, 9), groundMaterial);
    ground.position.y = -0.13;
    ground.receiveShadow = true;
    this.root.add(ground);

    const roadMaterial = this.createPbrMaterial(this.assets.asphalt, 0.34);
    const sidewalkMaterial = this.createPbrMaterial(this.assets.pavement, 0.22);
    const curbMaterial = new THREE.MeshStandardMaterial({ color: '#b8b5a8', roughness: 0.86 });
    const roadGeometries: THREE.BufferGeometry[] = [];
    const sidewalkGeometries: THREE.BufferGeometry[] = [];
    const curbGeometries: THREE.BufferGeometry[] = [];
    const walkwayGeometries: THREE.BufferGeometry[] = [];
    for (const road of this.roads) {
      const path = this.getRoadPath(road);
      roadGeometries.push(this.createRibbon(path, Math.max(road.width, 3.5), 0, 0.045));
      if (!WALKABLE_ROADS.has(road.kind)) continue;
      sidewalkGeometries.push(
        this.createRibbon(path, SIDEWALK_WIDTH, -(road.width / 2 + SIDEWALK_WIDTH / 2 + CURB_WIDTH), 0.2),
        this.createRibbon(path, SIDEWALK_WIDTH, road.width / 2 + SIDEWALK_WIDTH / 2 + CURB_WIDTH, 0.2),
      );
      curbGeometries.push(
        this.createCurb(path, road.width, -1),
        this.createCurb(path, road.width, 1),
      );
    }
    for (const walkway of this.assets.cityMap.walkways) {
      walkwayGeometries.push(this.createRibbon(this.getWalkwayPath(walkway), 1.8, 0, 0.21));
    }
    this.addMergedGeometry(roadGeometries, roadMaterial, 'openstreetmap-road-surfaces');
    this.addMergedGeometry(sidewalkGeometries, sidewalkMaterial, 'raised-pbr-sidewalks');
    this.addMergedGeometry(curbGeometries, curbMaterial, 'raised-sidewalk-curbs');
    this.addMergedGeometry(
      walkwayGeometries,
      this.createPbrMaterial(this.assets.pavement, 0.22),
      'openstreetmap-footways',
    );
    this.buildRoadMarkings();
  }

  private buildRoadMarkings(): void {
    const dashes: THREE.BufferGeometry[] = [];
    const markingMaterial = new THREE.MeshStandardMaterial({ color: '#e4d7ac', roughness: 0.84 });
    for (const road of this.roads) {
      if (road.width < 8 || !WALKABLE_ROADS.has(road.kind)) continue;
      const path = this.getRoadPath(road);
      for (let index = 0; index < path.length - 1; index += 1) {
        const start = path[index];
        const end = path[index + 1];
        const segmentLength = start.distanceTo(end);
        if (segmentLength < 2) continue;
        const direction = end.clone().sub(start).normalize();
        for (let distance = 4; distance < segmentLength; distance += 13) {
          const dashStart = start.clone().addScaledVector(direction, distance);
          const dashEnd = start.clone().addScaledVector(direction, Math.min(distance + 4, segmentLength));
          dashes.push(this.createRibbon([dashStart, dashEnd], 0.14, 0, 0.08));
        }
      }
    }
    this.addMergedGeometry(dashes, markingMaterial, 'road-lane-markings');
  }

  private buildBuildings(): void {
    const apartmentKit = this.assets.glbModels.apartmentFacade;
    if (!apartmentKit) {
      throw new Error('The bundled CC0 modular apartment model is required to build the city.');
    }

    const facadeNames = ['wall_door_centered_large_01', 'door_window_small_09'];
    const simplifier = new SimplifyModifier();
    const facades = facadeNames.map((name) => {
      const model = apartmentKit.getObjectByName(name);
      if (!model) throw new Error(`Missing CC0 city facade module: ${name}.`);
      model.updateWorldMatrix(true, false);
      const renderModel = model.clone(true);
      renderModel.matrix.copy(model.matrixWorld);
      renderModel.matrixAutoUpdate = false;
      renderModel.traverse((object) => {
        if (!(object instanceof THREE.Mesh)) return;
        const sourceVertexCount = object.geometry.getAttribute('position')?.count ?? 0;
        const targetVertexCount = sourceVertexCount > FACADE_MAX_SOURCE_VERTICES
          ? FACADE_HIGH_DETAIL_VERTEX_TARGET
          : FACADE_LOW_DETAIL_VERTEX_TARGET;
        if (sourceVertexCount <= targetVertexCount) return;
        const sourceGeometry = object.geometry.clone();
        for (const [attributeName, attribute] of Object.entries(sourceGeometry.attributes)) {
          if (!(attribute instanceof THREE.InterleavedBufferAttribute)) continue;
          const deinterleaved = new THREE.Float32BufferAttribute(
            new Float32Array(attribute.count * attribute.itemSize),
            attribute.itemSize,
          );
          for (let vertex = 0; vertex < attribute.count; vertex += 1) {
            for (let component = 0; component < attribute.itemSize; component += 1) {
              deinterleaved.setComponent(vertex, component, attribute.getComponent(vertex, component));
            }
          }
          sourceGeometry.setAttribute(attributeName, deinterleaved);
        }
        const simplifiedGeometry = simplifier.modify(sourceGeometry, sourceVertexCount - targetVertexCount);
        sourceGeometry.dispose();
        if (simplifiedGeometry.getAttribute('position').count < 3 || !simplifiedGeometry.index?.count) {
          simplifiedGeometry.dispose();
          console.warn(`Keeping original geometry for city facade module ${name}; simplification produced no usable faces.`);
          return;
        }
        object.geometry = simplifiedGeometry;
      });
      renderModel.updateMatrixWorld(true);
      const size = new THREE.Box3().setFromObject(renderModel).getSize(new THREE.Vector3());
      if (size.x <= 0 || size.y <= 0 || size.z <= 0) {
        throw new Error(`Invalid dimensions for CC0 city facade module: ${name}.`);
      }
      return { model: renderModel, size };
    });
    const chunks = new Map<string, Map<THREE.Object3D, THREE.Matrix4[]>>();
    this.assets.cityMap.buildings.forEach((building, buildingIndex) => {
      const points = building.points.slice(0, -1).map(([x, z]) => new THREE.Vector3(x, 0, z));
      if (points.length < 3) return;
      const center = points.reduce(
        (sum, point) => sum.add(point),
        new THREE.Vector3(),
      ).multiplyScalar(1 / points.length);
      const chunkKey = `${Math.floor(center.x / BUILDING_CHUNK_SIZE)},${Math.floor(center.z / BUILDING_CHUNK_SIZE)}`;
      let facadeTransforms = chunks.get(chunkKey);
      if (!facadeTransforms) {
        facadeTransforms = new Map<THREE.Object3D, THREE.Matrix4[]>(
          facades.map(({ model }) => [model, []]),
        );
        chunks.set(chunkKey, facadeTransforms);
        const group = new THREE.Group();
        group.name = `building-stream-chunk-${chunkKey}`;
        this.buildingChunks.set(chunkKey, { group, center: new THREE.Vector3(
          (Math.floor(center.x / BUILDING_CHUNK_SIZE) + 0.5) * BUILDING_CHUNK_SIZE,
          0,
          (Math.floor(center.z / BUILDING_CHUNK_SIZE) + 0.5) * BUILDING_CHUNK_SIZE,
        ) });
        this.root.add(group);
      }
      const bounds = new THREE.Box3().setFromPoints(points);
      const kind = building.kind.toLowerCase();
      const defaultHeight = /house|residential/.test(kind)
        ? 7
        : /retail|commercial|office/.test(kind)
          ? 16
          : 12;
      const height = THREE.MathUtils.clamp(
        building.height > 0
          ? building.height
          : building.levels > 0
            ? building.levels * 3.2
            : defaultHeight,
        4,
        90,
      );
      const floorHeight = 3.4;
      const floors = Math.max(1, Math.ceil(height / floorHeight));
      const name = this.buildingNames[buildingIndex % this.buildingNames.length];
      const collider = new THREE.Box3(
        new THREE.Vector3(bounds.min.x - 0.45, 0, bounds.min.z - 0.45),
        new THREE.Vector3(bounds.max.x + 0.45, height, bounds.max.z + 0.45),
      );
      this.colliders.push(collider);
      this.indexBuildingCollider(collider);

      let doorEdge = 0;
      let longestEdge = -1;
      points.forEach((point, edgeIndex) => {
        const next = points[(edgeIndex + 1) % points.length];
        const length = point.distanceTo(next);
        if (length > longestEdge) {
          longestEdge = length;
          doorEdge = edgeIndex;
        }
      });
      const doorStart = points[doorEdge];
      const doorEnd = points[(doorEdge + 1) % points.length];
      const doorMidpoint = doorStart.clone().add(doorEnd).multiplyScalar(0.5);
      const doorDirection = doorEnd.clone().sub(doorStart).normalize();
      const outward = new THREE.Vector3(doorDirection.z, 0, -doorDirection.x);
      if (outward.dot(doorMidpoint.clone().sub(center)) < 0) outward.negate();
      this.doors.push({
        name,
        position: doorMidpoint.addScaledVector(outward, 1.8),
      });

      for (let floor = 0; floor < floors; floor += 1) {
        points.forEach((start, edgeIndex) => {
          const end = points[(edgeIndex + 1) % points.length];
          const edge = end.clone().sub(start);
          const length = edge.length();
          if (length < 1.5) return;
          const yaw = Math.atan2(edge.x, edge.z);
          const moduleIndex = (buildingIndex + floor + edgeIndex) % facades.length;
          const facade = facades[moduleIndex];
          const moduleScaleY = floorHeight / facade.size.y;
          const moduleWidth = Math.max(facade.size.x * moduleScaleY, 2.4);
          for (let offset = 0; offset < length; offset += moduleWidth) {
            const segmentLength = Math.min(moduleWidth, length - offset);
            const position = start.clone().addScaledVector(edge, (offset + segmentLength / 2) / length);
            const transforms = facadeTransforms.get(facade.model);
            if (!transforms) throw new Error('City facade instance list was not initialized.');
            transforms.push(this.modelPlacement(
              facade.model,
              position.x,
              floor * floorHeight,
              position.z,
              yaw,
              [segmentLength / facade.size.x, moduleScaleY, moduleScaleY],
            ));
          }
        });
      }
    });
    for (const [chunkKey, facadeTransforms] of chunks) {
      const chunk = this.buildingChunks.get(chunkKey);
      if (!chunk) throw new Error(`Missing building render chunk ${chunkKey}.`);
      for (const [template, transforms] of facadeTransforms) {
        this.addModelInstances(template, transforms, 'cc0-realistic-city-facade', chunk.group);
      }
    }
    this.updateBuildingStreaming(this.spawn);
  }

  private getTreePlacements(): Array<{ x: number; z: number; height: number; tint: THREE.Color }> {
    const treePositions: Array<{ x: number; z: number; height: number; tint: THREE.Color }> = [];
    const palette = ['#668653', '#78915c', '#7d8f56', '#587b58'];
    let treeIndex = 0;
    for (const road of this.roads) {
      if (!WALKABLE_ROADS.has(road.kind)) continue;
      const path = this.getRoadPath(road);
      let distanceToNextTree = 18;
      for (let segmentIndex = 0; segmentIndex < path.length - 1; segmentIndex += 1) {
        const start = path[segmentIndex];
        const end = path[segmentIndex + 1];
        const length = start.distanceTo(end);
        if (Math.abs(start.y - end.y) > 0.05) {
          distanceToNextTree = 18;
          continue;
        }
        const direction = end.clone().sub(start).normalize();
        const normal = new THREE.Vector3(-direction.z, 0, direction.x);
        for (; distanceToNextTree < length; distanceToNextTree += 90) {
          const point = start.clone().addScaledVector(direction, distanceToNextTree);
          for (const side of [-1, 1]) {
            const position = point.clone().addScaledVector(
              normal,
              side * (road.width / 2 + SIDEWALK_WIDTH + CURB_WIDTH + 2.6),
            );
            if (this.insideBuilding(position.x, position.z)) continue;
            treePositions.push({
              x: position.x,
              z: position.z,
              height: 6.8 + (treeIndex % 4) * 0.5,
              tint: new THREE.Color(palette[treeIndex % palette.length]),
            });
            treeIndex += 1;
          }
        }
        distanceToNextTree -= length;
      }
    }
    return treePositions;
  }

  private buildTrees(): void {
    const treePositions = this.getTreePlacements();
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
      instances.name = 'procedural-tree-layer';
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
    this.getRoadsidePlacements(64).forEach(({ position, yaw }) => {
      poleTransforms.push(
        new THREE.Matrix4().compose(
          new THREE.Vector3(position.x, position.y + 2.6, position.z),
          new THREE.Quaternion(),
          new THREE.Vector3(0.16, 5.2, 0.16),
        ),
      );
      lampTransforms.push(
        new THREE.Matrix4().compose(
          new THREE.Vector3(
            position.x + Math.sin(yaw) * 0.75,
            position.y + 5.08,
            position.z + Math.cos(yaw) * 0.75,
          ),
          new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw),
          new THREE.Vector3(0.8, 0.13, 0.34),
        ),
      );
    });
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
    const signalPoint = this.nearestTrafficPoint(this.spawn);
    this.trafficLightPosition.copy(signalPoint);
    this.addTrafficLight(signalPoint);
  }

  private modelPlacement(
    template: THREE.Object3D,
    x: number,
    y: number,
    z: number,
    yaw: number,
    scale: [number, number, number],
  ): THREE.Matrix4 {
    let bounds = this.modelBounds.get(template);
    if (!bounds) {
      template.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(template);
      bounds = {
        center: box.getCenter(new THREE.Vector3()),
        minY: box.min.y,
      };
      this.modelBounds.set(template, bounds);
    }
    const offset = new THREE.Vector3(-bounds.center.x, -bounds.minY, -bounds.center.z);
    const transform = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw),
      new THREE.Vector3(...scale),
    );
    return transform.multiply(new THREE.Matrix4().makeTranslation(
      offset.x,
      offset.y,
      offset.z,
    ));
  }

  private addModelInstances(
    template: THREE.Object3D,
    transforms: THREE.Matrix4[],
    name: string,
    target: THREE.Group = this.root,
  ): void {
    if (transforms.length === 0) return;
    template.updateMatrixWorld(true);
    template.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      const instances = new THREE.InstancedMesh(object.geometry, object.material, transforms.length);
      instances.name = name;
      transforms.forEach((transform, index) => {
        instances.setMatrixAt(index, transform.clone().multiply(object.matrixWorld));
      });
      instances.instanceMatrix.needsUpdate = true;
      instances.computeBoundingSphere();
      instances.castShadow = false;
      instances.receiveShadow = true;
      target.add(instances);
    });
  }

  private removeNamedLayers(names: string[]): void {
    for (const child of [...this.root.children]) {
      if (!names.includes(child.name)) continue;
      const geometries = new Set<THREE.BufferGeometry>();
      const materials = new Set<THREE.Material>();
      child.traverse((object) => {
        if (!(object instanceof THREE.Mesh)) return;
        geometries.add(object.geometry);
        const meshMaterials = Array.isArray(object.material) ? object.material : [object.material];
        meshMaterials.forEach((material) => materials.add(material));
      });
      child.removeFromParent();
      geometries.forEach((geometry) => geometry.dispose());
      materials.forEach((material) => material.dispose());
    }
  }

  private addTrafficLight(position: THREE.Vector3): void {
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.1, 0.12, 4.5, 8),
      new THREE.MeshStandardMaterial({ color: '#505652', roughness: 0.9 }),
    );
    pole.position.set(position.x + 3.5, position.y + 2.25, position.z + 3.5);
    this.root.add(pole);
    const housing = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 1.2, 0.38),
      new THREE.MeshStandardMaterial({ color: '#293130', roughness: 0.85 }),
    );
    housing.position.set(position.x + 3.5, position.y + 4.2, position.z + 3.5);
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
      signal.position.set(position.x + 3.5, position.y + 4.57 - index * 0.37, position.z + 3.28);
      this.root.add(signal);
    }
  }

  private createRoadPath(road: CityMapRoad): THREE.Vector3[] {
    const sourcePoints = road.points.map(([x, z]) => new THREE.Vector3(x, 0, z));
    const points: THREE.Vector3[] = [];
    for (let index = 0; index < sourcePoints.length - 1; index += 1) {
      const start = sourcePoints[index];
      const end = sourcePoints[index + 1];
      const divisions = Math.max(1, Math.ceil(start.distanceTo(end) / 10));
      for (let step = 0; step < divisions; step += 1) {
        points.push(start.clone().lerp(end, step / divisions));
      }
    }
    points.push(sourcePoints[sourcePoints.length - 1]);
    const elevated = road.bridge || road.layer !== 0;
    if (!elevated) return points;
    const targetHeight = road.bridge
      ? Math.max(1, road.layer) * BRIDGE_HEIGHT
      : road.layer * BRIDGE_HEIGHT;
    const lengths = [0];
    for (let index = 1; index < points.length; index += 1) {
      lengths.push(lengths[index - 1] + points[index].distanceTo(points[index - 1]));
    }
    const totalLength = lengths[lengths.length - 1];
    const rampLength = Math.min(42, totalLength * 0.3);
    return points.map((point, index) => {
      if (road.layer < 0 && !road.bridge) {
        point.y = targetHeight;
      } else {
        const distanceToRamp = Math.min(lengths[index], totalLength - lengths[index]);
        point.y = targetHeight * THREE.MathUtils.clamp(distanceToRamp / Math.max(rampLength, 1), 0, 1);
      }
      return point;
    });
  }

  private getRoadPath(road: CityMapRoad): THREE.Vector3[] {
    const path = this.roadPaths.get(road.id);
    if (!path) throw new Error(`Missing processed OpenStreetMap road ${road.id}.`);
    return path;
  }

  private getWalkwayPath(walkway: CityMapWalkway): THREE.Vector3[] {
    const path = this.walkwayPaths.get(walkway.id);
    if (!path) throw new Error(`Missing processed OpenStreetMap walkway ${walkway.id}.`);
    return path;
  }

  private createWalkwayPath(walkway: CityMapWalkway): THREE.Vector3[] {
    const height = walkway.bridge
      ? Math.max(1, walkway.layer) * BRIDGE_HEIGHT
      : walkway.layer * BRIDGE_HEIGHT;
    return walkway.points.map(([x, z]) => new THREE.Vector3(x, height, z));
  }

  private pathLength(points: CityMapPoint[]): number {
    let length = 0;
    for (let index = 1; index < points.length; index += 1) {
      length += Math.hypot(
        points[index][0] - points[index - 1][0],
        points[index][1] - points[index - 1][1],
      );
    }
    return length;
  }

  private createRibbon(
    points: THREE.Vector3[],
    width: number,
    centerOffset: number,
    yOffset: number,
  ): THREE.BufferGeometry {
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    let distance = 0;
    for (let index = 0; index < points.length; index += 1) {
      const point = points[index];
      const previous = points[Math.max(0, index - 1)];
      const next = points[Math.min(points.length - 1, index + 1)];
      if (index > 0) distance += point.distanceTo(points[index - 1]);
      const tangentX = next.x - previous.x;
      const tangentZ = next.z - previous.z;
      const tangentLength = Math.max(Math.hypot(tangentX, tangentZ), 0.001);
      const normalX = -tangentZ / tangentLength;
      const normalZ = tangentX / tangentLength;
      const centerX = point.x + normalX * centerOffset;
      const centerZ = point.z + normalZ * centerOffset;
      const halfWidth = width / 2;
      positions.push(
        centerX - normalX * halfWidth, point.y + yOffset, centerZ - normalZ * halfWidth,
        centerX + normalX * halfWidth, point.y + yOffset, centerZ + normalZ * halfWidth,
      );
      uvs.push(distance / 8, 0, distance / 8, width / 8);
      if (index < points.length - 1) {
        const vertex = index * 2;
        indices.push(vertex, vertex + 1, vertex + 2, vertex + 1, vertex + 3, vertex + 2);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    return geometry;
  }

  private createCurb(points: THREE.Vector3[], roadWidth: number, side: -1 | 1): THREE.BufferGeometry {
    const positions: number[] = [];
    const indices: number[] = [];
    for (let index = 0; index < points.length - 1; index += 1) {
      const start = points[index];
      const end = points[index + 1];
      const dx = end.x - start.x;
      const dz = end.z - start.z;
      const length = Math.max(Math.hypot(dx, dz), 0.001);
      const normalX = -dz / length * side;
      const normalZ = dx / length * side;
      const offset = roadWidth / 2;
      const innerStartX = start.x + normalX * offset;
      const innerStartZ = start.z + normalZ * offset;
      const outerStartX = start.x + normalX * (offset + CURB_WIDTH);
      const outerStartZ = start.z + normalZ * (offset + CURB_WIDTH);
      const innerEndX = end.x + normalX * offset;
      const innerEndZ = end.z + normalZ * offset;
      const outerEndX = end.x + normalX * (offset + CURB_WIDTH);
      const outerEndZ = end.z + normalZ * (offset + CURB_WIDTH);
      const base = positions.length / 3;
      positions.push(
        innerStartX, start.y + CURB_HEIGHT, innerStartZ,
        outerStartX, start.y + CURB_HEIGHT, outerStartZ,
        innerEndX, end.y + CURB_HEIGHT, innerEndZ,
        outerEndX, end.y + CURB_HEIGHT, outerEndZ,
        innerStartX, start.y, innerStartZ,
        innerEndX, end.y, innerEndZ,
      );
      if (side > 0) {
        indices.push(
          base, base + 1, base + 2, base + 1, base + 3, base + 2,
          base + 4, base, base + 5, base, base + 2, base + 5,
        );
      } else {
        indices.push(
          base, base + 2, base + 1, base + 1, base + 2, base + 3,
          base + 4, base + 5, base, base, base + 5, base + 2,
        );
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    return geometry;
  }

  private addMergedGeometry(
    geometries: THREE.BufferGeometry[],
    material: THREE.Material,
    name: string,
  ): void {
    if (geometries.length === 0) {
      material.dispose();
      return;
    }
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    let vertexOffset = 0;
    for (const geometry of geometries) {
      const position = geometry.getAttribute('position');
      const uv = geometry.getAttribute('uv');
      for (let index = 0; index < position.count; index += 1) {
        positions.push(position.getX(index), position.getY(index), position.getZ(index));
        uvs.push(uv ? uv.getX(index) : 0, uv ? uv.getY(index) : 0);
      }
      if (geometry.index) {
        for (const index of geometry.index.array) indices.push(index + vertexOffset);
      }
      vertexOffset += position.count;
      geometry.dispose();
    }
    const merged = new THREE.BufferGeometry();
    merged.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    merged.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    merged.setIndex(indices);
    merged.computeVertexNormals();
    const mesh = new THREE.Mesh(merged, material);
    mesh.name = name;
    mesh.receiveShadow = true;
    this.root.add(mesh);
  }

  private getRoadsidePlacements(spacing: number): Array<{ position: THREE.Vector3; yaw: number }> {
    const placements: Array<{ position: THREE.Vector3; yaw: number }> = [];
    for (const road of this.roads) {
      if (!WALKABLE_ROADS.has(road.kind)) continue;
      const path = this.getRoadPath(road);
      let distanceToNextPlacement = spacing / 2;
      for (let index = 0; index < path.length - 1; index += 1) {
        const start = path[index];
        const end = path[index + 1];
        const direction = end.clone().sub(start);
        const length = direction.length();
        if (Math.abs(start.y - end.y) > 0.5) {
          distanceToNextPlacement = spacing / 2;
          continue;
        }
        direction.normalize();
        const normal = new THREE.Vector3(-direction.z, 0, direction.x);
        const yaw = Math.atan2(direction.x, direction.z);
        for (; distanceToNextPlacement < length; distanceToNextPlacement += spacing) {
          const center = start.clone().addScaledVector(direction, distanceToNextPlacement);
          for (const side of [-1, 1]) {
            const position = center.clone().addScaledVector(
              normal,
              side * (road.width / 2 + SIDEWALK_WIDTH / 2 + CURB_WIDTH + 0.4),
            );
            position.y += 0.2;
            placements.push({ position, yaw: yaw + (side < 0 ? Math.PI : 0) });
          }
        }
        distanceToNextPlacement -= length;
      }
    }
    return placements;
  }

  private nearestTrafficPoint(point: THREE.Vector3): THREE.Vector3 {
    let nearest = this.spawn.clone();
    let bestDistance = Number.POSITIVE_INFINITY;
    for (const road of this.roads) {
      if (!TRAFFIC_ROADS.has(road.kind)) continue;
      const path = this.getRoadPath(road);
      for (let index = 0; index < path.length - 1; index += 1) {
        const start = path[index];
        const end = path[index + 1];
        const dx = end.x - start.x;
        const dz = end.z - start.z;
        const lengthSquared = dx * dx + dz * dz;
        const progress = lengthSquared === 0
          ? 0
          : THREE.MathUtils.clamp(((point.x - start.x) * dx + (point.z - start.z) * dz) / lengthSquared, 0, 1);
        const candidate = start.clone().lerp(end, progress);
        const distance = Math.hypot(candidate.x - point.x, candidate.z - point.z);
        if (distance >= bestDistance) continue;
        nearest = candidate;
        bestDistance = distance;
      }
    }
    return nearest;
  }

  private insideBuilding(x: number, z: number): boolean {
    return this.assets.cityMap.buildings.some((building) => {
      let inside = false;
      for (let index = 0, previous = building.points.length - 1; index < building.points.length; previous = index, index += 1) {
        const [currentX, currentZ] = building.points[index];
        const [previousX, previousZ] = building.points[previous];
        const crosses = (currentZ > z) !== (previousZ > z) &&
          x < ((previousX - currentX) * (z - currentZ)) / (previousZ - currentZ) + currentX;
        if (crosses) inside = !inside;
      }
      return inside;
    });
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
