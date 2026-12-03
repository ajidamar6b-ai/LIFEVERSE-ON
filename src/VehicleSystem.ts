import * as THREE from 'three';
import { clone as cloneRig } from 'three/addons/utils/SkeletonUtils.js';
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
  direction: number;
  route: THREE.Vector3[];
  routeDistance: number;
  routeLength: number;
  mixer: THREE.AnimationMixer | null;
  driver: THREE.Object3D | null;
  doors: THREE.Object3D[];
  doorAngle: number;
  doorTarget: number;
  doorAutoClose: number;
}

const DOOR_OPEN_ANGLE = 0.82;
const TRAFFIC_VEHICLE_COUNT = 4;
const PAINT_COLORS = ['#647b87', '#d2d0c8', '#497768', '#9c5348', '#353b42', '#8a8068'];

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
    vehicle.doorTarget = DOOR_OPEN_ANGLE;
    vehicle.doorAutoClose = 0.72;
    if (vehicle.driver) vehicle.driver.visible = false;
  }

  toggleDoor(vehicle: CityVehicle): void {
    if (vehicle.doors.length === 0) return;
    vehicle.doorTarget = vehicle.doorTarget === 0 ? DOOR_OPEN_ANGLE : 0;
    vehicle.doorAutoClose = 0;
  }

  exit(): THREE.Vector3 | null {
    if (!this.playerVehicle) return null;
    const position = this.playerVehicle.root.position;
    const yaw = this.playerVehicle.yaw;
    this.playerVehicle.doorTarget = DOOR_OPEN_ANGLE;
    this.playerVehicle.doorAutoClose = 0.82;
    if (this.playerVehicle.driver) this.playerVehicle.driver.visible = this.playerVehicle.traffic;
    this.playerVehicle = null;
    return new THREE.Vector3(
      position.x + Math.sin(yaw + Math.PI / 2) * 2.3,
      this.city.surfaceHeightAt(
        position.x + Math.sin(yaw + Math.PI / 2) * 2.3,
        position.z + Math.cos(yaw + Math.PI / 2) * 2.3,
        position.y,
      ),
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
    this.updateDoors(delta);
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
      vehicle.yaw += steerAmount * delta * 0.85 * Math.min(Math.abs(vehicle.speed) / 3, 1.6);
    }
    vehicle.root.rotation.y = vehicle.yaw;
    const nextX = vehicle.root.position.x + Math.sin(vehicle.yaw) * vehicle.speed * delta;
    const nextZ = vehicle.root.position.z + Math.cos(vehicle.yaw) * vehicle.speed * delta;
    if (Math.abs(nextX) > CITY_LIMIT || Math.abs(nextZ) > CITY_LIMIT || !canMoveTo(nextX, nextZ)) {
      vehicle.speed = 0;
      return;
    }
    vehicle.root.position.set(
      nextX,
      this.city.surfaceHeightAt(nextX, nextZ, vehicle.root.position.y),
      nextZ,
    );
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
    const parked = this.makeVehicle('Mobil Kota', false, false, 1, 0);
    const x = this.city.spawn.x + 2.6;
    const z = this.city.spawn.z + 1;
    parked.root.position.set(x, this.city.surfaceHeightAt(x, z), z);
    parked.yaw = 0;
    parked.root.rotation.y = parked.yaw;
  }

  private createTraffic(): void {
    if (this.city.trafficRoutes.length === 0) {
      throw new Error('The OpenStreetMap city data does not contain usable traffic routes.');
    }
    for (let index = 0; index < TRAFFIC_VEHICLE_COUNT; index += 1) {
      const taxi = index % 3 === 0;
      const vehicle = this.makeVehicle(
        taxi ? 'Taksi' : 'Mobil warga',
        true,
        taxi,
        index % 2 === 0 ? 1 : -1,
        index,
      );
      vehicle.route = this.city.trafficRoutes[index % this.city.trafficRoutes.length];
      vehicle.routeLength = this.routeLength(vehicle.route);
      vehicle.routeDistance = vehicle.routeLength * (0.18 + (index % 4) * 0.16);
      const pose = this.routePose(vehicle.route, vehicle.routeDistance, vehicle.direction);
      vehicle.root.position.copy(pose.position);
      vehicle.yaw = pose.yaw;
      vehicle.root.rotation.y = vehicle.yaw;
    }
  }

  private makeVehicle(
    name: string,
    traffic: boolean,
    taxi: boolean,
    direction: number,
    index: number,
  ): CityVehicle {
    const root = new THREE.Group();
    const model = new THREE.Group();
    root.name = name;
    root.add(model);
    const wheels: THREE.Object3D[] = [];
    const doors: THREE.Object3D[] = [];
    const vehicleTemplate = this.assets.glbModels.muscleCar;
    if (!vehicleTemplate) {
      throw new Error('The bundled CC0 sports-car model is required to create traffic.');
    }
    const glbModel = vehicleTemplate.clone(true);
    glbModel.name = 'CC0 sports-car model';
    glbModel.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(glbModel);
    const forwardAxisX = glbModel.userData.forwardAxisX === true;
    const size = bounds.getSize(new THREE.Vector3());
    const length = Math.max(forwardAxisX ? size.x : size.z, 0.01);
    glbModel.scale.multiplyScalar(4.7 / length);
    if (forwardAxisX) glbModel.rotation.y = -Math.PI / 2;
    glbModel.updateMatrixWorld(true);
    const fittedBounds = new THREE.Box3().setFromObject(glbModel);
    glbModel.position.x -= (fittedBounds.min.x + fittedBounds.max.x) / 2;
    glbModel.position.y -= fittedBounds.min.y;
    glbModel.position.z -= (fittedBounds.min.z + fittedBounds.max.z) / 2;
    const paintColor = taxi ? '#d8a832' : PAINT_COLORS[index % PAINT_COLORS.length];
    glbModel.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        object.castShadow = true;
        object.receiveShadow = true;
        const meshMaterials = Array.isArray(object.material) ? object.material : [object.material];
        const individualizedMaterials = meshMaterials.map((material) => {
          const clone = material.clone();
          const materialName = clone.name.toLowerCase();
          if (materialName.includes('clearcoat') || materialName.includes('shadow panels')) {
            clone.color.set(paintColor);
          }
          return clone;
        });
        object.material = Array.isArray(object.material)
          ? individualizedMaterials
          : individualizedMaterials[0];
      }
      const objectName = object.name.toLowerCase();
      if (objectName.includes('tire') && !objectName.includes('block')) wheels.push(object);
      if (object.name === 'DOOR_L_CTRL' || object.name === 'DOOR_R_CTRL') doors.push(object);
    });
    model.add(glbModel);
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
      direction,
      route: [],
      routeDistance: 0,
      routeLength: 0,
      mixer,
      driver,
      doors,
      doorAngle: 0,
      doorTarget: 0,
      doorAutoClose: 0,
    };
    this.vehicles.push(vehicle);
    this.root.add(root);
    return vehicle;
  }

  private updateDoors(delta: number): void {
    for (const vehicle of this.vehicles) {
      if (vehicle.doorAutoClose > 0) {
        vehicle.doorAutoClose -= delta;
        if (vehicle.doorAutoClose <= 0) vehicle.doorTarget = 0;
      }
      vehicle.doorAngle = THREE.MathUtils.damp(vehicle.doorAngle, vehicle.doorTarget, 12, delta);
      for (const door of vehicle.doors) {
        door.rotation.y = door.name === 'DOOR_L_CTRL'
          ? vehicle.doorAngle
          : -vehicle.doorAngle;
      }
    }
  }

  private updateTraffic(delta: number): void {
    const isRed = Math.floor(this.trafficTimer / 8) % 2 === 0;
    this.city.setTrafficLight(isRed);
    for (const vehicle of this.vehicles) {
      if (!vehicle.traffic || vehicle === this.playerVehicle) continue;
      vehicle.mixer?.update(delta);
      const stoppedAtSignal = vehicle.root.position.distanceTo(this.city.trafficSignal) < 8 && isRed;
      const targetSpeed = stoppedAtSignal ? 0 : 3.8;
      vehicle.speed = THREE.MathUtils.damp(vehicle.speed, targetSpeed, 2.5, delta);
      if (!stoppedAtSignal && vehicle.speed < 0.2) vehicle.speed = targetSpeed;
      vehicle.routeDistance += vehicle.speed * delta * vehicle.direction;
      if (vehicle.routeDistance > vehicle.routeLength) {
        vehicle.routeDistance = vehicle.routeLength;
        vehicle.direction = -1;
      } else if (vehicle.routeDistance < 0) {
        vehicle.routeDistance = 0;
        vehicle.direction = 1;
      }
      const pose = this.routePose(vehicle.route, vehicle.routeDistance, vehicle.direction);
      vehicle.root.position.copy(pose.position);
      vehicle.yaw = pose.yaw;
      vehicle.root.rotation.y = pose.yaw;
      for (const wheel of vehicle.wheels) {
        wheel.rotation.x += vehicle.speed * vehicle.direction * delta / 0.36;
      }
    }
  }

  private routeLength(route: THREE.Vector3[]): number {
    let length = 0;
    for (let index = 1; index < route.length; index += 1) {
      length += route[index].distanceTo(route[index - 1]);
    }
    return length;
  }

  private routePose(
    route: THREE.Vector3[],
    distance: number,
    direction: number,
  ): { position: THREE.Vector3; yaw: number } {
    let remaining = distance;
    for (let index = 0; index < route.length - 1; index += 1) {
      const start = route[index];
      const end = route[index + 1];
      const segmentLength = start.distanceTo(end);
      if (remaining > segmentLength) {
        remaining -= segmentLength;
        continue;
      }
      const progress = segmentLength === 0 ? 0 : remaining / segmentLength;
      const tangent = end.clone().sub(start).normalize().multiplyScalar(direction);
      return {
        position: start.clone().lerp(end, progress),
        yaw: Math.atan2(tangent.x, tangent.z),
      };
    }
    const last = route[route.length - 1] ?? new THREE.Vector3();
    const previous = route[route.length - 2] ?? last;
    const tangent = last.clone().sub(previous).normalize().multiplyScalar(direction);
    return { position: last.clone(), yaw: Math.atan2(tangent.x, tangent.z) };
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
