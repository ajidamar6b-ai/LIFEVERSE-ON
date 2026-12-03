import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { clone as cloneRig } from 'three/addons/utils/SkeletonUtils.js';
import { CityEnvironment, CITY_LIMIT } from './CityEnvironment';
import { loadCityMap } from './cityMap';
import { NpcSystem } from './NpcSystem';
import type { BuildingDoor, GameAssets, PlayerInput, PlayerStatus, PromptKind } from './gameTypes';
import { VehicleSystem } from './VehicleSystem';

export type { PlayerInput, PlayerStatus } from './gameTypes';

const CORE_ASSET_PATHS = {
  character: '/assets/lifeverse/glb/soldier.glb',
  chair: '/assets/lifeverse/glb/polyhaven/armchair.glb',
  sofa: '/assets/lifeverse/glb/polyhaven/sofa.glb',
  muscleCar: '/assets/lifeverse/glb/spectral-gt-rs.glb',
  apartmentFacade: '/assets/lifeverse/glb/polyhaven/urban-apartments-facade-lite.glb',
} as const;

const CORE_ASSET_FALLBACKS = {
  chair: '/assets/kenney/chair.glb',
  sofa: '/assets/kenney/loungeSofa.glb',
} as const;

const REALISTIC_ASSET_PATHS = {
  jacarandaTree: '/assets/lifeverse/glb/polyhaven/jacaranda-tree.glb',
  streetLamp: '/assets/lifeverse/glb/polyhaven/street-lamp.glb',
  weapon: '/assets/lifeverse/glb/polyhaven/service-pistol.glb',
} as const;

const TEXTURE_ASSETS = {
  asphalt: 'asphalt_03',
  pavement: 'concrete_pavement',
  grass: 'grass_ground',
} as const;

const SKY_PATH = '/assets/polyhaven/kloofendal_48d_partly_cloudy_puresky_1k.hdr';

