import * as THREE from 'three';
import { clone as cloneRig } from 'three/addons/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { GameAssets } from './gameTypes';
import { CITY_LIMIT, type CityEnvironment } from './CityEnvironment';

export interface CityVehicle {
  name: string;
  root: THREE.Group;
  model: THREE.Group;
  wheels: THREE.Object3D[];
  speed: number;
  yaw: number;
  traffic: boolean;
  axis: 'x' | 'z';
  direction: number;
  mixer: THREE.AnimationMixer | null;
  driver: THREE.Object3D | null;
}

const PAINT_COLORS = ['#647b87', '#d2d0c8', '#497768', '#9c5348', '#353b42', '#8a8068'];
const TRAFFIC_ROADS = [-300, -100, 100, 300];
const TRAFFIC_SPREAD = [-450, -250, 250, 450];

export class VehicleSystem {
  readonly root = new THREE.Group();
  private readonly vehicles: CityVehicle[] = [];
  private playerVehicle: CityVehicle | null = null;
  private trafficTimer = 0;
  private readonly trafficDrivers: THREE.AnimationClip[];

  constructor(
    scene: THREE.Scene,
    private readonly assets: GameAssets,
    private readonly city: CityEnvironment,
  ) {
    this.root.name = 'City traffic and vehicles';
    scene.add(this.root);
    this.trafficDrivers = assets.characterAnimations;
    this.createParkedCar();
    this.createTraffic();
  }

  get isDriving(): boolean {
    return this.playerVehicle !== null;
  }

  get playerCarPosition(): THREE.Vector3 | null {
    return this.playerVehicle?.root.position ?? null;
  }

  get playerCarYaw(): number | null {
    return this.playerVehicle?.yaw ?? null;
  }

  get playerSpeed(): number {
    return this.playerVehicle?.speed ?? 0;
  }

  nearestInteractable(position: THREE.Vector3, maxDistance: number): CityVehicle | null {
    let nearest: CityVehicle | null = null;
    let bestDistance = maxDistance;
    for (const vehicle of this.vehicles) {
      if (vehicle.traffic && Math.abs(vehicle.speed) > 0.25) continue;
      const distance = Math.hypot(
        vehicle.root.position.x - position.x,
        vehicle.root.position.z - position.z,
      );
      if (distance < bestDistance) {
        nearest = vehicle;
        bestDistance = distance;
      }
    }
    return nearest;
  }

  enter(vehicle: CityVehicle): void {
    if (vehicle.traffic && Math.abs(vehicle.speed) > 0.25) return;
    if (this.playerVehicle) return;
    this.playerVehicle = vehicle;
    vehicle.speed = 0;
    if (vehicle.driver) vehicle.driver.visible = false;
  }

  exit(): THREE.Vector3 | null {
    if (!this.playerVehicle) return null;
    const position = this.playerVehicle.root.position;
    const yaw = this.playerVehicle.yaw;
    if (this.playerVehicle.driver) this.playerVehicle.driver.visible = this.playerVehicle.traffic;
    this.playerVehicle = null;
    return new THREE.Vector3(
      position.x + Math.sin(yaw + Math.PI / 2) * 2.3,
      0,
      position.z + Math.cos(yaw + Math.PI / 2) * 2.3,
    );
  }

