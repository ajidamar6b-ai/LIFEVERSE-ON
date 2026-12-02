import * as THREE from 'three';

export interface PlayerInput {
  x: number;
  z: number;
  running: boolean;
  jump: boolean;
}

export interface PlayerStatus {
  stamina: number;
  moving: boolean;
  running: boolean;
}

const CITY_LIMIT = 48;
const PLAYER_RADIUS = 0.42;

export class GameScene {
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(60, 1, 0.1, 180);
  private readonly renderer: THREE.WebGLRenderer;
  private readonly clock = new THREE.Clock();
  private readonly player = new THREE.Group();
  private readonly cameraTarget = new THREE.Vector3();
  private readonly cameraPosition = new THREE.Vector3();
  private readonly obstacles: THREE.Box3[] = [];
  private readonly keys = new Set<string>();
  private readonly input: PlayerInput;
  private readonly onStatus: (status: PlayerStatus) => void;
  private readonly resizeObserver: ResizeObserver;
  private animationFrame: number;
  private readonly limbs: THREE.Group[] = [];
  private readonly playerPosition = new THREE.Vector3(0, 0, 8);
  private yaw = 0;
  private pitch = 0.12;
  private verticalVelocity = 0;
  private stamina = 100;
  private grounded = true;
  private dragging = false;
  private walkTime = 0;
  private statusElapsed = 1;
  private paused = true;
  private disposed = false;