export class GameScene {
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(62, 1, 0.1, 1500);
  private readonly renderer: THREE.WebGLRenderer;
  private readonly clock = new THREE.Clock();
  private readonly player = new THREE.Group();
  private readonly playerPosition = new THREE.Vector3(9, 0, 17);
  private readonly trainingRange = new THREE.Group();
  private readonly shotRaycaster = new THREE.Raycaster();
  private readonly aimCenter = new THREE.Vector2();
  private readonly cameraTarget = new THREE.Vector3();
  private readonly cameraPosition = new THREE.Vector3();
  private readonly keys = new Set<string>();
  private readonly sunLight = new THREE.DirectionalLight('#fff0ce', 2.8);
  private readonly input: PlayerInput;
  private readonly onStatus: (status: PlayerStatus) => void;
  private readonly resizeObserver: ResizeObserver;
  private worldElapsed = 0;
  private rain: THREE.Points | null = null;
  private audioContext: AudioContext | null = null;
  private engineOscillator: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private animationFrame = 0;
  private city: CityEnvironment | null = null;
  private npcs: NpcSystem | null = null;
  private vehicles: VehicleSystem | null = null;
  private playerMixer: THREE.AnimationMixer | null = null;
  private weapon: THREE.Object3D | null = null;
  private weaponReady = false;
  private readonly playerActions = new Map<string, THREE.AnimationAction>();
  private activePlayerAction: THREE.AnimationAction | null = null;
  private statusElapsed = 1;
  private skyTexture: THREE.Texture | null = null;
  private readonly loadedTextures = new Set<THREE.Texture>();
  private readonly maxRenderPixelRatio: number;
  private renderPixelRatio: number;
  private renderSampleElapsed = 0;
  private renderSampleDelta = 0;
  private renderSampleFrames = 0;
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
  private cameraYawOffset = 0;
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
    this.scene.background = new THREE.Color('#a9d8d0');
    this.scene.fog = new THREE.Fog('#b9cbc8', 320, 1080);
    this.camera.position.set(0, 4, 10);
    this.cameraTarget.set(0, 1.4, 0);

    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    this.maxRenderPixelRatio = Math.min(window.devicePixelRatio, 0.9);
    this.renderPixelRatio = Math.min(this.maxRenderPixelRatio, 0.75);
    this.renderer.setPixelRatio(this.renderPixelRatio);
    this.renderer.shadowMap.enabled = false;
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
    this.engineOscillator?.stop();
    void this.audioContext?.close();
    this.playerMixer?.stopAllAction();
    this.scene.environment = null;
    this.scene.background = null;
    this.loadedTextures.forEach((texture) => texture.dispose());
    this.loadedTextures.clear();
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
      this.input.aim = false;
      this.input.fire = false;
    }
  }

  toggleNearestVehicleDoor(): void {
    if (this.indoors || this.vehicles?.isDriving) return;
    const vehicle = this.vehicles?.nearestInteractable(this.playerPosition, 5.4);
    if (vehicle) this.vehicles?.toggleDoor(vehicle);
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
    if (event.code === 'KeyQ') {
      this.input.aim = true;
      return;
    }
    if (event.code === 'KeyF' && !event.repeat) {
      this.input.fire = true;
      return;
    }
    if (event.code === 'KeyH' && !event.repeat) {
      this.playHorn();
      return;
    }
    if (event.code === 'KeyG' && !event.repeat) {
      this.toggleNearestVehicleDoor();
      return;
    }
    if (event.code === 'KeyR' && !event.repeat) {
      this.toggleRain();
      return;
    }
    this.keys.add(event.code);
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) {
      event.preventDefault();
    }
  };

  private readonly onKeyUp = (event: KeyboardEvent): void => {
    this.keys.delete(event.code);
    if (event.code === 'KeyQ') this.input.aim = false;
  };

  private readonly onBlur = (): void => {
    this.keys.clear();
    this.input.x = 0;
    this.input.z = 0;
    this.input.running = false;
    this.input.jump = false;
    this.input.brake = false;
    this.input.interact = false;
    this.input.aim = false;
    this.input.fire = false;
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
    if (this.vehicles?.isDriving) this.cameraYawOffset -= movementX * 0.004;
    else this.yaw -= movementX * 0.004;
    this.pitch = THREE.MathUtils.clamp(this.pitch + movementY * 0.003, -0.22, 0.72);
  };

  private readonly onPointerUp = (): void => {
    this.dragging = false;
  };

  private ensureAudio(): AudioContext {
    if (!this.audioContext) this.audioContext = new AudioContext();
    if (this.audioContext.state === 'suspended') void this.audioContext.resume();
    return this.audioContext;
  }

  private playHorn(): void {
    const context = this.ensureAudio();
    const gain = context.createGain();
    const low = context.createOscillator();
    const high = context.createOscillator();
    low.type = 'square';
    high.type = 'square';
    low.frequency.value = 220;
    high.frequency.value = 277;
    gain.gain.setValueAtTime(0.0001, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.09, context.currentTime + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 0.38);
    low.connect(gain);
    high.connect(gain);
    gain.connect(context.destination);
    low.start();
    high.start();
    low.stop(context.currentTime + 0.4);
    high.stop(context.currentTime + 0.4);
  }

  private toggleRain(): void {
    if (this.rain) {
      this.scene.remove(this.rain);
      this.rain.geometry.dispose();
      const material = this.rain.material;
      if (material instanceof THREE.Material) material.dispose();
      this.rain = null;
      this.scene.fog = new THREE.Fog('#b9cbc8', 320, 1080);
      return;
    }
    const positions: number[] = [];
    for (let index = 0; index < 2200; index += 1) {
      positions.push(
        (Math.random() - 0.5) * 260,
        Math.random() * 90,
        (Math.random() - 0.5) * 260,
      );
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    const material = new THREE.PointsMaterial({
      color: '#c9dddc',
      size: 0.14,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    this.rain = new THREE.Points(geometry, material);
    this.scene.add(this.rain);
    this.scene.fog = new THREE.FogExp2('#9daead', 0.0022);
  }

  private updateRain(): void {
    if (!this.rain) return;
    const positions = this.rain.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let index = 0; index < positions.count; index += 1) {
      let y = positions.getY(index) - 0.62;
      let z = positions.getZ(index) - 0.08;
      if (y < 0) y = 90;
      if (z < -130) z = 130;
      positions.setY(index, y);
      positions.setZ(index, z);
    }
    positions.needsUpdate = true;
    this.rain.position.set(this.playerPosition.x, 0, this.playerPosition.z);
  }

  private addSkyAndLighting(): void {
    this.scene.add(new THREE.HemisphereLight('#e4fff5', '#63705a', 2.1));
    this.sunLight.castShadow = false;
    this.sunLight.shadow.camera.left = -72;
    this.sunLight.shadow.camera.right = 72;
    this.sunLight.shadow.camera.top = 72;
    this.sunLight.shadow.camera.bottom = -72;
    this.sunLight.position.set(115, 165, 90);
    this.scene.add(this.sunLight, this.sunLight.target);
  }

  private async loadAssets(): Promise<void> {
    const loader = new GLTFLoader();
    try {
      const textureLoader = new THREE.TextureLoader();
      const anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
      const loadTexture = async (path: string, color = false): Promise<THREE.Texture> => {
        const texture = await textureLoader.loadAsync(path);
        texture.anisotropy = anisotropy;
        if (color) texture.colorSpace = THREE.SRGBColorSpace;
        this.loadedTextures.add(texture);
        return texture;
      };
      const loadPbr = async (asset: string) => {
        const path = `/assets/polyhaven/${asset}`;
        const [color, normal, roughness] = await Promise.all([
          loadTexture(`${path}_diff_1k.jpg`, true),
          loadTexture(`${path}_nor_gl_1k.jpg`),
          loadTexture(`${path}_arm_1k.jpg`),
        ]);
        return { color, normal, roughness };
      };
      const loadSky = new RGBELoader().loadAsync(SKY_PATH).then((texture) => {
        texture.mapping = THREE.EquirectangularReflectionMapping;
        this.loadedTextures.add(texture);
        return texture;
      });
      const [entries, sky, asphalt, pavement, grass, cityMap] = await Promise.all([
        Promise.all(
          Object.entries(CORE_ASSET_PATHS).map(async ([name, path]) => {
            try {
              const gltf = await loader.loadAsync(path);
              if (name === 'muscleCar') gltf.scene.userData.forwardAxisX = true;
              return [name, gltf] as const;
            } catch (error) {
              const fallbackPath = name === 'chair'
                ? CORE_ASSET_FALLBACKS.chair
                : name === 'sofa'
                  ? CORE_ASSET_FALLBACKS.sofa
                    : null;
              if (!fallbackPath) throw error;
              console.warn(`LIFEVERSE asset fallback selected for ${name} (${path}).`, error);
              return [name, await loader.loadAsync(fallbackPath)] as const;
            }
          }),
        ),
        loadSky,
        loadPbr(TEXTURE_ASSETS.asphalt),
        loadPbr(TEXTURE_ASSETS.pavement),
        loadPbr(TEXTURE_ASSETS.grass),
        loadCityMap(),
      ]);
      if (this.disposed) {
        this.loadedTextures.forEach((texture) => texture.dispose());
        this.loadedTextures.clear();
        return;
      }
      const gltfs = new Map(entries);
      const character = gltfs.get('character');
      const chair = gltfs.get('chair');
      const sofa = gltfs.get('sofa');
      const muscleCar = gltfs.get('muscleCar');
      const apartmentFacade = gltfs.get('apartmentFacade');
      if (!character || !chair || !sofa || !muscleCar || !apartmentFacade) {
        throw new Error('One or more bundled LIFEVERSE models could not be loaded.');
      }

      const assets: GameAssets = {
        character: character.scene,
        characterAnimations: character.animations,
        glbModels: {
          muscleCar: muscleCar.scene,
          apartmentFacade: apartmentFacade.scene,
        },
        cityMap,
        sky,
        asphalt,
        pavement,
        grass,
        chair: chair.scene,
        sofa: sofa.scene,
      };
      this.skyTexture = sky;
      this.scene.background = sky;
      this.scene.environment = null;
      this.city = new CityEnvironment(this.scene, assets);
      this.city.build();
      this.playerPosition.copy(this.city.spawn);
      this.playerPosition.y = this.city.surfaceHeightAt(this.playerPosition.x, this.playerPosition.z);
      this.npcs = new NpcSystem(
        this.scene,
        assets.character,
        assets.characterAnimations,
        this.city.pedestrianRoutes,
        this.city.spawn,
      );
      this.vehicles = new VehicleSystem(this.scene, assets, this.city);
      this.addPlayerModel(assets.character, assets.characterAnimations);
      this.createTrainingRange();
      await this.loadOptionalAssets(loader, assets);
      if (this.disposed) return;
      await this.prepareRenderer();
      if (this.disposed) return;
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

  private async loadOptionalAssets(loader: GLTFLoader, assets: GameAssets): Promise<void> {
    const paths = REALISTIC_ASSET_PATHS;
    const entries = await Promise.all(
      Object.entries(paths).map(async ([name, path]) => {
        try {
          return [name, await loader.loadAsync(path)] as const;
        } catch (error) {
          console.warn(`LIFEVERSE optional asset could not load: ${name} (${path})`, error);
          return [name, null] as const;
        }
      }),
    );
    if (this.disposed) return;
    for (const [name, gltf] of entries) {
      if (gltf) assets.glbModels[name] = gltf.scene;
    }

    this.city?.addGlbLandmarks();
    this.city?.addRealisticAssets({
      tree: assets.glbModels.jacarandaTree,
      streetLamp: assets.glbModels.streetLamp,
    });
    const weapon = assets.glbModels.weapon;
    if (weapon) this.addWeapon(weapon);
  }

  private async prepareRenderer(): Promise<void> {
    this.updateCamera(1);
    await this.renderer.compileAsync(this.scene, this.camera);
    if (!this.disposed) this.renderer.render(this.scene, this.camera);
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

  private addWeapon(template: THREE.Object3D): void {
    const model = template.clone(true);
    model.name = 'CC0 service pistol';
    model.scale.setScalar(0.7);
    model.rotation.y = Math.PI / 2;
    model.position.set(0.34, 1.05, 0.2);
    model.traverse((object) => {
      if (object instanceof THREE.Mesh) object.castShadow = true;
    });
    model.visible = false;
    this.player.add(model);
    this.weapon = model;
    this.weaponReady = true;
    this.emitStatus(true);
  }

  private createTrainingRange(): void {
    this.trainingRange.name = 'Object-only training targets';
    const baseMaterial = new THREE.MeshStandardMaterial({ color: '#424846', roughness: 0.78 });
    const colors = ['#d44e3f', '#ede8d6', '#d44e3f', '#e7bf61'];
    const targets = [-25, -40, -55, -70];
    for (const z of targets) {
      const target = new THREE.Group();
      target.name = 'training-target';
      target.position.set(9.4, 0, z);
      target.rotation.y = -Math.PI / 2;
      target.userData.respawnIn = 0;
      const stand = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.45, 0.12), baseMaterial);
      stand.position.set(0, 0.72, 0);
      target.add(stand);
      const board = new THREE.Group();
      board.position.y = 1.62;
      board.rotation.y = Math.PI / 2;
      colors.forEach((color, index) => {
        const disc = new THREE.Mesh(
          new THREE.CircleGeometry(0.72 - index * 0.16, 32),
          new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }),
        );
        disc.position.z = index * 0.006;
        board.add(disc);
      });
      target.add(board);
      this.trainingRange.add(target);
    }
    this.scene.add(this.trainingRange);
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
    this.worldElapsed += delta;
    if (!this.paused && this.assetsReady) {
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
      this.city?.updateGlbLife(delta, this.worldElapsed);
      this.updateRain();
      this.statusElapsed += delta;
      if (this.statusElapsed >= 0.12) {
        this.statusElapsed = 0;
        this.refreshPrompt();
        this.emitStatus();
      }
      this.updateAdaptiveResolution(delta);
    }
    if (!this.paused && this.assetsReady) this.renderer.render(this.scene, this.camera);
    this.animationFrame = requestAnimationFrame(this.animate);
  };

  private updateAdaptiveResolution(delta: number): void {
    this.renderSampleElapsed += delta;
    this.renderSampleDelta += delta;
    this.renderSampleFrames += 1;
    if (this.renderSampleElapsed < 2) return;

    const averageFrameTime = this.renderSampleDelta / this.renderSampleFrames;
    const minimumPixelRatio = Math.min(this.maxRenderPixelRatio, 0.55);
    const nextPixelRatio = averageFrameTime > 0.022
      ? Math.max(minimumPixelRatio, this.renderPixelRatio - 0.08)
      : averageFrameTime < 0.0175
        ? Math.min(this.maxRenderPixelRatio, this.renderPixelRatio + 0.04)
        : this.renderPixelRatio;
    this.renderSampleElapsed = 0;
    this.renderSampleDelta = 0;
    this.renderSampleFrames = 0;

    if (Math.abs(nextPixelRatio - this.renderPixelRatio) < 0.01) return;
    this.renderPixelRatio = nextPixelRatio;
    this.renderer.setPixelRatio(nextPixelRatio);
    this.resize();
  }

  private updatePlayer(delta: number): void {
    this.input.aim = this.input.aim
      && this.weaponReady
      && !this.indoors
      && !(this.vehicles?.isDriving ?? false);
    if (this.weapon) this.weapon.visible = this.input.aim;
    if (this.input.fire) {
      this.input.fire = false;
      this.shootAtTrainingTarget();
    }
    this.updateTrainingTargets(delta);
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

    if (this.grounded && !this.indoors) {
      this.playerPosition.y = this.city?.surfaceHeightAt(
        this.playerPosition.x,
        this.playerPosition.z,
        this.playerPosition.y,
      ) ?? 0;
    }
    if ((this.input.jump || this.keys.has('Space')) && this.grounded) {
      this.verticalVelocity = 7.1;
      this.grounded = false;
    }
    this.input.jump = false;
    if (!this.grounded) {
      this.verticalVelocity -= 20 * delta;
      this.playerPosition.y += this.verticalVelocity * delta;
      const floorHeight = this.indoors
        ? 0
        : this.city?.surfaceHeightAt(
          this.playerPosition.x,
          this.playerPosition.z,
          this.playerPosition.y,
        ) ?? 0;
      if (this.playerPosition.y <= floorHeight) {
        this.playerPosition.y = floorHeight;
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
        Math.atan2(moveX, moveZ) + Math.PI,
        Math.min(delta * 12, 1),
      );
      this.playPlayerAnimation(running ? 'sprint' : 'walk', 0.18);
    } else {
      this.playPlayerAnimation('idle', 0.24);
    }
    this.city?.updateBuildingStreaming(this.playerPosition);
    this.player.position.copy(this.playerPosition);
  }

  private shootAtTrainingTarget(): void {
    if (!this.weaponReady || !this.input.aim || this.indoors || this.vehicles?.isDriving) return;
    this.shotRaycaster.setFromCamera(this.aimCenter, this.camera);
    this.shotRaycaster.far = 90;
    const hit = this.shotRaycaster.intersectObject(this.trainingRange, true)[0];
    if (!hit) return;
    let target: THREE.Object3D = hit.object;
    while (target.parent && target.parent !== this.trainingRange) target = target.parent;
    if (target.parent !== this.trainingRange) return;
    target.visible = false;
    target.userData.respawnIn = 1.8;
  }

  private updateTrainingTargets(delta: number): void {
    for (const target of this.trainingRange.children) {
      if (typeof target.userData.respawnIn !== 'number' || target.userData.respawnIn <= 0) continue;
      target.userData.respawnIn -= delta;
      if (target.userData.respawnIn <= 0) target.visible = true;
    }
  }

  private updateVehicle(delta: number): void {
    if (!this.engineOscillator) {
      const context = this.ensureAudio();
      this.engineGain = context.createGain();
      this.engineOscillator = context.createOscillator();
      this.engineOscillator.type = 'sawtooth';
      this.engineOscillator.frequency.value = 45;
      this.engineGain.gain.value = 0.0001;
      this.engineOscillator.connect(this.engineGain);
      this.engineGain.connect(context.destination);
      this.engineOscillator.start();
    }
    let steer = this.input.x;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) steer += 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) steer -= 1;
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
      (x, z) => !this.collides(x, z, this.vehicles?.playerCarPosition?.y ?? 0),
    );
    const position = this.vehicles?.playerCarPosition;
    if (position) {
      this.playerPosition.copy(position);
      this.city?.updateBuildingStreaming(position);
    }
    const speed = Math.abs(this.vehicles?.playerSpeed ?? 0);
    this.moving = speed > 0.1;
    if (this.audioContext && this.engineOscillator && this.engineGain) {
      this.engineOscillator.frequency.setTargetAtTime(46 + speed * 7.5, this.audioContext.currentTime, 0.08);
      this.engineGain.gain.setTargetAtTime(speed > 0.1 ? 0.018 : 0.008, this.audioContext.currentTime, 0.12);
    }
    this.running = false;
  }

  private moveWithCollision(moveX: number, moveZ: number): void {
    const nextX = this.playerPosition.x + moveX;
    const nextZ = this.playerPosition.z + moveZ;
    if (this.indoors) {
      this.playerPosition.x = THREE.MathUtils.clamp(nextX, -5.8, 5.8);
      this.playerPosition.z = THREE.MathUtils.clamp(nextZ, -5.8, 5.8);
      return;
    }
    const nextXHeight = this.indoors
      ? this.playerPosition.y
      : this.city?.surfaceHeightAt(nextX, this.playerPosition.z, this.playerPosition.y) ?? 0;
    if (Math.abs(nextX) < CITY_LIMIT && !this.collides(nextX, this.playerPosition.z, nextXHeight)) {
      this.playerPosition.x = nextX;
      if (this.grounded) this.playerPosition.y = nextXHeight;
    }
    const nextZHeight = this.indoors
      ? this.playerPosition.y
      : this.city?.surfaceHeightAt(this.playerPosition.x, nextZ, this.playerPosition.y) ?? 0;
    if (Math.abs(nextZ) < CITY_LIMIT && !this.collides(this.playerPosition.x, nextZ, nextZHeight)) {
      this.playerPosition.z = nextZ;
      if (this.grounded) this.playerPosition.y = nextZHeight;
    }
  }

  private collides(x: number, z: number, feetHeight = this.city?.surfaceHeightAt(x, z) ?? 0): boolean {
    if (!this.city) return false;
    return this.city.isBuildingCollision(x, feetHeight + 0.8, z);
  }

  private updateCamera(delta: number): void {
    const driving = this.vehicles?.isDriving ?? false;
    const carYaw = this.vehicles?.playerCarYaw;
    const cameraYaw = driving && carYaw !== null && carYaw !== undefined
      ? carYaw + Math.PI + this.cameraYawOffset
      : this.yaw;
    const distance = this.indoors ? 3.7 : driving ? 8.5 : this.input.aim ? 2.8 : 6.4;
    const horizontal = Math.cos(this.pitch) * distance;
    this.cameraPosition.set(
      this.playerPosition.x + Math.sin(cameraYaw) * horizontal,
      this.playerPosition.y + (driving ? 3 : 2.1) + Math.sin(this.pitch) * distance,
      this.playerPosition.z + Math.cos(cameraYaw) * horizontal,
    );
    this.camera.position.lerp(this.cameraPosition, Math.min(delta * 7, 1));
    this.cameraTarget.set(
      this.playerPosition.x,
      this.playerPosition.y + (driving ? 1.1 : 1.15),
      this.playerPosition.z,
    );
    this.camera.lookAt(this.cameraTarget);
    if (!this.indoors) {
      this.sunLight.position.set(
        this.playerPosition.x + 115,
        this.playerPosition.y + 165,
        this.playerPosition.z + 90,
      );
      this.sunLight.target.position.set(this.playerPosition.x, 0, this.playerPosition.z);
    }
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
      speed: this.vehicles?.playerSpeed ?? 0,
      position: { x: location.x, z: location.z },
      prompt: this.prompt,
      promptName: this.promptName,
      dialogueRole: this.dialogueRole,
      dialogueName: this.dialogueName,
      buildingName: this.activeBuilding,
      assetError: this.assetError,
      assetLoading: !this.assetsReady && !this.assetError,
      weaponReady: this.weaponReady,
      aiming: this.input.aim && this.weaponReady,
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
      const exitYaw = this.vehicles.playerCarYaw;
      const position = this.vehicles.exit();
      if (position) {
        this.playerPosition.copy(position);
        this.player.visible = true;
        if (exitYaw !== null) this.yaw = exitYaw;
        this.cameraYawOffset = 0;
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
        this.input.x = 0;
        this.input.z = 0;
        this.input.running = false;
        this.input.brake = false;
        this.input.aim = false;
        this.input.fire = false;
        this.yaw = this.vehicles?.playerCarYaw ?? this.yaw;
        this.cameraYawOffset = 0;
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
    this.trainingRange.visible = false;
    if (this.npcs) this.npcs.root.visible = false;
    if (this.vehicles) this.vehicles.root.visible = false;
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
    this.trainingRange.visible = true;
    if (this.npcs) this.npcs.root.visible = true;
    if (this.vehicles) this.vehicles.root.visible = true;
    this.scene.background = this.skyTexture ?? new THREE.Color('#a9d8d0');
    this.scene.fog = new THREE.Fog('#b9cbc8', 320, 1080);
    this.playerPosition.copy(this.returnPosition);
    this.player.position.copy(this.playerPosition);
    this.prompt = null;
    this.promptName = null;
  }

  private playPlayerAnimation(name: string, fade: number): void {
    const normalizedName = name === 'sprint' ? 'run' : name;
    const exact = this.playerActions.get(normalizedName);
    const next = exact
      ?? [...this.playerActions.entries()].find(([clipName]) =>
        clipName.includes(normalizedName) || clipName.includes(name),
      )?.[1]
      ?? [...this.playerActions.entries()].find(([clipName]) =>
        clipName.includes('idle') || clipName.includes('walk'),
      )?.[1];
    if (!next || next === this.activePlayerAction) return;
    this.activePlayerAction?.fadeOut(fade);
    next.reset().fadeIn(fade).play();
    this.activePlayerAction = next;
  }
}
