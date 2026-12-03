import * as THREE from 'three';
import { clone as cloneRig } from 'three/addons/utils/SkeletonUtils.js';
import type { NpcRole } from './gameTypes';

export interface Citizen {
  name: string;
  role: NpcRole;
  task: string;
  root: THREE.Group;
  position: THREE.Vector3;
  mixer: THREE.AnimationMixer;
  actions: Map<string, THREE.AnimationAction>;
  currentAction: THREE.AnimationAction | null;
  route: THREE.Vector3[];
  waypoint: number;
  waitTime: number;
  workTime: number;
  working: boolean;
}

const CITIZENS: Array<{ name: string; role: NpcRole; task: string }> = [
  { name: 'Sari', role: 'vendor', task: 'menjaga warung' },
  { name: 'Bima', role: 'courier', task: 'mengantar paket' },
  { name: 'Dewi', role: 'student', task: 'berangkat kuliah' },
  { name: 'Raka', role: 'mechanic', task: 'memeriksa motor' },
  { name: 'Maya', role: 'worker', task: 'membuka toko' },
  { name: 'Ari', role: 'guard', task: 'berpatroli' },
  { name: 'Nina', role: 'vendor', task: 'menata dagangan' },
  { name: 'Fajar', role: 'courier', task: 'mencari alamat' },
  { name: 'Lina', role: 'worker', task: 'pergi bekerja' },
  { name: 'Doni', role: 'mechanic', task: 'membantu pelanggan' },
  { name: 'Putri', role: 'student', task: 'membeli sarapan' },
  { name: 'Wahyu', role: 'guard', task: 'menjaga lingkungan' },
  { name: 'Tari', role: 'vendor', task: 'melayani pembeli' },
  { name: 'Rian', role: 'courier', task: 'mengantar makanan' },
  { name: 'Intan', role: 'worker', task: 'menuju kantor' },
  { name: 'Joko', role: 'mechanic', task: 'memperbaiki sepeda' },
  { name: 'Ayu', role: 'student', task: 'menunggu teman' },
  { name: 'Bagas', role: 'worker', task: 'menyapu depan toko' },
  { name: 'Mira', role: 'vendor', task: 'menyiapkan kopi' },
  { name: 'Tono', role: 'courier', task: 'mengecek pesanan' },
  { name: 'Dita', role: 'student', task: 'berjalan ke kampus' },
  { name: 'Eko', role: 'guard', task: 'berkeliling distrik' },
  { name: 'Rosa', role: 'worker', task: 'membeli makan siang' },
  { name: 'Hadi', role: 'mechanic', task: 'mengantar suku cadang' },
  { name: 'Banyu', role: 'courier', task: 'mengambil pesanan' },
  { name: 'Citra', role: 'student', task: 'mencari buku' },
  { name: 'Damar', role: 'guard', task: 'memeriksa jalan' },
  { name: 'Elsa', role: 'vendor', task: 'menyiapkan sarapan' },
  { name: 'Galih', role: 'worker', task: 'membuka kios' },
  { name: 'Hana', role: 'student', task: 'bertemu teman' },
  { name: 'Ilham', role: 'mechanic', task: 'memeriksa kendaraan' },
  { name: 'Jihan', role: 'vendor', task: 'melayani pelanggan' },
  { name: 'Kiki', role: 'courier', task: 'mengantar paket' },
  { name: 'Lestari', role: 'worker', task: 'merapikan toko' },
  { name: 'Made', role: 'guard', task: 'berpatroli sore' },
  { name: 'Nanda', role: 'student', task: 'pulang dari kampus' },
  { name: 'Kian', role: 'worker', task: 'menyebrang jalan' },
  { name: 'Siska', role: 'vendor', task: 'buka kios' },
  { name: 'Yoga', role: 'courier', task: 'antar dokumen' },
  { name: 'Caca', role: 'student', task: 'menuju perpustakaan' },
  { name: 'Surya', role: 'guard', task: 'mengawasi persimpangan' },
  { name: 'Meli', role: 'worker', task: 'menyeberang ke kantor' },
  { name: 'Taufik', role: 'mechanic', task: 'menuju bengkel' },
  { name: 'Sarah', role: 'vendor', task: 'memilih bahan' },
  { name: 'Rendi', role: 'courier', task: 'mencari pelanggan' },
  { name: 'Novi', role: 'student', task: 'jalan santai' },
  { name: 'Adi', role: 'guard', task: 'patroli trotoar' },
  { name: 'Bella', role: 'worker', task: 'pulang kerja' },
];
const ACTIVE_CITIZEN_COUNT = 12;

export class NpcSystem {
  readonly root = new THREE.Group();
  private readonly citizens: Citizen[] = [];