  update(
    delta: number,
    driving: { throttle: number; brake: number; steer: number },
    canMoveTo: (x: number, z: number) => boolean,
  ): void {
    this.trafficTimer += delta;
    this.updateTraffic(delta);
    const vehicle = this.playerVehicle;
    if (!vehicle) return;

    if (driving.throttle > 0.1) {
      vehicle.speed += delta * 7.5 * driving.throttle;
    } else if (driving.brake > 0.1) {
      if (vehicle.speed > 0.35) vehicle.speed = Math.max(0, vehicle.speed - delta * 14 * driving.brake);
      else vehicle.speed = Math.max(-4.2, vehicle.speed - delta * 4.5 * driving.brake);
    } else {
      vehicle.speed = THREE.MathUtils.damp(vehicle.speed, 0, 1.5, delta);
    }
    vehicle.speed = THREE.MathUtils.clamp(vehicle.speed, -4.2, 13);
    const steerAmount = THREE.MathUtils.clamp(driving.steer, -1, 1);
    if (Math.abs(vehicle.speed) > 0.12) {
      vehicle.yaw += steerAmount * delta * 0.85 * Math.min(Math.abs(vehicle.speed) / 3, 1.6) * Math.sign(vehicle.speed);
    }
    vehicle.root.rotation.y = vehicle.yaw;
    const nextX = vehicle.root.position.x + Math.sin(vehicle.yaw) * vehicle.speed * delta;
    const nextZ = vehicle.root.position.z + Math.cos(vehicle.yaw) * vehicle.speed * delta;
    if (Math.abs(nextX) > CITY_LIMIT || Math.abs(nextZ) > CITY_LIMIT || !canMoveTo(nextX, nextZ)) {
      vehicle.speed = 0;
      return;
    }
    vehicle.root.position.set(nextX, 0, nextZ);
    for (const wheel of vehicle.wheels) {
      wheel.rotation.x += vehicle.speed * delta / 0.36;
    }
  }

  dispose(): void {
    for (const vehicle of this.vehicles) {
      vehicle.mixer?.stopAllAction();
      if (vehicle.driver) vehicle.model.remove(vehicle.driver);
      const geometries = new Set<THREE.BufferGeometry>();
      const materials = new Set<THREE.Material>();
      vehicle.model.traverse((object) => {
        if (!(object instanceof THREE.Mesh)) return;
        geometries.add(object.geometry);
        const meshMaterials = Array.isArray(object.material) ? object.material : [object.material];
        meshMaterials.forEach((material) => materials.add(material));
      });
      geometries.forEach((geometry) => geometry.dispose());
      materials.forEach((material) => material.dispose());
      vehicle.root.removeFromParent();
    }
    this.vehicles.length = 0;
    this.root.removeFromParent();
  }

  private createParkedCar(): void {
    const parked = this.makeVehicle('Mobil Kota', false, false, 'z', 1, 0);
    parked.root.position.set(4.2, 0, 7.5);
    parked.yaw = 0;
    parked.root.rotation.y = parked.yaw;
  }

  private createTraffic(): void {
    for (let index = 0; index < 8; index += 1) {
      const vertical = index < 4;
      const slot = index % 4;
      const direction = slot % 2 === 0 ? 1 : -1;
      const taxi = index % 3 === 0;
      const vehicle = this.makeVehicle(
        taxi ? 'Taksi' : 'Mobil warga',
        true,
        taxi,
        vertical ? 'z' : 'x',
        direction,
        index,
      );
      const roadLine = TRAFFIC_ROADS[slot];
      const spread = TRAFFIC_SPREAD[slot];
      if (vertical) {
        vehicle.root.position.set(roadLine + direction * 3.4, 0, spread);
        vehicle.yaw = direction > 0 ? 0 : Math.PI;
      } else {
        vehicle.root.position.set(spread, 0, roadLine - direction * 3.4);
        vehicle.yaw = direction > 0 ? Math.PI / 2 : -Math.PI / 2;
      }
      vehicle.root.rotation.y = vehicle.yaw;
    }
  }

