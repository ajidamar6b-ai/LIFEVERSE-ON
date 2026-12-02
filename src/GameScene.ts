import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneRig } from 'three/addons/utils/SkeletonUtils.js';
import { CityEnvironment, CITY_LIMIT } from './CityEnvironment';
import { NpcSystem } from './NpcSystem';
import type { BuildingDoor, GameAssets, PlayerInput, PlayerStatus, PromptKind } from './gameTypes';
import { VehicleSystem } from './VehicleSystem';

export type { PlayerInput, PlayerStatus } from './gameTypes';

const ASSET_PATHS = {
  character: '/assets/kenney/character-a.glb',
  buildingA: '/assets/kenney/building-a.glb',
  buildingC: '/assets/kenney/building-c.glb',
  palmTree: '/assets/kenney/tree-palm.glb',
  oakTree: '/assets/kenney/tree-oak.glb',
  sedan: '/assets/kenney/sedan.glb',
  taxi: '/assets/kenney/taxi.glb',
  chair: '/assets/kenney/chair.glb',
  sofa: '/assets/kenney/loungeSofa.glb',
} as const;

export class GameScene {
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(62, 1, 0.1, 520);
  private readonly renderer: THREE.WebGLRenderer;
  private readonly clock = new THREE.Clock();
  private readonly player = new THREE.Group();
  private readonly playerPosition = new THREE.Vector3(0, 0, 8);
  private readonly cameraTarget = new THREE.Vector3();
  private readonly cameraPosition = new THREE.Vector3();
  private readonly keys = new Set<string>();
  private readonly sky = new THREE.Group();
  private readonly clouds: THREE.Group[] = [];
  private readonly sunLight = new THREE.DirectionalLight('#fff0ce', 3.2);
  private readonly sun = new THREE.Mesh(
    new THREE.SphereGeometry(4.5, 24, 16),
    new THREE.MeshBasicMaterial({ color: '#fff0bd' }),
  );
  private readonly skyDay = new THREE.Color('#a9d8d0');
  private readonly skyDusk = new THREE.Color('#d39175');
  private readonly skyNight = new THREE.Color('#1a2c3b');
  private readonly input: PlayerInput;
  private readonly onStatus: (status: PlayerStatus) => void;
  private readonly resizeObserver: ResizeObserver;
  private animationFrame = 0;
  private city: CityEnvironment | null = null;
  private npcs: NpcSystem | null = null;
  private vehicles: VehicleSystem | null = null;
  private playerMixer: THREE.AnimationMixer | null = null;
  private readonly playerActions = new Map<string, THREE.AnimationAction>();
  private activePlayerAction: THREE.AnimationAction | null = null;
  private statusElapsed = 1;
  private skyTime = 0.9;
  private stamina = 100;
  private moving = false;
  private running = false;
  private verticalVelocity = 0;
  private grounded = true;
  private yaw = 0;
  private pitch = 0.12;
  private dragging = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private paused = true;
  private indoors = false;
  private assetsReady = false;
  private disposed = false;
  private assetError: string | null = null;
  private prompt: PromptKind | null = null;
  private promptName: string | null = null;
  private dialogueRole: PlayerStatus['dialogueRole'] = null;
  private dialogueName: string | null = null;
  private dialogueTime = 0;
  private activeBuilding: string | null = null;
  private returnPosition = new THREE.Vector3();