  constructor(
    scene: THREE.Scene,
    private readonly characterTemplate: THREE.Object3D,
    private readonly animations: THREE.AnimationClip[],
    routes: THREE.Vector3[][],
    spawn: THREE.Vector3,
  ) {
    this.root.name = 'City residents';
    scene.add(this.root);
    const routeOrder = routes
      .map((route, index) => ({
        index,
        distance: Math.min(...route.map((point) => Math.hypot(point.x, point.z))),
      }))
      .sort((first, second) => first.distance - second.distance)
      .map(({ index }) => index);
    if (routeOrder.length === 0) return;
    const nearbyRouteCount = Math.min(20, routeOrder.length);
    const nearbyRoutes = routeOrder.slice(0, nearbyRouteCount);
    const outerRoutes = routeOrder.slice(nearbyRouteCount);
    CITIZENS.slice(0, ACTIVE_CITIZEN_COUNT).forEach((config, index) => {
      const routeIndex = index < nearbyRouteCount
        ? nearbyRoutes[index]
        : outerRoutes[Math.floor(
          ((index - nearbyRouteCount) * (outerRoutes.length - 1))
          / Math.max(CITIZENS.length - nearbyRouteCount - 1, 1),
        )] ?? routeOrder[index % routeOrder.length];
      const route = routes[routeIndex].map((point) => point.clone());
      const startWaypoint = route.reduce(
        (nearest, point, pointIndex) =>
          Math.hypot(point.x - spawn.x, point.z - spawn.z)
            < Math.hypot(route[nearest].x - spawn.x, route[nearest].z - spawn.z)
            ? pointIndex
            : nearest,
        0,
      );
      const root = new THREE.Group();
      const model = cloneRig(this.characterTemplate);
      this.fitCharacter(model, 1.72);
      this.tint(model, index);
      root.add(model);
      root.position.copy(route[startWaypoint]);
      root.rotation.y = Math.PI;
      this.root.add(root);

      const mixer = new THREE.AnimationMixer(model);
      const actions = new Map<string, THREE.AnimationAction>();
      this.animations.forEach((clip) => actions.set(clip.name.toLowerCase(), mixer.clipAction(clip)));
      const working = index % 4 === 0;
      const citizen: Citizen = {
        ...config,
        root,
        position: root.position,
        mixer,
        actions,
        currentAction: null,
        route,
        waypoint: (startWaypoint + 1) % route.length,
        waitTime: (index % 5) * 0.6,
        workTime: (index % 4) * 1.3,
        working,
      };
      this.citizens.push(citizen);
      this.play(citizen, working ? 'idle' : 'walk', 0);
    });
  }

  update(delta: number): void {
    for (const citizen of this.citizens) {
      citizen.mixer.update(delta);
      if (citizen.waitTime > 0) {
        citizen.waitTime -= delta;
        if (citizen.working) {
          citizen.workTime += delta;
          if (citizen.workTime > 5.2) {
            this.play(citizen, 'interact-right', 0.16);
            citizen.workTime = 0;
            citizen.waitTime = 2.2;
          } else if (citizen.workTime > 2.2) {
            this.play(citizen, 'idle', 0.2);
          }
        }
        continue;
      }

      const destination = citizen.route[citizen.waypoint];
      const dx = destination.x - citizen.position.x;
      const dz = destination.z - citizen.position.z;
      const distance = Math.hypot(dx, dz);
      if (distance < 0.8) {
        citizen.waypoint = (citizen.waypoint + 1) % citizen.route.length;
        citizen.waitTime = citizen.working ? 3.8 : 1.2 + ((citizen.waypoint + this.citizens.length) % 4) * 0.55;
        if (citizen.working) this.play(citizen, 'idle', 0.2);
        continue;
      }

      const step = Math.min(distance, delta * (1.05 + (citizen.waypoint % 3) * 0.18));
      citizen.position.x += (dx / distance) * step;
      citizen.position.z += (dz / distance) * step;
      citizen.position.y += (destination.y - citizen.position.y) * (step / distance);
      citizen.root.rotation.y = Math.atan2(dx, -dz);
      this.play(citizen, 'walk', 0.2);
    }
  }

  nearest(position: THREE.Vector3, maxDistance: number): Citizen | null {
    let nearest: Citizen | null = null;
    let bestDistance = maxDistance;
    for (const citizen of this.citizens) {
      const distance = Math.hypot(citizen.position.x - position.x, citizen.position.z - position.z);
      if (distance < bestDistance) {
        nearest = citizen;
        bestDistance = distance;
      }
    }
    return nearest;
  }

  interact(citizen: Citizen): NpcRole {
    this.play(citizen, 'emote-yes', 0.12);
    citizen.waitTime = Math.max(citizen.waitTime, 2.5);
    return citizen.role;
  }

  dispose(): void {
    for (const citizen of this.citizens) {
      citizen.mixer.stopAllAction();
      citizen.root.removeFromParent();
    }
    this.citizens.length = 0;
    this.root.removeFromParent();
  }

  private play(citizen: Citizen, name: string, fade: number): void {
    const action = citizen.actions.get(name)
      ?? [...citizen.actions.entries()].find(([clipName]) =>
        clipName.includes(name),
      )?.[1];
    if (!action || action === citizen.currentAction) return;
    citizen.currentAction?.fadeOut(fade);
    action.reset().fadeIn(fade).play();
    citizen.currentAction = action;
  }

  private fitCharacter(model: THREE.Object3D, targetHeight: number): void {
    model.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(model);
    const height = Math.max(bounds.getSize(new THREE.Vector3()).y, 0.01);
    model.scale.multiplyScalar(targetHeight / height);
    model.updateMatrixWorld(true);
    const fittedBounds = new THREE.Box3().setFromObject(model);
    model.position.y -= fittedBounds.min.y;
    model.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        object.castShadow = true;
        object.receiveShadow = true;
      }
    });
  }

  private tint(model: THREE.Object3D, index: number): void {
    const palette = [0xe8a267, 0x7d9bb2, 0x8eae84, 0xb48ba4, 0xe0c66f, 0x769ca2];
    model.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      object.material = materials.map((material) => {
        const clone = material.clone();
        if ('color' in clone && clone.color instanceof THREE.Color) {
          clone.color.multiply(new THREE.Color(palette[index % palette.length]));
        }
        return clone;
      });
    });
  }
}