  private makeVehicle(
    name: string,
    traffic: boolean,
    taxi: boolean,
    axis: 'x' | 'z',
    direction: number,
    index: number,
  ): CityVehicle {
    const root = new THREE.Group();
    const model = new THREE.Group();
    root.name = name;
    root.add(model);
    let wheels: THREE.Object3D[];
    const vehicleTemplate = this.assets.glbModels.muscleCar ?? this.assets.glbModels.ferrari;
    if (vehicleTemplate) {
      const glbModel = vehicleTemplate.clone(true);
      glbModel.name = 'Licensed local vehicle model';
      glbModel.updateMatrixWorld(true);
      const bounds = new THREE.Box3().setFromObject(glbModel);
      const height = Math.max(bounds.getSize(new THREE.Vector3()).y, 0.01);
      glbModel.scale.multiplyScalar(2.3 / height);
      glbModel.traverse((object) => {
        if (object instanceof THREE.Mesh) {
          object.castShadow = true;
          object.receiveShadow = true;
        }
      });
      glbModel.rotation.y = Math.PI;
      model.add(glbModel);
      wheels = [];
      for (const wheelName of ['wheel_FL', 'wheel_FR', 'wheel_RL', 'wheel_RRR', 'wheel_RR']) {
        const wheel = glbModel.getObjectByName(wheelName);
        if (wheel instanceof THREE.Object3D) wheels.push(wheel);
      }
    } else {
      wheels = this.buildCarModel(model, index, taxi);
    }
    let mixer: THREE.AnimationMixer | null = null;
    let driver: THREE.Object3D | null = null;
    if (traffic) {
      driver = cloneRig(this.assets.character);
      driver.name = 'Traffic driver';
      this.fitCharacter(driver, 1.35);
      driver.position.set(-0.42, 0.57, 0.02);
      model.add(driver);
      mixer = new THREE.AnimationMixer(driver);
      const driveClip = this.trafficDrivers.find((clip) => clip.name.toLowerCase() === 'drive');
      if (driveClip) mixer.clipAction(driveClip).play();
    }
    const vehicle: CityVehicle = {
      name,
      root,
      model,
      wheels,
      speed: traffic ? 3.2 + (index % 3) * 0.45 : 0,
      yaw: 0,
      traffic,
      axis,
      direction,
      mixer,
      driver,
    };
    this.vehicles.push(vehicle);
    this.root.add(root);
    return vehicle;
  }