  constructor(
    private readonly host: HTMLElement,
    input: PlayerInput,
    onStatus: (status: PlayerStatus) => void,
  ) {
    this.input = input;
    this.onStatus = onStatus;
    this.scene.background = new THREE.Color('#a9d8d0');
    this.scene.fog = new THREE.Fog('#a9d8d0', 65, 155);
    this.camera.position.set(0, 4, 10);
    this.cameraTarget.set(0, 1.4, 0);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.7));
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
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    this.host.appendChild(this.renderer.domElement);

    this.addLighting();
    this.buildCity();
    this.buildPlayer();
    this.resizeObserver = new ResizeObserver(this.resize);
    this.resizeObserver.observe(this.host);
    this.resize();
    this.animationFrame = requestAnimationFrame(this.animate);
  }

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.animationFrame);
    this.resizeObserver.disconnect();
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    this.renderer.domElement.removeEventListener('pointerdown', this.onPointerDown);
    this.renderer.domElement.removeEventListener('pointermove', this.onPointerMove);
    this.renderer.dispose();
    this.scene.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        object.geometry.dispose();
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        materials.forEach((material) => material.dispose());
      }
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
    this.keys.add(event.code);
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) {
      event.preventDefault();
    }
  };

  private readonly onKeyUp = (event: KeyboardEvent): void => {
    this.keys.delete(event.code);
  };

  private readonly onPointerDown = (event: PointerEvent): void => {
    this.dragging = true;
    this.renderer.domElement.setPointerCapture(event.pointerId);
  };

  private readonly onPointerMove = (event: PointerEvent): void => {
    if (!this.dragging) return;
    this.yaw -= event.movementX * 0.004;
    this.pitch = THREE.MathUtils.clamp(this.pitch + event.movementY * 0.003, -0.22, 0.72);
  };

  private readonly onPointerUp = (): void => {
    this.dragging = false;
  };

  private addLighting(): void {
    this.scene.add(new THREE.HemisphereLight('#e4fff5', '#63705a', 2.1));
    const sun = new THREE.DirectionalLight('#fff0ce', 3.2);
    sun.position.set(-32, 48, 24);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -48;
    sun.shadow.camera.right = 48;
    sun.shadow.camera.top = 48;
    sun.shadow.camera.bottom = -48;
    this.scene.add(sun);
  }

  private buildCity(): void {
    const ground = this.makeMesh(
      new THREE.PlaneGeometry(130, 130),
      new THREE.MeshStandardMaterial({ color: '#91aa75', roughness: 1 }),
      0,
      -0.12,
      0,
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;

    this.makeBox(18, 0.08, 112, '#3c4544', 0, -0.04, 0, true);
    this.makeBox(112, 0.08, 18, '#3c4544', 0, -0.035, 0, true);
    this.makeBox(2.2, 0.02, 110, '#d6c9a5', -10.2, 0.015, 0, false);
    this.makeBox(2.2, 0.02, 110, '#d6c9a5', 10.2, 0.015, 0, false);
    this.makeBox(110, 0.02, 2.2, '#d6c9a5', 0, 0.02, -10.2, false);
    this.makeBox(110, 0.02, 2.2, '#d6c9a5', 0, 0.02, 10.2, false);

    for (let z = -51; z <= 51; z += 5) {
      this.makeBox(0.16, 0.025, 2.4, '#e8dbb5', 0, 0.02, z, false);
    }
    for (let x = -51; x <= 51; x += 5) {
      this.makeBox(2.4, 0.025, 0.16, '#e8dbb5', x, 0.025, 0, false);
    }
    for (const offset of [-8.1, 8.1]) {
      this.makeBox(0.18, 0.025, 110, '#f2e7c7', offset, 0.025, 0, false);
      this.makeBox(110, 0.025, 0.18, '#f2e7c7', 0, 0.03, offset, false);
    }

    const buildingPalette = ['#d7ad79', '#d2c8a9', '#aec1ae', '#c98c71', '#b6a4c1'];
    const shopSigns = ['WARUNG SENJA', 'KEDAI RASA', 'TOKO MAKMUR', 'KOPI PAGI', 'BENGKEL JAYA'];
    const signColors = ['#ef8b4b', '#4b8475', '#dbbd54', '#597a9a', '#ba6250'];
    const positions = [-34, -22, 22, 34];

    positions.forEach((z, index) => {
      [-1, 1].forEach((side) => {
        const width = 8.5 + (index % 2) * 1.2;
        const depth = 8.4;
        const height = 7 + ((index + (side > 0 ? 1 : 0)) % 3) * 2.3;
        const x = side * 18.5;
        const color = buildingPalette[(index + (side > 0 ? 1 : 0)) % buildingPalette.length];
        this.makeBuilding(x, z, width, depth, height, color, shopSigns[index], signColors[index]);
      });
    });

    this.addRoadsideProps();
    this.addStreetLights();
    this.addCityMarkers();
  }

  private addRoadsideProps(): void {
    for (const side of [-1, 1]) {
      for (const z of [-39, -15, 15, 39]) {
        const x = side * 12.5;
        this.makeBox(0.8, 0.62, 0.55, '#4b776c', x, 0.33, z, true);
        this.makeBox(0.76, 0.07, 0.52, '#d5a467', x, 0.67, z, false);
        this.makeBox(0.84, 0.08, 0.6, '#514237', x, 0.05, z, false);
        this.addTree(side * 13.7, z + 4);
      }
    }
    for (const x of [-39, -15, 15, 39]) {
      this.addTree(x, 13.5);
      this.addTree(x, -13.5);
    }
  }

  private addTree(x: number, z: number): void {
    this.makeCylinder(0.18, 0.25, 3.1, '#79563b', x, 1.55, z, true);
    const canopy = new THREE.Group();
    canopy.position.set(x, 3.7, z);
    const greens = ['#4f8053', '#5a8b5b', '#668f56'];
    for (let i = 0; i < 5; i += 1) {
      const leaf = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.8 + (i % 2) * 0.14, 1),
        new THREE.MeshStandardMaterial({ color: greens[i % greens.length], roughness: 0.92 }),
      );
      leaf.position.set(((i % 3) - 1) * 0.52, Math.floor(i / 3) * 0.5, (i - 2) * 0.16);
      leaf.castShadow = true;
      canopy.add(leaf);
    }
    this.scene.add(canopy);
  }

  private addStreetLights(): void {
    for (const z of [-42, -25, -5, 15, 35, 48]) {
      for (const side of [-1, 1]) {
        const x = side * 9.2;
        this.makeCylinder(0.075, 0.085, 4.2, '#4e5952', x, 2.1, z, true);
        this.makeBox(1.05, 0.09, 0.12, '#4e5952', x + side * 0.45, 4.16, z, true);
        this.makeBox(0.36, 0.11, 0.3, '#ffe2a0', x + side * 0.9, 4.08, z, false);
      }
    }
  }

  private addCityMarkers(): void {
    const sign = this.makeBox(4.4, 2.7, 0.22, '#356a60', -4.5, 1.55, -12.8, true);
    sign.material = new THREE.MeshStandardMaterial({ color: '#356a60', roughness: 0.82 });
    this.makeBox(0.12, 3.4, 0.14, '#67614a', -6.1, 1.7, -12.8, true);
    this.makeBox(0.12, 3.4, 0.14, '#67614a', -2.9, 1.7, -12.8, true);
    const board = this.makeTextBoard('DISTRIK SENJA', '#f4e3ba', '#356a60');
    board.position.set(-4.5, 1.55, -12.65);
    this.scene.add(board);

    const fountain = new THREE.Mesh(
      new THREE.CylinderGeometry(2.5, 2.7, 0.55, 24),
      new THREE.MeshStandardMaterial({ color: '#8d9f9a', roughness: 0.72 }),
    );
    fountain.position.set(21, 0.27, 0);
    fountain.receiveShadow = true;
    fountain.castShadow = true;
    this.scene.add(fountain);
    const water = new THREE.Mesh(
      new THREE.CylinderGeometry(2.15, 2.15, 0.12, 24),
      new THREE.MeshStandardMaterial({ color: '#7eb7ad', roughness: 0.28, metalness: 0.1 }),
    );
    water.position.set(21, 0.58, 0);
    this.scene.add(water);
  }

  private makeBuilding(
    x: number,
    z: number,
    width: number,
    depth: number,
    height: number,
    color: string,
    label: string,
    signColor: string,
  ): void {
    const frontX = x < 0 ? x + width / 2 : x - width / 2;
    this.makeBox(width, height, depth, color, x, height / 2, z, true);
    this.obstacles.push(new THREE.Box3(
      new THREE.Vector3(x - width / 2 - PLAYER_RADIUS, 0, z - depth / 2 - PLAYER_RADIUS),
      new THREE.Vector3(x + width / 2 + PLAYER_RADIUS, height, z + depth / 2 + PLAYER_RADIUS),
    ));

    const front = x < 0 ? 1 : -1;
    const awning = this.makeBox(0.8, 0.3, depth + 0.2, signColor, frontX + front * 0.55, 2.7, z, true);
    awning.rotation.z = front * -0.04;
    const sign = this.makeTextBoard(label, '#fff3d4', signColor);
    sign.rotation.y = x < 0 ? Math.PI / 2 : -Math.PI / 2;
    sign.position.set(frontX + front * 0.12, 3.5, z);
    this.scene.add(sign);

    for (const windowZ of [-depth * 0.28, depth * 0.28]) {
      this.makeBox(0.06, 1.05, 1.45, '#94b8b2', frontX + front * 0.06, 5.1, z + windowZ, false);
      this.makeBox(0.09, 0.08, 1.58, '#f1dfbd', frontX + front * 0.1, 5.65, z + windowZ, false);
      this.makeBox(0.09, 0.08, 1.58, '#f1dfbd', frontX + front * 0.1, 4.55, z + windowZ, false);
    }
    this.makeBox(width + 0.35, 0.28, depth + 0.35, '#9d7657', x, height + 0.14, z, true);
  }

  private makeTextBoard(text: string, foreground: string, background: string): THREE.Mesh {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 128;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas 2D context is unavailable for city signage.');
    context.fillStyle = background;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = foreground;
    context.font = '700 43px Arial, sans-serif';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(text, canvas.width / 2, canvas.height / 2, 480);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return new THREE.Mesh(
      new THREE.PlaneGeometry(3.2, 0.8),
      new THREE.MeshStandardMaterial({ map: texture, roughness: 0.9, side: THREE.DoubleSide }),
    );
  }

  private buildPlayer(): void {
    const skin = new THREE.MeshStandardMaterial({ color: '#bd8667', roughness: 0.88 });
    const shirt = new THREE.MeshStandardMaterial({ color: '#e57752', roughness: 0.92 });
    const trousers = new THREE.MeshStandardMaterial({ color: '#344e58', roughness: 0.95 });
    const shoes = new THREE.MeshStandardMaterial({ color: '#e6d9bd', roughness: 0.82 });

    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.72, 10), shirt);
    torso.position.y = 1.22;
    torso.castShadow = true;
    this.player.add(torso);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 12), skin);
    head.position.y = 1.82;
    head.castShadow = true;
    this.player.add(head);
    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.205, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.48),
      new THREE.MeshStandardMaterial({ color: '#302b28', roughness: 0.95 }),
    );
    hair.position.y = 1.89;
    hair.castShadow = true;
    this.player.add(hair);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.095, 0.14, 8), skin);
    neck.position.y = 1.66;
    neck.castShadow = true;
    this.player.add(neck);

    const armGeometry = new THREE.CylinderGeometry(0.085, 0.105, 0.52, 8);
    const legGeometry = new THREE.CylinderGeometry(0.115, 0.13, 0.55, 8);
    for (const side of [-1, 1]) {
      const arm = new THREE.Group();
      arm.position.set(side * 0.38, 1.44, 0);
      const upperArm = new THREE.Mesh(armGeometry, shirt);
      upperArm.position.y = -0.24;
      upperArm.castShadow = true;
      arm.add(upperArm);
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), skin);
      hand.position.y = -0.51;
      arm.add(hand);
      this.player.add(arm);
      this.limbs.push(arm);

      const leg = new THREE.Group();
      leg.position.set(side * 0.17, 0.84, 0);
      const trouserLeg = new THREE.Mesh(legGeometry, trousers);
      trouserLeg.position.y = -0.27;
      trouserLeg.castShadow = true;
      leg.add(trouserLeg);
      const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.34), shoes);
      shoe.position.set(0, -0.54, -0.08);
      shoe.castShadow = true;
      leg.add(shoe);
      this.player.add(leg);
      this.limbs.push(leg);
    }
    this.player.position.copy(this.playerPosition);
    this.player.traverse((object) => {
      if (object instanceof THREE.Mesh) object.castShadow = true;
    });
    this.scene.add(this.player);
  }

  private readonly animate = (): void => {
    if (this.disposed) return;
    const delta = Math.min(this.clock.getDelta(), 0.05);
    if (!this.paused) {
      this.updatePlayer(delta);
      this.updateCamera(delta);
    }
    this.renderer.render(this.scene, this.camera);
    this.animationFrame = requestAnimationFrame(this.animate);
  };

  private updatePlayer(delta: number): void {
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
      const movementYaw = Math.atan2(moveX, moveZ);
      this.player.rotation.y = THREE.MathUtils.lerp(
        this.player.rotation.y,
        movementYaw,
        Math.min(delta * 12, 1),
      );
      this.walkTime += delta * (running ? 12 : 8);
      const swing = Math.sin(this.walkTime) * (running ? 0.62 : 0.38);
      this.limbs[0].rotation.x = swing;
      this.limbs[1].rotation.x = -swing;
      this.limbs[2].rotation.x = -swing * 0.82;
      this.limbs[3].rotation.x = swing * 0.82;
    } else {
      this.limbs.forEach((limb) => {
        limb.rotation.x = THREE.MathUtils.lerp(limb.rotation.x, 0, Math.min(delta * 9, 1));
      });
    }
    this.player.position.copy(this.playerPosition);
    this.statusElapsed += delta;
    if (this.statusElapsed >= 0.12) {
      this.statusElapsed = 0;
      this.onStatus({ stamina: Math.round(this.stamina), moving, running });
    }
  }

  private moveWithCollision(moveX: number, moveZ: number): void {
    const nextX = this.playerPosition.x + moveX;
    const nextZ = this.playerPosition.z + moveZ;
    if (Math.abs(nextX) < CITY_LIMIT && !this.collides(nextX, this.playerPosition.z)) {
      this.playerPosition.x = nextX;
    }
    if (Math.abs(nextZ) < CITY_LIMIT && !this.collides(this.playerPosition.x, nextZ)) {
      this.playerPosition.z = nextZ;
    }
  }

  private collides(x: number, z: number): boolean {
    return this.obstacles.some((box) => box.containsPoint(new THREE.Vector3(x, 0.8, z)));
  }

  private updateCamera(delta: number): void {
    const distance = 6.4;
    const horizontal = Math.cos(this.pitch) * distance;
    this.cameraPosition.set(
      this.playerPosition.x + Math.sin(this.yaw) * horizontal,
      this.playerPosition.y + 2.1 + Math.sin(this.pitch) * distance,
      this.playerPosition.z + Math.cos(this.yaw) * horizontal,
    );
    this.camera.position.lerp(this.cameraPosition, Math.min(delta * 7, 1));
    this.cameraTarget.set(this.playerPosition.x, this.playerPosition.y + 1.15, this.playerPosition.z);
    this.camera.lookAt(this.cameraTarget);
  }

  private makeBox(
    width: number,
    height: number,
    depth: number,
    color: string,
    x: number,
    y: number,
    z: number,
    shadows: boolean,
  ): THREE.Mesh {
    return this.makeMesh(
      new THREE.BoxGeometry(width, height, depth),
      new THREE.MeshStandardMaterial({ color, roughness: 0.88 }),
      x,
      y,
      z,
      shadows,
    );
  }

  private makeCylinder(
    radiusTop: number,
    radiusBottom: number,
    height: number,
    color: string,
    x: number,
    y: number,
    z: number,
    shadows: boolean,
  ): THREE.Mesh {
    return this.makeMesh(
      new THREE.CylinderGeometry(radiusTop, radiusBottom, height, 9),
      new THREE.MeshStandardMaterial({ color, roughness: 0.9 }),
      x,
      y,
      z,
      shadows,
    );
  }

  private makeMesh(
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    x: number,
    y: number,
    z: number,
    shadows = false,
  ): THREE.Mesh {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = shadows;
    mesh.receiveShadow = shadows;
    this.scene.add(mesh);
    return mesh;
  }
}
