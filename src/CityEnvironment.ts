import * as THREE from 'three';
import type { BuildingDoor, GameAssets } from './gameTypes';

export const CITY_LIMIT = 112;
const ROAD_LINES = [-90, -45, 0, 45, 90];
const ROAD_WIDTH = 12;

export class CityEnvironment {
  readonly root = new THREE.Group();
  readonly interior = new THREE.Group();
  readonly colliders: THREE.Box3[] = [];
  readonly doors: BuildingDoor[] = [];
  readonly pedestrianRoutes: THREE.Vector3[][] = [];
  private readonly scene: THREE.Scene;
  private readonly assets: GameAssets;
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

  dispose(): void {
    for (const group of [this.root, this.interior]) {
      group.traverse((object) => {
        if (!(object instanceof THREE.Mesh)) return;
        object.geometry.dispose();
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        materials.forEach((material) => material.dispose());
      });
      this.scene.remove(group);
    }
  }

  private buildGroundAndRoads(): void {
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(250, 250),
      new THREE.MeshStandardMaterial({ color: '#91a678', roughness: 1 }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.13;
    ground.receiveShadow = true;
    this.root.add(ground);

    for (const line of ROAD_LINES) {
      this.makeBox(ROAD_WIDTH, 0.08, 240, '#394241', line, -0.04, 0);
      this.makeBox(240, 0.08, ROAD_WIDTH, '#394241', 0, -0.035, line);
      for (const side of [-1, 1]) {
        this.makeBox(2.1, 0.035, 240, '#c6baa0', line + side * 7.1, 0.025, 0);
        this.makeBox(240, 0.035, 2.1, '#c6baa0', 0, 0.028, line + side * 7.1);
      }
    }

    const dashes: THREE.Matrix4[] = [];
    for (const line of ROAD_LINES) {
      for (let distance = -114; distance <= 114; distance += 12) {
        if (ROAD_LINES.some((roadLine) => Math.abs(distance - roadLine) < 7)) continue;
        dashes.push(new THREE.Matrix4().makeTranslation(line, 0.025, distance));
        dashes.push(new THREE.Matrix4().makeTranslation(distance, 0.025, line));
      }
    }
    const dashMesh = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.17, 0.025, 3.8),
      new THREE.MeshStandardMaterial({ color: '#e8d39b', roughness: 0.8 }),
      dashes.length,
    );
    dashes.forEach((matrix, index) => {
      const vertical = index % 2 === 0;
      if (!vertical) matrix.multiply(new THREE.Matrix4().makeRotationY(Math.PI / 2));
      dashMesh.setMatrixAt(index, matrix);
    });
    dashMesh.instanceMatrix.needsUpdate = true;
    this.root.add(dashMesh);

    this.buildCrosswalks();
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

  private buildCrosswalks(): void {
    const geometry = new THREE.BoxGeometry(4.5, 0.03, 0.42);
    const material = new THREE.MeshStandardMaterial({ color: '#ece5d1', roughness: 0.9 });
    const transforms: THREE.Matrix4[] = [];
    for (const z of ROAD_LINES) {
      for (const x of ROAD_LINES) {
        for (let index = 0; index < 6; index += 1) {
          const offset = (index - 2.5) * 0.78;
          for (const sign of [-1, 1]) {
            transforms.push(new THREE.Matrix4().makeTranslation(x + sign * 9.4, 0.03, z + offset));
            const rotation = new THREE.Matrix4()
              .makeRotationY(Math.PI / 2)
              .setPosition(x + offset, 0.03, z + sign * 9.4);
            transforms.push(rotation);
          }
        }
      }
    }
    const crosswalks = new THREE.InstancedMesh(geometry, material, transforms.length);
    transforms.forEach((matrix, index) => crosswalks.setMatrixAt(index, matrix));
    crosswalks.instanceMatrix.needsUpdate = true;
    this.root.add(crosswalks);
  }