  constructor(
    private readonly host: HTMLElement,
    input: PlayerInput,
    onStatus: (status: PlayerStatus) => void,
  ) {
    this.input = input;
    this.onStatus = onStatus;
    this.scene.background = this.skyDay.clone();
    this.scene.fog = new THREE.Fog(this.skyDay, 95, 360);
    this.camera.position.set(0, 4, 10);
    this.cameraTarget.set(0, 1.4, 0);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.domElement.className = 'game-canvas';
    this.renderer.domElement.setAttribute('aria-label', 'Playable 3D city');
    this.renderer.domElement.addEventListener('pointerdown', this.onPointerDown);
    this.renderer.domElement.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    this.host.appendChild(this.renderer.domElement);

    this.player.name = 'Player';
    this.scene.add(this.player);
    this.addSkyAndLighting();
    this.resizeObserver = new ResizeObserver(this.resize);
    this.resizeObserver.observe(this.host);
    this.resize();
    this.animationFrame = requestAnimationFrame(this.animate);
    void this.loadAssets();
  }

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.animationFrame);
    this.resizeObserver.disconnect();
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    this.renderer.domElement.removeEventListener('pointerdown', this.onPointerDown);
    this.renderer.domElement.removeEventListener('pointermove', this.onPointerMove);
    this.npcs?.dispose();
    this.vehicles?.dispose();
    this.city?.dispose();
    this.playerMixer?.stopAllAction();
    this.renderer.dispose();
    this.scene.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      object.geometry.dispose();
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      materials.forEach((material) => material.dispose());
    });
    this.renderer.domElement.remove();
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) {
      this.keys.clear();
      this.input.x = 0;
      this.input.z = 0;
      this.input.running = false;
      this.input.jump = false;
      this.input.brake = false;
      this.input.interact = false;
    }
  }

  private readonly resize = (): void => {
    const width = this.host.clientWidth;
    const height = this.host.clientHeight;
    if (!width || !height) return;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
  };

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    if (event.code === 'KeyE') {
      if (!event.repeat) this.input.interact = true;
      return;
    }
    this.keys.add(event.code);
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) {
      event.preventDefault();
    }
  };

  private readonly onKeyUp = (event: KeyboardEvent): void => {
    this.keys.delete(event.code);
  };

  private readonly onBlur = (): void => {
    this.keys.clear();
    this.input.x = 0;
    this.input.z = 0;
    this.input.running = false;
    this.input.jump = false;
    this.input.brake = false;
    this.input.interact = false;
  };

  private readonly onPointerDown = (event: PointerEvent): void => {
    if (event.pointerType === 'mouse' || event.pointerType === 'touch' || event.pointerType === 'pen') {
      this.dragging = true;
      this.lastPointerX = event.clientX;
      this.lastPointerY = event.clientY;
      this.renderer.domElement.setPointerCapture(event.pointerId);
    }
  };

  private readonly onPointerMove = (event: PointerEvent): void => {
    if (!this.dragging) return;
    const movementX = event.pointerType === 'mouse' ? event.movementX : event.clientX - this.lastPointerX;
    const movementY = event.pointerType === 'mouse' ? event.movementY : event.clientY - this.lastPointerY;
    this.lastPointerX = event.clientX;
    this.lastPointerY = event.clientY;
    this.yaw -= movementX * 0.004;
    this.pitch = THREE.MathUtils.clamp(this.pitch + movementY * 0.003, -0.22, 0.72);
  };

  private readonly onPointerUp = (): void => {
    this.dragging = false;
  };

  private addSkyAndLighting(): void {
    this.scene.add(new THREE.HemisphereLight('#e4fff5', '#63705a', 2.1));
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.left = -68;
    this.sunLight.shadow.camera.right = 68;
    this.sunLight.shadow.camera.top = 68;
    this.sunLight.shadow.camera.bottom = -68;
    this.scene.add(this.sunLight);
    this.sun.position.set(55, 82, -96);
    this.sky.add(this.sun);

    const cloudMaterial = new THREE.MeshStandardMaterial({ color: '#f5f5ec', roughness: 1 });
    for (let index = 0; index < 9; index += 1) {
      const cloud = new THREE.Group();
      const baseX = ((index * 37) % 190) - 95;
      const baseZ = ((index * 61) % 180) - 90;
      for (let puff = 0; puff < 5; puff += 1) {
        const mesh = new THREE.Mesh(
          new THREE.SphereGeometry(2.6 + (puff % 3) * 0.45, 10, 8),
          cloudMaterial,
        );
        mesh.position.set(puff * 2.6 - 5, (puff % 2) * 1.2, (puff % 3) * 0.75);
        cloud.add(mesh);
      }
      cloud.position.set(baseX, 26 + (index % 4) * 5, baseZ);
      cloud.userData.speed = 0.7 + (index % 3) * 0.22;
      this.sky.add(cloud);
      this.clouds.push(cloud);
    }
    this.scene.add(this.sky);
  }

  private async loadAssets(): Promise<void> {
    const loader = new GLTFLoader();
    try {
      const entries = await Promise.all(
        Object.entries(ASSET_PATHS).map(async ([name, path]) => [name, await loader.loadAsync(path)] as const),
      );
      if (this.disposed) return;
      const gltfs = new Map(entries);
      const character = gltfs.get('character');
      const buildingA = gltfs.get('buildingA');
      const buildingC = gltfs.get('buildingC');
      const palmTree = gltfs.get('palmTree');
      const oakTree = gltfs.get('oakTree');
      const sedan = gltfs.get('sedan');
      const taxi = gltfs.get('taxi');
      const chair = gltfs.get('chair');
      const sofa = gltfs.get('sofa');
      if (!character || !buildingA || !buildingC || !palmTree || !oakTree || !sedan || !taxi || !chair || !sofa) {
        throw new Error('One or more bundled LIFEVERSE models could not be loaded.');
      }

      const assets: GameAssets = {
        character: character.scene,
        characterAnimations: character.animations,
        buildingA: buildingA.scene,
        buildingC: buildingC.scene,
        palmTree: palmTree.scene,
        oakTree: oakTree.scene,
        sedan: sedan.scene,
        taxi: taxi.scene,
        chair: chair.scene,
        sofa: sofa.scene,
      };
      this.city = new CityEnvironment(this.scene, assets);
      this.city.build();
      this.npcs = new NpcSystem(this.scene, assets.character, assets.characterAnimations, this.city.pedestrianRoutes);
      this.vehicles = new VehicleSystem(this.scene, assets, this.city);
      this.addPlayerModel(assets.character, assets.characterAnimations);
      this.assetsReady = true;
      this.emitStatus(true);
    } catch (error) {
      if (this.disposed) return;
      const detail = error instanceof Error ? error.message : String(error);
      this.assetError = detail;
      console.error('LIFEVERSE asset loading failed:', error);
      this.emitStatus(true);
    }
  }

  private addPlayerModel(template: THREE.Object3D, animations: THREE.AnimationClip[]): void {
    const model = cloneRig(template);
    this.fitCharacter(model, 1.76);
    this.player.add(model);
    this.playerMixer = new THREE.AnimationMixer(model);
    animations.forEach((clip) => this.playerActions.set(clip.name.toLowerCase(), this.playerMixer!.clipAction(clip)));
    this.player.position.copy(this.playerPosition);
    this.playPlayerAnimation('idle', 0);
  }

  private fitCharacter(model: THREE.Object3D, targetHeight: number): void {
    model.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(model);
    const height = Math.max(bounds.getSize(new THREE.Vector3()).y, 0.01);
    model.scale.multiplyScalar(targetHeight / height);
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

  private readonly animate = (): void => {
    if (this.disposed) return;
    const delta = Math.min(this.clock.getDelta(), 0.05);
    if (!this.paused && this.assetsReady) {
      if (!this.indoors) this.updateSky(delta);
      this.updatePlayer(delta);
      this.playerMixer?.update(delta);
      if (!this.indoors) {
        this.npcs?.update(delta);
      }
      this.updateCamera(delta);
      if (this.dialogueTime > 0) {
        this.dialogueTime -= delta;
        if (this.dialogueTime <= 0) this.dialogueRole = null;
      }
      this.statusElapsed += delta;
      if (this.statusElapsed >= 0.12) {
        this.statusElapsed = 0;
        this.emitStatus();
      }
    }
    this.renderer.render(this.scene, this.camera);
    this.animationFrame = requestAnimationFrame(this.animate);
  };

  private updateSky(delta: number): void {
    this.skyTime = (this.skyTime + delta * 0.0015) % (Math.PI * 2);
    const height = Math.sin(this.skyTime);
    this.sun.position.set(Math.cos(this.skyTime) * 125, height * 115, -70);
    this.sunLight.position.copy(this.sun.position);
    this.sunLight.intensity = 0.45 + Math.max(0, height) * 2.8;
    const skyTarget = height < 0.12
      ? this.skyNight.clone().lerp(this.skyDusk, THREE.MathUtils.clamp((height + 0.24) / 0.36, 0, 1))
      : this.skyDusk.clone().lerp(this.skyDay, THREE.MathUtils.clamp((height - 0.12) / 0.4, 0, 1));
    (this.scene.background as THREE.Color).lerp(skyTarget, delta * 0.12);
    if (this.scene.fog instanceof THREE.Fog) this.scene.fog.color.copy(this.scene.background as THREE.Color);
    for (const cloud of this.clouds) {
      cloud.position.x += delta * Number(cloud.userData.speed);
      if (cloud.position.x > 130) cloud.position.x = -130;
    }
  }

  private updatePlayer(delta: number): void {
    if (this.input.interact) {
      this.input.interact = false;
      this.activatePrompt();
    }
    if (this.vehicles?.isDriving) {
      this.updateVehicle(delta);
      return;
    }
    if (!this.indoors) {
      this.vehicles?.update(delta, { throttle: 0, brake: 0, steer: 0 }, (x, z) => !this.collides(x, z));
    }

    let inputX = this.input.x;
    let inputZ = this.input.z;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) inputX -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) inputX += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) inputZ -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) inputZ += 1;

    const magnitude = Math.hypot(inputX, inputZ);
    if (magnitude > 1) {
      inputX /= magnitude;
      inputZ /= magnitude;
    }
    const moving = magnitude > 0.08;
    const wantsRun = this.input.running || this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    const running = moving && wantsRun && this.stamina > 0;
    const speed = running ? 8.2 : 4.8;
    if (running) this.stamina = Math.max(0, this.stamina - delta * 17);
    else this.stamina = Math.min(100, this.stamina + delta * 11);
    this.moving = moving;
    this.running = running;

    if ((this.input.jump || this.keys.has('Space')) && this.grounded) {
      this.verticalVelocity = 7.1;
      this.grounded = false;
    }
    this.input.jump = false;
    if (!this.grounded) {
      this.verticalVelocity -= 20 * delta;
      this.playerPosition.y += this.verticalVelocity * delta;
      if (this.playerPosition.y <= 0) {
        this.playerPosition.y = 0;
        this.verticalVelocity = 0;
        this.grounded = true;
      }
    }

    if (moving) {
      const forwardX = -Math.sin(this.yaw);
      const forwardZ = -Math.cos(this.yaw);
      const rightX = Math.cos(this.yaw);
      const rightZ = -Math.sin(this.yaw);
      const moveX = (rightX * inputX + forwardX * -inputZ) * speed * delta;
      const moveZ = (rightZ * inputX + forwardZ * -inputZ) * speed * delta;
      this.moveWithCollision(moveX, moveZ);
      this.player.rotation.y = THREE.MathUtils.lerp(
        this.player.rotation.y,
        Math.atan2(moveX, moveZ),
        Math.min(delta * 12, 1),
      );
      this.playPlayerAnimation(running ? 'sprint' : 'walk', 0.18);
    } else {
      this.playPlayerAnimation('idle', 0.24);
    }
    this.player.position.copy(this.playerPosition);
    this.refreshPrompt();
  }

  private updateVehicle(delta: number): void {
    let steer = this.input.x;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) steer -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) steer += 1;
    const throttle = Math.max(
      this.input.running ? 1 : 0,
      this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0,
    );
    const brake = Math.max(
      this.input.brake ? 1 : 0,
      this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0,
    );
    this.vehicles?.update(
      delta,
      { throttle, brake, steer },
      (x, z) => !this.collides(x, z),
    );
    const position = this.vehicles?.playerCarPosition;
    if (position) this.playerPosition.copy(position);
    this.moving = Math.abs(this.vehicles?.playerSpeed ?? 0) > 0.1;
    this.running = false;
    this.refreshPrompt();
  }

  private moveWithCollision(moveX: number, moveZ: number): void {
    const nextX = this.playerPosition.x + moveX;
    const nextZ = this.playerPosition.z + moveZ;
    if (this.indoors) {
      this.playerPosition.x = THREE.MathUtils.clamp(nextX, -5.8, 5.8);
      this.playerPosition.z = THREE.MathUtils.clamp(nextZ, -5.8, 5.8);
      return;
    }
    if (Math.abs(nextX) < CITY_LIMIT && !this.collides(nextX, this.playerPosition.z)) {
      this.playerPosition.x = nextX;
    }
    if (Math.abs(nextZ) < CITY_LIMIT && !this.collides(this.playerPosition.x, nextZ)) {
      this.playerPosition.z = nextZ;
    }
  }

  private collides(x: number, z: number): boolean {
    if (!this.city) return false;
    return this.city.colliders.some((box) => box.containsPoint(new THREE.Vector3(x, 0.8, z)));
  }

  private updateCamera(delta: number): void {
    const driving = this.vehicles?.isDriving ?? false;
    const distance = this.indoors ? 3.7 : driving ? 8.5 : 6.4;
    const horizontal = Math.cos(this.pitch) * distance;
    this.cameraPosition.set(
      this.playerPosition.x + Math.sin(this.yaw) * horizontal,
      this.playerPosition.y + (driving ? 3 : 2.1) + Math.sin(this.pitch) * distance,
      this.playerPosition.z + Math.cos(this.yaw) * horizontal,
    );
    this.camera.position.lerp(this.cameraPosition, Math.min(delta * 7, 1));
    this.cameraTarget.set(
      this.playerPosition.x,
      this.playerPosition.y + (driving ? 1.1 : 1.15),
      this.playerPosition.z,
    );
    this.camera.lookAt(this.cameraTarget);
  }

  private refreshPrompt(): void {
    const position = this.vehicles?.isDriving ? this.vehicles.playerCarPosition : this.playerPosition;
    if (!position) return;
    this.prompt = null;
    this.promptName = null;
    if (this.indoors) {
      this.prompt = 'exitBuilding';
    } else if (this.vehicles?.isDriving) {
      this.prompt = 'exitVehicle';
    } else {
      const citizen = this.npcs?.nearest(position, 2.8) ?? null;
      const vehicle = this.vehicles?.nearestInteractable(position, 5.4) ?? null;
      const door = this.nearestDoor(position, 3.6);
      if (citizen) {
        this.prompt = 'npc';
        this.promptName = citizen.name;
      } else if (vehicle) {
        this.prompt = 'vehicle';
        this.promptName = vehicle.name;
      } else if (door) {
        this.prompt = 'building';
        this.promptName = door.name;
      }
    }
  }

  private emitStatus(force = false): void {
    if (!force && this.statusElapsed !== 0) return;
    const position = this.vehicles?.isDriving ? this.vehicles.playerCarPosition : this.playerPosition;
    const location = position ?? this.playerPosition;
    this.onStatus({
      stamina: Math.round(this.stamina),
      moving: this.moving,
      running: this.running,
      inVehicle: this.vehicles?.isDriving ?? false,
      position: { x: location.x, z: location.z },
      prompt: this.prompt,
      promptName: this.promptName,
      dialogueRole: this.dialogueRole,
      dialogueName: this.dialogueName,
      buildingName: this.activeBuilding,
      assetError: this.assetError,
      assetLoading: !this.assetsReady && !this.assetError,
    });
  }

  private nearestDoor(position: THREE.Vector3, maxDistance: number): BuildingDoor | null {
    if (!this.city) return null;
    let nearest: BuildingDoor | null = null;
    let bestDistance = maxDistance;
    for (const door of this.city.doors) {
      const distance = Math.hypot(door.position.x - position.x, door.position.z - position.z);
      if (distance < bestDistance) {
        nearest = door;
        bestDistance = distance;
      }
    }
    return nearest;
  }

  private activatePrompt(): void {
    if (this.indoors) {
      this.exitBuilding();
      return;
    }
    if (this.vehicles?.isDriving) {
      const position = this.vehicles.exit();
      if (position) {
        this.playerPosition.copy(position);
        this.player.visible = true;
      }
      return;
    }
    if (this.prompt === 'npc') {
      const citizen = this.npcs?.nearest(this.playerPosition, 2.8);
      if (citizen && this.npcs) {
        this.dialogueRole = this.npcs.interact(citizen);
        this.dialogueName = citizen.name;
        this.dialogueTime = 5;
      }
    } else if (this.prompt === 'vehicle') {
      const vehicle = this.vehicles?.nearestInteractable(this.playerPosition, 5.4);
      if (vehicle) {
        this.vehicles?.enter(vehicle);
        this.player.visible = false;
      }
    } else if (this.prompt === 'building') {
      const door = this.nearestDoor(this.playerPosition, 3.6);
      if (door) this.enterBuilding(door.name);
    }
  }

  private enterBuilding(name: string): void {
    if (!this.city) return;
    this.returnPosition.copy(this.playerPosition);
    this.activeBuilding = name;
    this.indoors = true;
    this.city.root.visible = false;
    this.city.interior.visible = true;
    if (this.npcs) this.npcs.root.visible = false;
    if (this.vehicles) this.vehicles.root.visible = false;
    this.sky.visible = false;
    this.scene.background = new THREE.Color('#d9c8a9');
    this.scene.fog = null;
    this.playerPosition.set(0, 0, 0);
    this.player.position.copy(this.playerPosition);
    this.yaw = 0;
    this.pitch = 0.05;
    this.prompt = 'exitBuilding';
  }

  private exitBuilding(): void {
    if (!this.city) return;
    this.indoors = false;
    this.activeBuilding = null;
    this.city.root.visible = true;
    this.city.interior.visible = false;
    if (this.npcs) this.npcs.root.visible = true;
    if (this.vehicles) this.vehicles.root.visible = true;
    this.sky.visible = true;
    this.scene.background = this.skyDay.clone();
    this.scene.fog = new THREE.Fog(this.skyDay, 95, 360);
    this.playerPosition.copy(this.returnPosition);
    this.player.position.copy(this.playerPosition);
    this.prompt = null;
    this.promptName = null;
  }

  private playPlayerAnimation(name: string, fade: number): void {
    const next = this.playerActions.get(name);
    if (!next || next === this.activePlayerAction) return;
    this.activePlayerAction?.fadeOut(fade);
    next.reset().fadeIn(fade).play();
    this.activePlayerAction = next;
  }
}
