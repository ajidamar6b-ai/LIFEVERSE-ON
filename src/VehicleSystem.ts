import * as THREE from 'three';
import { clone as cloneRig } from 'three/addons/utils/SkeletonUtils.js';
import type { GameAssets } from './gameTypes';
import type { CityEnvironment } from './CityEnvironment';

export interface CityVehicle {
  name: string;
  root: THREE.Group;
  speed: number;
  yaw: number;
  traffic: boolean;
  axis: 'x' | 'z';
  direction: number;
  mixer: THREE.AnimationMixer | null;
  driver: THREE.Object3D | null;
}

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
    if (vehicle.driver) vehicle.driver.visible = true;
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

  update(delta: number, driving: { throttle: number; brake: number; steer: number }, canMoveTo: (x: number, z: number) => boolean): void {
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
    if (Math.abs(nextX) > 108 || Math.abs(nextZ) > 108 || !canMoveTo(nextX, nextZ)) {
      vehicle.speed = 0;
      return;
    }
    vehicle.root.position.set(nextX, 0, nextZ);
  }

  dispose(): void {
    for (const vehicle of this.vehicles) {
      vehicle.mixer?.stopAllAction();
      vehicle.root.removeFromParent();
    }
    this.vehicles.length = 0;
    this.root.removeFromParent();
  }

  private createParkedCar(): void {
    this.playerVehicle = null;
    const parked = this.makeVehicle(this.assets.sedan, 'Mobil Kota', false, 'z', -1, 0);
    parked.root.position.set(4.2, 0, 7.5);
    this.playerVehicle = parked;
    this.playerVehicle.speed = 0;
    this.playerVehicle.root.position.set(4.2, 0, 7.5);
    this.playerVehicle.root.rotation.y = Math.PI;
    this.playerVehicle.yaw = Math.PI;
    this.playerVehicle = null;
  }

  private createTraffic(): void {
    for (let index = 0; index < 8; index += 1) {
      const vertical = index < 4;
      const slot = index % 4;
      const direction = slot % 2 === 0 ? 1 : -1;
      const vehicle = this.makeVehicle(
        slot % 3 === 0 ? this.assets.taxi : this.assets.sedan,
        slot % 3 === 0 ? 'Taksi' : 'Mobil warga',
        true,
        vertical ? 'z' : 'x',
        direction,
        index,
      );
      const spread = [-78, -36, 36, 78][slot];
      if (vertical) {
        vehicle.root.position.set(slot % 2 === 0 ? -3.4 : 3.4, 0, spread);
        vehicle.yaw = direction > 0 ? 0 : Math.PI;
      } else {
        vehicle.root.position.set(spread, 0, slot % 2 === 0 ? -3.4 : 3.4);
        vehicle.yaw = direction > 0 ? Math.PI / 2 : -Math.PI / 2;
      }
      vehicle.root.rotation.y = vehicle.yaw;
    }
  }

  private makeVehicle(
    template: THREE.Object3D,
    name: string,
    traffic: boolean,
    axis: 'x' | 'z',
    direction: number,
    index: number,
  ): CityVehicle {
    const root = new THREE.Group();
    root.name = name;
    const model = template.clone(true);
    this.fitVehicle(model, 4.4);
    root.add(model);
    let mixer: THREE.AnimationMixer | null = null;
    let driver: THREE.Object3D | null = null;
    if (traffic) {
      driver = cloneRig(this.assets.character);
      this.fitCharacter(driver, 1.35);
      driver.position.set(0, 0.38, 0.08);
      root.add(driver);
      mixer = new THREE.AnimationMixer(driver);
      const driveClip = this.trafficDrivers.find((clip) => clip.name.toLowerCase() === 'drive');
      if (driveClip) mixer.clipAction(driveClip).play();
    }
    const vehicle: CityVehicle = {
      name,
      root,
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
        if (position.z > 108) position.z = -108;
        if (position.z < -108) position.z = 108;
      } else {
        position.x += vehicle.speed * vehicle.direction * delta;
        if (position.x > 108) position.x = -108;
        if (position.x < -108) position.x = 108;
      }
    }
  }

  private fitVehicle(model: THREE.Object3D, targetLength: number): void {
    model.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(model);
    const size = bounds.getSize(new THREE.Vector3());
    const scale = targetLength / Math.max(size.x, size.z);
    model.scale.multiplyScalar(scale);
    model.updateMatrixWorld(true);
    const fitted = new THREE.Box3().setFromObject(model);
    model.position.y -= fitted.min.y;
    model.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        object.castShadow = true;
        object.receiveShadow = true;
      }
    });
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