  private buildBuildings(): void {
    const centers = [-67.5, -22.5, 22.5, 67.5];
    let buildingIndex = 0;
    for (const centerX of centers) {
      for (const centerZ of centers) {
        for (const sign of [-1, 1]) {
          const x = centerX + sign * 10.5;
          const z = centerZ - sign * 8.5;
          const name = this.buildingNames[buildingIndex % this.buildingNames.length];
          const template = buildingIndex % 3 === 0 ? this.assets.buildingC : this.assets.buildingA;
          const height = 8 + (buildingIndex % 4) * 1.25;
          const building = this.fitModel(template, height, x, z, sign < 0 ? 0 : Math.PI);
          building.name = name;
          this.root.add(building);

          const bounds = new THREE.Box3().setFromObject(building);
          const size = bounds.getSize(new THREE.Vector3());
          const halfX = Math.max(size.x / 2, 4.1);
          const halfZ = Math.max(size.z / 2, 4.1);
          this.colliders.push(new THREE.Box3(
            new THREE.Vector3(x - halfX - 0.5, 0, z - halfZ - 0.5),
            new THREE.Vector3(x + halfX + 0.5, height, z + halfZ + 0.5),
          ));
          const door = new THREE.Vector3(x + sign * (halfX + 1.5), 0, z);
          this.doors.push({ name, position: door });
          buildingIndex += 1;
        }
        this.pedestrianRoutes.push([
          new THREE.Vector3(centerX - 14, 0, centerZ - 14),
          new THREE.Vector3(centerX + 14, 0, centerZ - 14),
          new THREE.Vector3(centerX + 14, 0, centerZ + 14),
          new THREE.Vector3(centerX - 14, 0, centerZ + 14),
        ]);
      }
    }
  }

  private buildTrees(): void {
    for (const line of ROAD_LINES) {
      for (let distance = -78; distance <= 78; distance += 26) {
        if (Math.abs(distance) < 14) continue;
        for (const side of [-1, 1]) {
          this.root.add(this.fitModel(
            (distance / 26 + line / 45) % 2 === 0 ? this.assets.palmTree : this.assets.oakTree,
            (distance / 26) % 2 === 0 ? 7.2 : 5.8,
            line + side * 9.4,
            distance,
            0,
          ));
        }
      }
    }
  }

  private buildStreetProps(): void {
    const poleMaterial = new THREE.MeshStandardMaterial({ color: '#515953', roughness: 0.9 });
    const lampMaterial = new THREE.MeshStandardMaterial({
      color: '#fff0bd',
      emissive: '#ffcb68',
      emissiveIntensity: 0.3,
      roughness: 0.5,
    });
    for (const line of ROAD_LINES) {
      for (const distance of [-72, -36, 36, 72]) {
        for (const side of [-1, 1]) {
          const x = line + side * 8.8;
          const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 4.7, 8), poleMaterial);
          pole.position.set(x, 2.35, distance);
          pole.castShadow = true;
          this.root.add(pole);
          const arm = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.1, 0.12), poleMaterial);
          arm.position.set(x + side * 0.42, 4.65, distance);
          this.root.add(arm);
          const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.12, 0.28), lampMaterial);
          lamp.position.set(x + side * 0.85, 4.55, distance);
          this.root.add(lamp);
        }
      }
    }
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
      const signal = new THREE.Mesh(
        new THREE.SphereGeometry(0.12, 10, 8),
        new THREE.MeshStandardMaterial({ color: ['#db574c', '#d2ab56', '#71b987'][index], emissive: ['#db574c', '#d2ab56', '#71b987'][index], emissiveIntensity: 0.2 }),
      );
      signal.name = `traffic-signal-${['red', 'amber', 'green'][index]}`;
      signal.position.set(8.5, 4.57 - index * 0.37, 8.28);
      this.root.add(signal);
    }
  }

  private buildInterior(): void {
    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(15, 0.28, 15),
      new THREE.MeshStandardMaterial({ color: '#c4aa82', roughness: 0.92 }),
    );
    floor.position.y = -0.14;
    floor.receiveShadow = true;
    this.interior.add(floor);
    const wallMaterial = new THREE.MeshStandardMaterial({ color: '#e6d9bb', roughness: 0.95 });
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

  private placeFurniture(template: THREE.Object3D, x: number, z: number, height: number, yaw: number): void {
    const furniture = this.fitModel(template, height, x, z, yaw);
    this.interior.add(furniture);
  }

  private fitModel(template: THREE.Object3D, targetHeight: number, x: number, z: number, yaw: number): THREE.Object3D {
    const object = template.clone(true);
    object.updateMatrixWorld(true);
    const sourceBounds = new THREE.Box3().setFromObject(object);
    const sourceHeight = Math.max(sourceBounds.getSize(new THREE.Vector3()).y, 0.01);
    const scale = targetHeight / sourceHeight;
    object.scale.multiplyScalar(scale);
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

  private makeBox(width: number, height: number, depth: number, color: string, x: number, y: number, z: number): void {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(width, height, depth),
      new THREE.MeshStandardMaterial({ color, roughness: 0.9 }),
    );
    mesh.position.set(x, y, z);
    mesh.receiveShadow = true;
    this.root.add(mesh);
  }
}