  private buildCarModel(parent: THREE.Group, index: number, taxi: boolean): THREE.Group[] {
    const paint = new THREE.MeshPhysicalMaterial({
      color: PAINT_COLORS[index % PAINT_COLORS.length],
      roughness: 0.27,
      metalness: 0.58,
      clearcoat: 0.95,
      clearcoatRoughness: 0.16,
    });
    const glass = new THREE.MeshPhysicalMaterial({
      color: '#49616a',
      roughness: 0.14,
      metalness: 0.22,
      clearcoat: 0.9,
      side: THREE.DoubleSide,
    });
    const rubber = new THREE.MeshStandardMaterial({ color: '#202323', roughness: 0.94 });
    const alloy = new THREE.MeshStandardMaterial({ color: '#aeb8b8', roughness: 0.32, metalness: 0.84 });
    const trim = new THREE.MeshStandardMaterial({ color: '#34393a', roughness: 0.45, metalness: 0.55 });
    const headlamp = new THREE.MeshStandardMaterial({
      color: '#fff3ce',
      emissive: '#ffdb91',
      emissiveIntensity: 1.15,
      roughness: 0.2,
    });
    const tailLamp = new THREE.MeshStandardMaterial({
      color: '#a8322b',
      emissive: '#b5241e',
      emissiveIntensity: 0.5,
      roughness: 0.3,
    });

    this.addBox(parent, [1.95, 0.62, 4.35], [0, 0.68, 0], paint);
    this.addBox(parent, [1.86, 0.35, 1.25], [0, 0.93, 1.43], paint);
    this.addBox(parent, [1.82, 0.32, 0.94], [0, 0.9, -1.61], paint);
    this.addBox(parent, [1.46, 0.17, 1.25], [0, 1.7, -0.21], paint);

    for (const side of [-1, 1]) {
      this.addBeam(parent, [side * 0.79, 1.01, 0.98], [side * 0.68, 1.72, 0.4], 0.12, paint);
      this.addBeam(parent, [side * 0.79, 1.01, -1.02], [side * 0.68, 1.72, -0.8], 0.12, paint);
      this.addBeam(parent, [side * 0.79, 1.05, 0.12], [side * 0.68, 1.7, 0.12], 0.1, paint);
      this.addQuad(parent, [
        [side * 0.79, 1.06, 0.88],
        [side * 0.79, 1.06, 0.18],
        [side * 0.68, 1.62, 0.2],
        [side * 0.68, 1.62, 0.37],
      ], glass);
      this.addQuad(parent, [
        [side * 0.79, 1.06, 0.03],
        [side * 0.79, 1.06, -0.91],
        [side * 0.68, 1.62, -0.73],
        [side * 0.68, 1.62, 0.03],
      ], glass);
      this.addBox(parent, [0.09, 0.08, 0.23], [side * 0.96, 1.26, 0.13], trim);
      this.addBox(parent, [0.22, 0.13, 0.32], [side * 0.99, 1.22, 0.92], paint);
      this.addBox(parent, [0.13, 0.08, 0.24], [side * 0.91, 0.93, -0.15], alloy);
    }

    this.addQuad(parent, [
      [-0.72, 1.04, 1.03], [0.72, 1.04, 1.03], [0.66, 1.62, 0.4], [-0.66, 1.62, 0.4],
    ], glass);
    this.addQuad(parent, [
      [-0.72, 1.04, -1.03], [0.72, 1.04, -1.03], [0.66, 1.62, -0.78], [-0.66, 1.62, -0.78],
    ], glass);
    this.addBox(parent, [0.44, 0.15, 0.12], [0, 0.72, 2.2], trim);
    this.addBox(parent, [0.42, 0.14, 0.12], [0, 0.72, -2.2], trim);
    this.addBox(parent, [0.44, 0.15, 0.1], [0, 0.85, 2.19], trim);
    this.addBox(parent, [0.45, 0.15, 0.1], [0, 0.85, -2.18], trim);
    this.addBox(parent, [0.54, 0.3, 0.08], [0, 0.63, 2.22], headlamp);
    this.addBox(parent, [0.52, 0.3, 0.08], [0, 0.63, -2.22], tailLamp);

    const wheels: THREE.Group[] = [];
    for (const x of [-0.99, 0.99]) {
      for (const z of [-1.4, 1.4]) {
        const wheel = new THREE.Group();
        wheel.position.set(x, 0.39, z);
        const tireGeometry = new THREE.CylinderGeometry(0.37, 0.37, 0.28, 24);
        tireGeometry.rotateZ(Math.PI / 2);
        const tire = new THREE.Mesh(tireGeometry, rubber);
        tire.castShadow = true;
        wheel.add(tire);
        const rimGeometry = new THREE.CylinderGeometry(0.22, 0.22, 0.3, 20);
        rimGeometry.rotateZ(Math.PI / 2);
        const rim = new THREE.Mesh(rimGeometry, alloy);
        rim.castShadow = true;
        wheel.add(rim);
        for (const side of [-1, 1]) {
          const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.32, 12), trim);
          hub.geometry.rotateZ(Math.PI / 2);
          hub.position.x = side * 0.01;
          wheel.add(hub);
        }
        parent.add(wheel);
        wheels.push(wheel);
      }
    }

    const licensePlate = new THREE.MeshStandardMaterial({ color: '#e9e3ce', roughness: 0.62 });
    this.addBox(parent, [0.54, 0.18, 0.035], [0, 0.57, 2.25], licensePlate);
    this.addBox(parent, [0.54, 0.18, 0.035], [0, 0.57, -2.25], licensePlate);

    if (taxi) {
      const taxiYellow = new THREE.MeshStandardMaterial({
        color: '#d8a832',
        roughness: 0.36,
        metalness: 0.28,
      });
      this.addBox(parent, [0.58, 0.24, 0.36], [0, 1.88, -0.16], taxiYellow);
      for (const side of [-1, 1]) {
        this.addBox(parent, [0.04, 0.22, 2.2], [side * 0.99, 0.76, 0], taxiYellow);
      }
    }

    this.mergeStaticCarMeshes(parent);
    return wheels;
  }

  private mergeStaticCarMeshes(parent: THREE.Group): void {
    const piecesByMaterial = new Map<THREE.Material, THREE.BufferGeometry[]>();
    for (const child of [...parent.children]) {
      if (!(child instanceof THREE.Mesh)) continue;
      child.updateMatrix();
      const geometry = child.geometry.clone();
      geometry.applyMatrix4(child.matrix);
      const pieces = piecesByMaterial.get(child.material) ?? [];
      pieces.push(geometry);
      piecesByMaterial.set(child.material, pieces);
      child.geometry.dispose();
      parent.remove(child);
    }

    for (const [material, pieces] of piecesByMaterial) {
      const geometry = mergeGeometries(pieces, false);
      pieces.forEach((piece) => piece.dispose());
      if (!geometry) throw new Error('Failed to combine vehicle body geometry.');
      const body = new THREE.Mesh(geometry, material);
      body.castShadow = true;
      body.receiveShadow = true;
      parent.add(body);
    }
  }

  private addBox(
    parent: THREE.Group,
    size: [number, number, number],
    position: [number, number, number],
    material: THREE.Material,
  ): THREE.Mesh {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), material);
    mesh.position.set(...position);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  private addBeam(
    parent: THREE.Group,
    from: [number, number, number],
    to: [number, number, number],
    width: number,
    material: THREE.Material,
  ): void {
    const start = new THREE.Vector3(...from);
    const end = new THREE.Vector3(...to);
    const direction = end.clone().sub(start);
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(width, direction.length(), width),
      material,
    );
    mesh.position.copy(start.add(end).multiplyScalar(0.5));
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
    mesh.castShadow = true;
    parent.add(mesh);
  }

  private addQuad(
    parent: THREE.Group,
    points: Array<[number, number, number]>,
    material: THREE.Material,
  ): void {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(points.flat(), 3),
    );
    geometry.setAttribute(
      'uv',
      new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2),
    );
    geometry.setIndex([0, 1, 2, 0, 2, 3]);
    geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = true;
    parent.add(mesh);
  }

  private updateTraffic(delta: number): void {
    const isRed = Math.floor(this.trafficTimer / 8) % 2 === 0;
    this.city.setTrafficLight(isRed);
    for (const vehicle of this.vehicles) {
      if (!vehicle.traffic || vehicle === this.playerVehicle) continue;
      vehicle.mixer?.update(delta);
      const position = vehicle.root.position;
      const crossingDistance = vehicle.axis === 'z' ? position.z : position.x;
      const approachingCenter = Math.abs(crossingDistance) < 7;
      const stoppedAtSignal = approachingCenter && isRed && vehicle.direction < 0;
      const targetSpeed = stoppedAtSignal ? 0 : 3.8;
      vehicle.speed = THREE.MathUtils.damp(vehicle.speed, targetSpeed, 2.5, delta);
      if (!stoppedAtSignal && vehicle.speed < 0.2) vehicle.speed = targetSpeed;
      if (vehicle.axis === 'z') {
        position.z += vehicle.speed * vehicle.direction * delta;
        if (position.z > CITY_LIMIT) position.z = -CITY_LIMIT;
        if (position.z < -CITY_LIMIT) position.z = CITY_LIMIT;
      } else {
        position.x += vehicle.speed * vehicle.direction * delta;
        if (position.x > CITY_LIMIT) position.x = -CITY_LIMIT;
        if (position.x < -CITY_LIMIT) position.x = CITY_LIMIT;
      }
      for (const wheel of vehicle.wheels) {
        wheel.rotation.x += vehicle.speed * vehicle.direction * delta / 0.36;
      }
    }
  }

  private fitCharacter(model: THREE.Object3D, targetHeight: number): void {
    model.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(model);
    const height = Math.max(bounds.getSize(new THREE.Vector3()).y, 0.01);
    model.scale.multiplyScalar(targetHeight / height);
    model.updateMatrixWorld(true);
    const fitted = new THREE.Box3().setFromObject(model);
    model.position.y -= fitted.min.y;
  }
}
