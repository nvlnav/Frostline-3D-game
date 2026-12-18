import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { FrostlineAudio } from './audio';
import { createBuilding, createGiftCrate, createPineTreeParts, createPlowTruck, createSnowman, createStreetLamp, type PlowTruckRig, type SnowmanRig } from './models';
import { loadSave, persistSave } from './storage';
import { createProceduralTextures, type ProceduralTextures } from './textures';
import {
  BUILDINGS,
  DRIVEWAY_ZONES,
  HALF_WORLD,
  ICE_PATCHES,
  isIceAt,
  isInDriveway,
  isRoadAt,
  LAMP_POSITIONS,
  mulberry32,
  ROAD_RECTS,
  SNOW_GRID,
  SNOWMAN_POSITIONS,
  terrainHeightAt,
  WORLD_SIZE,
} from './townLayout';
import {
  TRUCK_PAINTS,
  UPGRADE_DEFS,
  type FloatingPopup,
  type GameMode,
  type GamePhase,
  type HudSnapshot,
  type SaveData,
  type UpgradeId,
} from './types';

// Reusable scratch math objects (zero GC in render loop)
const _vec3 = new THREE.Vector3();
const _vec3b = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _color = new THREE.Color();
const _axis = new THREE.Vector3();

const SNOW_MASK_RES = 256;
const MAX_PARTICLES = 320;
const SNOWFLAKE_COUNT = 240;

interface Particle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  size: number;
  gravity: number;
  color: THREE.Color;
}

interface GiftItem {
  group: THREE.Group;
  x: number;
  z: number;
  active: boolean;
  value: number;
  bobPhase: number;
}

interface DrivewayVisual {
  zoneId: string;
  beacon: THREE.Mesh;
  ring: THREE.Mesh;
  cleared: boolean;
  totalCells: number;
  cellIndices: number[];
}

interface ChimneyPoint {
  x: number;
  y: number;
  z: number;
  timer: number;
}

export class FrostlineEngine {
  private container: HTMLElement;
  private minimapCanvas: HTMLCanvasElement | null = null;
  private minimapCtx: CanvasRenderingContext2D | null = null;
  private onHudUpdate: (snapshot: HudSnapshot) => void;

  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private keyLight: THREE.DirectionalLight;
  private textures: ProceduralTextures;
  private audio: FrostlineAudio;

  // Dynamic snow heightfield & RGBA trail canvas
  private snowDepth: Float32Array;
  private initialRoadDepth: Float32Array;
  private isRoadCell: Uint8Array;
  private totalRoadCells = 0;
  private snowGeo: THREE.PlaneGeometry;
  private snowCanvas: HTMLCanvasElement;
  private snowCtx: CanvasRenderingContext2D;
  private snowMaskTex: THREE.CanvasTexture;
  private snowVertsDirty = false;
  private snowTexDirty = false;
  private snowClearedPct = 0;

  // Hero truck & world actors
  private truck: PlowTruckRig;
  private snowmen: SnowmanRig[] = [];
  private gifts: GiftItem[] = [];
  private drivewayVisuals: DrivewayVisual[] = [];
  private iceMeshes: THREE.Mesh[] = [];
  private chimneys: ChimneyPoint[] = [];

  // Instanced particle system (snow spray, salt, smoke, gold bursts)
  private particles: Particle[] = [];
  private particleMesh: THREE.InstancedMesh;
  private particleWriteIdx = 0;

  // Ambient falling snowflakes
  private snowPoints: THREE.Points;
  private snowPointPositions: Float32Array;
  private snowPointSpeeds: Float32Array;

  // Physics & vehicle state
  private truckX = 0;
  private truckZ = 18;
  private truckHeading = Math.PI / 2; // facing +X along south avenue
  private vx = 0;
  private vz = 0;
  private steerVisual = 0;
  private wheelSpin = 0;
  private bodyRoll = 0;
  private bodyPitch = 0;
  private bladeBounce = 0;
  private cameraPos = new THREE.Vector3(24, 24, 24);
  private cameraLook = new THREE.Vector3(0, 0, 0);
  private shakeAmp = 0;
  private hitstopTimer = 0;
  private titleOrbitAngle = 0.65;

  // Controls
  private keys = new Set<string>();
  private keyDownHandler: (e: KeyboardEvent) => void;
  private keyUpHandler: (e: KeyboardEvent) => void;
  private blurHandler: () => void;
  private resizeHandler: () => void;
  private contextLostHandler: (e: Event) => void;

  // Game state
  private save: SaveData;
  private phase: GamePhase = 'title';
  private previousPhase: GamePhase = 'playing';
  private mode: GameMode = 'shift';
  private shift = 1;
  private timeRemaining = 95;
  private targetPct = 85;
  private score = 0;
  private shiftCoins = 0;
  private boostCharge = 0.6;
  private isBoosting = false;
  private wasBoosting = false;
  private isDrifting = false;
  private driftCombo = 1;
  private driftChargeProgress = 0;
  private driftBankValue = 0;
  private driftGraceTimer = 0;
  private maxCombo = 1;
  private bonusPerfect = false;
  private squallTimer = 0;
  private squallActive = false;
  private snowTickAccum = 0;
  private exhaustTimer = 0;
  private saltTimer = 0;
  private giftSpawnTimer = 0;
  private totalSnowClearedThisFrame = 0;
  private popups: FloatingPopup[] = [];
  private popupNextId = 1;

  // Loop & timing
  private frameId = 0;
  private lastTimestamp = 0;
  private elapsedTime = 0;
  private hudAccum = 0;
  private minimapAccum = 0;
  private disposed = false;

  // Static solid collision circles (buildings + center fountain + lamps)
  private staticColliders: Array<{ x: number; z: number; r: number }> = [];

  constructor(container: HTMLElement, onHudUpdate: (snapshot: HudSnapshot) => void) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.save = loadSave();
    this.audio = new FrostlineAudio(this.save.muted);

    // Software WebGL guard from renderer string
    this.isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas');
        const gl = probe.getContext('webgl2') || probe.getContext('webgl');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return false;
      }
    })();

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createProceduralTextures(maxAniso);

    // Cozy golden-hour alpine sky & matching horizon fog
    this.scene = new THREE.Scene();
    const skyColor = 0xd6e6f5;
    this.scene.background = new THREE.Color(skyColor);
    this.scene.fog = new THREE.FogExp2(skyColor, 0.0112);

    // Studio environment map for crisp metallic/clearcoat reflections
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // Telephoto isometric-style camera (crisp miniature alpine diorama feel!)
    this.camera = new THREE.PerspectiveCamera(29, width / height, 1, 260);
    this.camera.position.set(28, 28, 28);
    this.camera.lookAt(0, 0, 0);

    // Warm golden key light + cool sky/snow hemisphere + cool rim backlight
    const hemi = new THREE.HemisphereLight(0xc2dcf7, 0xe8e3eb, 0.92);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff0d4, 2.25);
    keyLight.position.set(32, 46, 22);
    keyLight.castShadow = !this.isSoftwareGl;
    keyLight.shadow.mapSize.set(2048, 2048);
    const d = 32;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.camera.near = 10;
    keyLight.shadow.camera.far = 115;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.025;
    this.scene.add(keyLight);
    this.scene.add(keyLight.target);
    this.keyLight = keyLight;

    const rimLight = new THREE.DirectionalLight(0x8bb6e8, 0.55);
    rimLight.position.set(-28, 18, -32);
    this.scene.add(rimLight);

    // Allocate snow state arrays & canvas
    this.snowDepth = new Float32Array(SNOW_GRID * SNOW_GRID);
    this.initialRoadDepth = new Float32Array(SNOW_GRID * SNOW_GRID);
    this.isRoadCell = new Uint8Array(SNOW_GRID * SNOW_GRID);

    this.snowCanvas = document.createElement('canvas');
    this.snowCanvas.width = SNOW_MASK_RES;
    this.snowCanvas.height = SNOW_MASK_RES;
    this.snowCtx = this.snowCanvas.getContext('2d')!;
    this.snowMaskTex = new THREE.CanvasTexture(this.snowCanvas);
    this.snowMaskTex.colorSpace = THREE.SRGBColorSpace;
    this.snowMaskTex.anisotropy = maxAniso;

    // Build terrain, roads, dynamic snow mesh, town architecture & foliage
    this.buildTerrain();
    this.buildRoads();
    this.snowGeo = this.buildSnowBlanket();
    this.buildTown();
    this.buildIcePatches();
    this.buildDrivewayMarkers();
    this.buildGiftPool();

    // Hero Plow Truck
    this.truck = createPlowTruck(this.textures);
    this.truck.updateUpgrades(
      this.save.upgrades.blade,
      this.save.upgrades.tires,
      this.save.upgrades.salt,
      this.save.selectedPaint
    );
    this.scene.add(this.truck.root);

    // Instanced particle pool
    const partGeo = new THREE.DodecahedronGeometry(0.18, 0);
    const partMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.6,
      metalness: 0.05,
    });
    this.particleMesh = new THREE.InstancedMesh(partGeo, partMat, MAX_PARTICLES);
    this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.particleMesh.frustumCulled = false;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: -50,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        size: 0.1,
        gravity: 9.8,
        color: new THREE.Color(1, 1, 1),
      });
      _mat4.makeScale(0, 0, 0);
      this.particleMesh.setMatrixAt(i, _mat4);
      this.particleMesh.setColorAt(i, _color.setHex(0xffffff));
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;
    if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
    this.scene.add(this.particleMesh);

    // Ambient falling snowflakes
    const flakeGeo = new THREE.BufferGeometry();
    this.snowPointPositions = new Float32Array(SNOWFLAKE_COUNT * 3);
    this.snowPointSpeeds = new Float32Array(SNOWFLAKE_COUNT);
    for (let i = 0; i < SNOWFLAKE_COUNT; i++) {
      this.snowPointPositions[i * 3] = (Math.random() - 0.5) * 66;
      this.snowPointPositions[i * 3 + 1] = Math.random() * 24;
      this.snowPointPositions[i * 3 + 2] = (Math.random() - 0.5) * 66;
      this.snowPointSpeeds[i] = 1.6 + Math.random() * 2.1;
    }
    flakeGeo.setAttribute('position', new THREE.BufferAttribute(this.snowPointPositions, 3));
    const flakeMat = new THREE.PointsMaterial({
      color: 0xffffff,
      size: 0.42,
      map: this.textures.snowflakeMap,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
    });
    this.snowPoints = new THREE.Points(flakeGeo, flakeMat);
    this.scene.add(this.snowPoints);

    // Initialize snow blanket so Title Screen looks pristine and inviting
    this.resetSnowField(1);
    this.positionTruckAtSpawn();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Bind input & lifecycle events
    this.keyDownHandler = (e) => this.handleKeyDown(e);
    this.keyUpHandler = (e) => this.handleKeyUp(e);
    this.blurHandler = () => this.keys.clear();
    this.resizeHandler = () => this.handleResize();
    this.contextLostHandler = (e) => {
      e.preventDefault();
    };

    window.addEventListener('keydown', this.keyDownHandler);
    window.addEventListener('keyup', this.keyUpHandler);
    window.addEventListener('blur', this.blurHandler);
    window.addEventListener('resize', this.resizeHandler);
    this.renderer.domElement.addEventListener('webglcontextlost', this.contextLostHandler);

    this.emitHud(true);
    this.lastTimestamp = performance.now();
    this.scheduleNextFrame();
  }

  public attachMinimap(canvas: HTMLCanvasElement | null): void {
    this.minimapCanvas = canvas;
    this.minimapCtx = canvas ? canvas.getContext('2d') : null;
    if (this.minimapCtx) this.renderMinimap();
  }

  public startGame(mode: GameMode, shift = 1): void {
    this.audio.unlock();
    this.audio.playUiClick();
    this.mode = mode;
    this.shift = shift;
    this.phase = 'playing';
    this.bonusPerfect = false;
    this.shiftCoins = 0;
    this.maxCombo = 1;
    this.driftCombo = 1;
    this.driftChargeProgress = 0;
    this.driftBankValue = 0;
    this.driftGraceTimer = 0;
    this.audio.resetComboStep();
    this.isDrifting = false;
    this.isBoosting = false;
    this.wasBoosting = false;
    this.boostCharge = 0.7;
    this.popups = [];
    this.squallActive = false;
    this.squallTimer = shift >= 2 ? 22 : 9999;

    if (shift === 1) {
      this.score = 0;
    }

    // Generous cozy pacing that ramps with shift number
    this.timeRemaining = mode === 'zen' ? 999 : Math.max(75, 102 - (shift - 1) * 5);
    this.targetPct = Math.min(92, 82 + (shift - 1) * 3);

    this.resetSnowField(shift);
    this.positionTruckAtSpawn();
    this.spawnInitialGifts();

    // Update ice visibility (show 1 subtle edge in Shift 1, all in Shift 2+)
    this.iceMeshes.forEach((m, i) => {
      m.visible = shift >= 2 || i === 0;
    });

    this.emitHud(true);
  }

  public nextShift(): void {
    this.startGame('shift', this.shift + 1);
  }

  public retryShift(): void {
    this.startGame(this.mode, this.shift);
  }

  public setPaused(paused: boolean): void {
    if (this.phase === 'playing' && paused) {
      this.phase = 'paused';
      this.keys.clear();
      this.audio.playUiClick();
      this.emitHud(true);
    } else if (this.phase === 'paused' && !paused) {
      this.phase = 'playing';
      this.lastTimestamp = performance.now();
      this.audio.playUiClick();
      this.emitHud(true);
    }
  }

  public openShop(): void {
    if (this.phase === 'shop') return;
    this.audio.unlock();
    this.audio.playUiClick();
    this.previousPhase = this.phase === 'title' ? 'title' : this.phase === 'victory' ? 'victory' : this.phase === 'gameover' ? 'gameover' : 'playing';
    this.phase = 'shop';
    this.keys.clear();
    this.emitHud(true);
  }

  public closeShop(): void {
    if (this.phase !== 'shop') return;
    this.audio.playUiClick();
    this.phase = this.previousPhase;
    this.lastTimestamp = performance.now();
    this.emitHud(true);
  }

  public returnToTitle(): void {
    this.audio.playUiClick();
    this.phase = 'title';
    this.keys.clear();
    this.resetSnowField(1);
    this.positionTruckAtSpawn();
    this.emitHud(true);
  }

  public toggleMute(): void {
    this.audio.unlock();
    const muted = this.audio.toggleMute();
    this.save.muted = muted;
    persistSave(this.save);
    this.emitHud(true);
  }

  public buyUpgrade(id: UpgradeId): boolean {
    this.audio.unlock();
    const def = UPGRADE_DEFS.find((d) => d.id === id);
    if (!def) return false;
    const lv = this.save.upgrades[id];
    if (lv >= def.maxLevel) return false;
    const cost = def.costs[lv - 1];
    if (this.save.coins < cost) return false;

    this.save.coins -= cost;
    this.save.upgrades[id] = lv + 1;
    persistSave(this.save);

    this.truck.updateUpgrades(
      this.save.upgrades.blade,
      this.save.upgrades.tires,
      this.save.upgrades.salt,
      this.save.selectedPaint
    );
    this.audio.playUpgradeBuy();
    this.burstParticles(this.truckX, 1.8, this.truckZ, 22, 0xf5c542, 6.5, 5.2);
    this.emitHud(true);
    return true;
  }

  public selectPaint(paintId: string): boolean {
    this.audio.unlock();
    const paint = TRUCK_PAINTS.find((p) => p.id === paintId);
    if (!paint) return false;

    if (!this.save.unlockedPaints.includes(paintId)) {
      if (this.save.coins < paint.cost) return false;
      this.save.coins -= paint.cost;
      this.save.unlockedPaints.push(paintId);
      this.audio.playUpgradeBuy();
    } else {
      this.audio.playUiClick();
    }

    this.save.selectedPaint = paintId;
    persistSave(this.save);
    this.truck.updateUpgrades(
      this.save.upgrades.blade,
      this.save.upgrades.tires,
      this.save.upgrades.salt,
      this.save.selectedPaint
    );
    this.emitHud(true);
    return true;
  }

  public triggerTouchKey(code: string, down: boolean): void {
    this.audio.unlock();
    if (down) this.keys.add(code);
    else this.keys.delete(code);
  }

  private buildTerrain(): void {
    const size = 185;
    const segs = 76;
    const geo = new THREE.PlaneGeometry(size, size, segs, segs);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const h = terrainHeightAt(x, z);
      pos.setY(i, h - 0.02);

      // Subtle cool-shadowed rock tint on steep alpine peaks, pure warm snow in valley
      const slope = Math.min(1, Math.max(0, (h - 6.5) / 14));
      colors[i * 3] = 0.93 - slope * 0.25;
      colors[i * 3 + 1] = 0.96 - slope * 0.2;
      colors[i * 3 + 2] = 0.99 - slope * 0.1;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const mat = new THREE.MeshStandardMaterial({
      map: this.textures.snowGrainMap,
      vertexColors: true,
      roughness: 0.88,
      metalness: 0.02,
    });
    const terrain = new THREE.Mesh(geo, mat);
    terrain.receiveShadow = true;
    this.scene.add(terrain);
  }

  private buildRoads(): void {
    const roadMat = new THREE.MeshStandardMaterial({
      map: this.textures.asphaltMap,
      color: 0xffffff,
      roughness: 0.78,
      metalness: 0.08,
    });
    const curbMat = new THREE.MeshStandardMaterial({
      color: 0x9faab6,
      roughness: 0.82,
      metalness: 0.05,
    });
    const dashMat = new THREE.MeshBasicMaterial({
      color: 0xe8bf5a,
      transparent: true,
      opacity: 0.75,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });

    // Main straight roads
    for (const r of ROAD_RECTS) {
      if (r.isPlaza) {
        const hw = r.w * 0.5;
        const hd = r.d * 0.5;
        const c = 2.6;
        const shape = new THREE.Shape();
        shape.moveTo(-hw + c, -hd);
        shape.lineTo(hw - c, -hd);
        shape.quadraticCurveTo(hw, -hd, hw, -hd + c);
        shape.lineTo(hw, hd - c);
        shape.quadraticCurveTo(hw, hd, hw - c, hd);
        shape.lineTo(-hw + c, hd);
        shape.quadraticCurveTo(-hw, hd, -hw, hd - c);
        shape.lineTo(-hw, -hd + c);
        shape.quadraticCurveTo(-hw, -hd, -hw + c, -hd);

        const pGeo = new THREE.ShapeGeometry(shape, 12);
        pGeo.rotateX(-Math.PI / 2);
        const plaza = new THREE.Mesh(pGeo, roadMat);
        plaza.position.set(r.x, 0.03, r.z);
        plaza.receiveShadow = true;
        this.scene.add(plaza);

        // Decorative stone ring in central roundabout
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(4.1, 4.42, 32),
          dashMat
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(0, 0.038, 0);
        this.scene.add(ring);
      } else {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(r.w, 0.06, r.d), roadMat);
        mesh.position.set(r.x, 0.0, r.z);
        mesh.receiveShadow = true;
        this.scene.add(mesh);

        // Warm painted lane dashes on outer avenues
        const horiz = r.w > r.d;
        const len = horiz ? r.w : r.d;
        if (len > 15) {
          for (let p = -len * 0.42; p <= len * 0.42; p += 3.6) {
            if (Math.abs(p) < 2.2) continue;
            const dash = new THREE.Mesh(
              new THREE.PlaneGeometry(horiz ? 1.7 : 0.22, horiz ? 0.22 : 1.7),
              dashMat
            );
            dash.rotation.x = -Math.PI / 2;
            dash.position.set(horiz ? r.x + p : r.x, 0.038, horiz ? r.z : r.z + p);
            this.scene.add(dash);
          }
        }
      }
    }

    // Driveway stone aprons
    for (const d of DRIVEWAY_ZONES) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(d.w, 0.06, d.d), curbMat);
      mesh.position.set(d.x, 0.002, d.z);
      mesh.receiveShadow = true;
      this.scene.add(mesh);
    }

    // Central Town Square cozy stone planter & festive village pine
    const islandGroup = new THREE.Group();
    const stoneBase = new THREE.Mesh(
      new THREE.CylinderGeometry(1.85, 2.05, 0.56, 16),
      curbMat
    );
    stoneBase.position.y = 0.28;
    stoneBase.castShadow = true;
    stoneBase.receiveShadow = true;
    islandGroup.add(stoneBase);

    const snowCap = new THREE.Mesh(
      new THREE.CylinderGeometry(1.62, 1.7, 0.16, 16),
      new THREE.MeshStandardMaterial({ color: 0xf4f8ff, roughness: 0.85 })
    );
    snowCap.position.y = 0.58;
    islandGroup.add(snowCap);

    // Focal village spruce tree with warm glowing ornaments
    const treeParts = createPineTreeParts();
    const trunk = new THREE.Mesh(treeParts.trunkGeo, new THREE.MeshStandardMaterial({ color: 0x5c3c28, roughness: 0.9 }));
    trunk.position.y = 0.5;
    trunk.castShadow = true;
    islandGroup.add(trunk);

    const pineMat = new THREE.MeshStandardMaterial({ color: 0x265c45, roughness: 0.85 });
    const snowMat = new THREE.MeshStandardMaterial({ color: 0xf5f9ff, roughness: 0.8 });
    treeParts.tierGeos.forEach((g) => {
      const m = new THREE.Mesh(g, pineMat);
      m.position.y = 0.5;
      m.castShadow = true;
      islandGroup.add(m);
    });
    treeParts.snowCapGeos.forEach((g) => {
      const m = new THREE.Mesh(g, snowMat);
      m.position.y = 0.5;
      islandGroup.add(m);
    });

    // Warm golden star topper & festive baubles
    const star = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.32, 0),
      new THREE.MeshStandardMaterial({
        color: 0xffd56a,
        emissive: 0xffb833,
        emissiveIntensity: 1.9,
        roughness: 0.2,
        metalness: 0.5,
      })
    );
    star.position.y = 6.45;
    islandGroup.add(star);

    const bulbGeo = new THREE.SphereGeometry(0.11, 8, 6);
    const bulbMatWarm = new THREE.MeshStandardMaterial({ color: 0xffe49e, emissive: 0xffb84d, emissiveIntensity: 2.0 });
    const bulbMatRed = new THREE.MeshStandardMaterial({ color: 0xe35449, emissive: 0xd9382e, emissiveIntensity: 1.2 });
    for (let i = 0; i < 14; i++) {
      const ang = (i / 14) * Math.PI * 2 * 2;
      const t = i / 14;
      const rad = 1.48 - t * 0.88;
      const b = new THREE.Mesh(bulbGeo, i % 3 === 0 ? bulbMatRed : bulbMatWarm);
      b.position.set(Math.cos(ang) * rad, 1.95 + t * 2.8, Math.sin(ang) * rad);
      islandGroup.add(b);
    }

    this.scene.add(islandGroup);
    this.staticColliders.push({ x: 0, z: 0, r: 2.05 });
  }

  private buildSnowBlanket(): THREE.PlaneGeometry {
    const geo = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, SNOW_GRID - 1, SNOW_GRID - 1);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position as THREE.BufferAttribute;
    let roadCount = 0;

    for (let row = 0; row < SNOW_GRID; row++) {
      for (let col = 0; col < SNOW_GRID; col++) {
        const idx = row * SNOW_GRID + col;
        const x = pos.getX(idx);
        const z = pos.getZ(idx);
        const onRoad = isRoadAt(x, z);
        this.isRoadCell[idx] = onRoad ? 1 : 0;
        if (onRoad) roadCount++;
      }
    }
    this.totalRoadCells = Math.max(1, roadCount);

    const mat = new THREE.MeshStandardMaterial({
      map: this.snowMaskTex,
      roughness: 0.78,
      metalness: 0.03,
      transparent: true,
      alphaTest: 0.04,
      depthWrite: true,
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.y = 0.0;
    mesh.receiveShadow = true;
    this.scene.add(mesh);
    return geo;
  }

  private buildTown(): void {
    // Buildings
    for (const def of BUILDINGS) {
      const building = createBuilding(def, this.textures);
      this.scene.add(building);
      this.staticColliders.push({ x: def.x, z: def.z, r: def.collisionRadius });
      if (def.chimneyOffset) {
        const c = Math.cos(def.rot);
        const s = Math.sin(def.rot);
        const scale = def.scale ?? 1;
        const ox = def.chimneyOffset[0] * scale;
        const oy = def.chimneyOffset[1] * scale;
        const oz = def.chimneyOffset[2] * scale;
        this.chimneys.push({
          x: def.x + ox * c + oz * s,
          y: oy + 0.35,
          z: def.z - ox * s + oz * c,
          timer: Math.random() * 0.6,
        });
      }
    }

    // Cast-iron streetlamps
    for (const [lx, lz] of LAMP_POSITIONS) {
      const lamp = createStreetLamp(lx, lz, this.textures);
      this.scene.add(lamp);
      this.staticColliders.push({ x: lx, z: lz, r: 0.36 });
    }

    // Interactive playful snowmen!
    for (const sm of SNOWMAN_POSITIONS) {
      const rig = createSnowman(sm.x, sm.z, sm.rot ?? 0, sm.radius);
      this.snowmen.push(rig);
      this.scene.add(rig.group);
    }

    // Instanced Alpine Pine Forest framing the mountain valley
    const rng = mulberry32(4217);
    const treePositions: Array<{ x: number; z: number; s: number; r: number }> = [];

    // Ring groves outside village roads
    for (let i = 0; i < 165; i++) {
      const angle = rng() * Math.PI * 2;
      const dist = 33 + rng() * 34;
      const x = Math.cos(angle) * dist + (rng() - 0.5) * 4;
      const z = Math.sin(angle) * dist + (rng() - 0.5) * 4;
      if (Math.abs(x) < 31.5 && Math.abs(z) < 31.5) continue;
      treePositions.push({ x, z, s: 0.85 + rng() * 0.85, r: rng() * Math.PI * 2 });
    }

    // Extra cozy trees tucked neatly inside courtyard & perimeter pockets
    const pocketTrees: [number, number, number][] = [
      [-23.5, -22.5, 0.92],
      [23.5, -22.5, 1.04],
      [-23.5, 22.5, 0.96],
      [23.5, 22.5, 1.08],
      [-26.0, 0.5, 0.78],
      [26.0, 0.5, 0.82],
      [-0.5, -26.5, 0.88],
      [0.5, 26.5, 0.86],
      [-10.2, -14.0, 0.62],
      [14.2, 10.6, 0.66],
    ];
    for (const [x, z, s] of pocketTrees) {
      treePositions.push({ x, z, s, r: rng() * Math.PI * 2 });
    }

    const parts = createPineTreeParts();
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c3c28, roughness: 0.9 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.86 });
    const capMat = new THREE.MeshStandardMaterial({ color: 0xf4f9ff, roughness: 0.78 });

    const trunks = new THREE.InstancedMesh(parts.trunkGeo, trunkMat, treePositions.length);
    const tiers = parts.tierGeos.map((g) => new THREE.InstancedMesh(g, leafMat, treePositions.length));
    const caps = parts.snowCapGeos.map((g) => new THREE.InstancedMesh(g, capMat, treePositions.length));

    const pinePalette = [0x265c45, 0x2f6951, 0x1f4f3c, 0x356e56];
    treePositions.forEach((tp, i) => {
      const y = terrainHeightAt(tp.x, tp.z);
      _vec3.set(tp.x, y - 0.1, tp.z);
      _euler.set(0, tp.r, 0);
      _quat.setFromEuler(_euler);
      _vec3b.set(tp.s, tp.s * (0.92 + rng() * 0.2), tp.s);
      _mat4.compose(_vec3, _quat, _vec3b);
      trunks.setMatrixAt(i, _mat4);
      const col = _color.setHex(pinePalette[Math.floor(rng() * pinePalette.length)]);
      tiers.forEach((mesh) => {
        mesh.setMatrixAt(i, _mat4);
        mesh.setColorAt(i, col);
      });
      caps.forEach((mesh) => {
        mesh.setMatrixAt(i, _mat4);
      });
    });

    trunks.instanceMatrix.needsUpdate = true;
    trunks.computeBoundingSphere();
    trunks.castShadow = !this.isSoftwareGl;
    this.scene.add(trunks);
    tiers.forEach((m) => {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
      m.computeBoundingSphere();
      m.castShadow = !this.isSoftwareGl;
      m.receiveShadow = true;
      this.scene.add(m);
    });
    caps.forEach((m) => {
      m.instanceMatrix.needsUpdate = true;
      m.computeBoundingSphere();
      m.receiveShadow = true;
      this.scene.add(m);
    });

    // Natural perimeter boulders framing the mountain bowl
    const rockGeo = new THREE.DodecahedronGeometry(1.4, 0);
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x7a8592, roughness: 0.9, metalness: 0.05 });
    const rocks = new THREE.InstancedMesh(rockGeo, rockMat, 36);
    for (let i = 0; i < 36; i++) {
      const ang = (i / 36) * Math.PI * 2 + (rng() - 0.5) * 0.14;
      const dist = 32.5 + rng() * 8;
      const x = Math.cos(ang) * dist;
      const z = Math.sin(ang) * dist;
      const y = terrainHeightAt(x, z);
      _vec3.set(x, y + 0.25, z);
      _euler.set(rng() * 1.2, rng() * Math.PI * 2, rng() * 1.2);
      _quat.setFromEuler(_euler);
      const sx = 0.8 + rng() * 1.1;
      const sy = 0.45 + rng() * 0.7;
      _vec3b.set(sx, sy, sx * (0.8 + rng() * 0.4));
      _mat4.compose(_vec3, _quat, _vec3b);
      rocks.setMatrixAt(i, _mat4);
    }
    rocks.instanceMatrix.needsUpdate = true;
    rocks.computeBoundingSphere();
    rocks.receiveShadow = true;
    this.scene.add(rocks);

    // Split-rail timber fences along the scenic road edges
    const fenceMat = new THREE.MeshStandardMaterial({ color: 0x7c583c, roughness: 0.88 });
    const addFenceRun = (x1: number, z1: number, x2: number, z2: number, posts: number) => {
      const fg = new THREE.Group();
      for (let i = 0; i <= posts; i++) {
        const t = i / posts;
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.95, 0.18), fenceMat);
        post.position.set(THREE.MathUtils.lerp(x1, x2, t), 0.47, THREE.MathUtils.lerp(z1, z2, t));
        post.castShadow = true;
        fg.add(post);
      }
      const len = Math.hypot(x2 - x1, z2 - z1);
      const ang = Math.atan2(x2 - x1, z2 - z1);
      for (const ry of [0.35, 0.72]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.11, len), fenceMat);
        rail.position.set((x1 + x2) / 2, ry, (z1 + z2) / 2);
        rail.rotation.y = ang;
        fg.add(rail);
      }
      this.scene.add(fg);
    };
    addFenceRun(-25, -22, -16, -22, 3);
    addFenceRun(16, -22, 25, -22, 3);
    addFenceRun(-25, 22, -16, 22, 3);
    addFenceRun(16, 22, 25, 22, 3);
  }

  private buildIcePatches(): void {
    const iceMat = new THREE.MeshPhysicalMaterial({
      color: 0x9ed8f5,
      roughness: 0.1,
      metalness: 0.12,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      transparent: true,
      opacity: 0.72,
    });
    ICE_PATCHES.forEach((p, idx) => {
      const geo = new THREE.CircleGeometry(1, 24);
      geo.rotateX(-Math.PI / 2);
      const mesh = new THREE.Mesh(geo, iceMat);
      mesh.scale.set(p.rx, 1, p.rz);
      mesh.rotation.y = p.rot;
      mesh.position.set(p.x, 0.045, p.z);
      mesh.visible = idx === 0;
      this.scene.add(mesh);
      this.iceMeshes.push(mesh);
    });
  }

  private buildDrivewayMarkers(): void {
    const beaconGeo = new THREE.OctahedronGeometry(0.42, 0);
    const beaconMat = new THREE.MeshStandardMaterial({
      color: 0xffc64b,
      emissive: 0xff9a1f,
      emissiveIntensity: 1.5,
      roughness: 0.2,
      metalness: 0.4,
    });

    for (const zone of DRIVEWAY_ZONES) {
      const cellIndices: number[] = [];
      const pos = this.snowGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < this.isRoadCell.length; i++) {
        if (!this.isRoadCell[i]) continue;
        if (isInDriveway(pos.getX(i), pos.getZ(i), zone)) {
          cellIndices.push(i);
        }
      }

      const ringGeo = new THREE.RingGeometry(Math.min(zone.w, zone.d) * 0.36, Math.min(zone.w, zone.d) * 0.42, 24);
      ringGeo.rotateX(-Math.PI / 2);
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xf7b93e,
        transparent: true,
        opacity: 0.65,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.position.set(zone.x, 0.08, zone.z);
      this.scene.add(ring);

      const beacon = new THREE.Mesh(beaconGeo, beaconMat.clone());
      beacon.position.set(zone.x, 2.5, zone.z);
      this.scene.add(beacon);

      this.drivewayVisuals.push({
        zoneId: zone.id,
        beacon,
        ring,
        cleared: false,
        totalCells: Math.max(1, cellIndices.length),
        cellIndices,
      });
    }
  }

  private buildGiftPool(): void {
    for (let i = 0; i < 4; i++) {
      const group = createGiftCrate();
      group.visible = false;
      this.scene.add(group);
      this.gifts.push({
        group,
        x: 0,
        z: 0,
        active: false,
        value: 75,
        bobPhase: i * 1.6,
      });
    }
  }

  private spawnInitialGifts(): void {
    const spots: [number, number][] = [
      [0, -18],
      [18, 0],
      [-18, 0],
      [0, 18],
    ];
    for (let i = 0; i < this.gifts.length; i++) {
      const gift = this.gifts[i];
      const spot = spots[(i + this.shift) % spots.length];
      gift.x = spot[0] + (Math.random() - 0.5) * 3;
      gift.z = spot[1] + (Math.random() - 0.5) * 3;
      gift.active = i < 3;
      gift.value = 70 + this.shift * 20;
      gift.group.visible = gift.active;
      gift.group.position.set(gift.x, 0, gift.z);
    }
    this.giftSpawnTimer = 9;
  }

  private resetSnowField(shift: number): void {
    const depthScale = Math.min(1.25, 0.92 + (shift - 1) * 0.08);
    const pos = this.snowGeo.attributes.position as THREE.BufferAttribute;

    // Reset snow mask canvas: fluffy winter white everywhere over playable village
    const ctx = this.snowCtx;
    ctx.clearRect(0, 0, SNOW_MASK_RES, SNOW_MASK_RES);
    ctx.fillStyle = '#f4f9ff';
    ctx.fillRect(0, 0, SNOW_MASK_RES, SNOW_MASK_RES);

    // Subtle organic snow drift shading speckles
    const rng = mulberry32(800 + shift * 73);
    for (let i = 0; i < 620; i++) {
      const px = rng() * SNOW_MASK_RES;
      const py = rng() * SNOW_MASK_RES;
      const r = 3 + rng() * 11;
      ctx.fillStyle = rng() > 0.5 ? 'rgba(255,255,255,0.65)' : 'rgba(216,232,248,0.45)';
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    }

    for (let i = 0; i < this.snowDepth.length; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      if (this.isRoadCell[i]) {
        const wave = Math.sin(x * 0.25 + shift) * Math.cos(z * 0.21) * 0.14;
        const d = Math.max(0.75, Math.min(1.15, (0.94 + wave) * depthScale));
        this.snowDepth[i] = d;
        this.initialRoadDepth[i] = d;
        pos.setY(i, 0.04 + d * 0.26);
      } else {
        this.snowDepth[i] = 1.0;
        this.initialRoadDepth[i] = 1.0;
        // Soft natural snowbanks flanking the village streets
        const bank = 0.22 + Math.sin(x * 0.35) * Math.cos(z * 0.32) * 0.09;
        pos.setY(i, bank);
      }
    }

    // Reset driveways
    for (const dv of this.drivewayVisuals) {
      dv.cleared = false;
      dv.beacon.visible = true;
      dv.ring.visible = true;
      (dv.ring.material as THREE.MeshBasicMaterial).color.setHex(0xf7b93e);
      (dv.ring.material as THREE.MeshBasicMaterial).opacity = 0.65;
    }

    pos.needsUpdate = true;
    this.snowGeo.computeVertexNormals();
    this.snowMaskTex.needsUpdate = true;
    this.snowClearedPct = 0;
  }

  private positionTruckAtSpawn(): void {
    this.truckX = -6;
    this.truckZ = 18;
    this.truckHeading = Math.PI / 2; // east (+X)
    this.vx = 0;
    this.vz = 0;
    this.steerVisual = 0;
    this.bodyRoll = 0;
    this.bodyPitch = 0;
    this.truck.root.position.set(this.truckX, 0, this.truckZ);
    this.truck.root.rotation.y = this.truckHeading;
    this.cameraLook.set(this.truckX, 0.8, this.truckZ);
    this.cameraPos.set(this.truckX + 26, 25, this.truckZ + 26);
  }

  private handleKeyDown(e: KeyboardEvent): void {
    const code = e.code;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].includes(code)) {
      e.preventDefault();
    }

    this.audio.unlock();

    if (e.repeat) {
      this.keys.add(code);
      return;
    }

    if (code === 'KeyM') {
      this.toggleMute();
      return;
    }

    if (this.phase === 'title') {
      if (code === 'Enter' || code === 'Space') {
        this.startGame('shift', 1);
      }
      return;
    }

    if (code === 'KeyE' || code === 'Tab') {
      if (this.phase === 'playing' || this.phase === 'paused' || this.phase === 'victory' || this.phase === 'gameover') {
        this.openShop();
      } else if (this.phase === 'shop') {
        this.closeShop();
      }
      return;
    }

    if (code === 'Escape' || code === 'KeyP') {
      if (this.phase === 'shop') {
        this.closeShop();
      } else if (this.phase === 'playing') {
        this.setPaused(true);
      } else if (this.phase === 'paused') {
        this.setPaused(false);
      }
      return;
    }

    if (code === 'KeyH' && this.phase === 'playing') {
      this.audio.playHorn();
    }

    if ((this.phase === 'victory' || this.phase === 'gameover') && (code === 'Enter' || code === 'Space')) {
      if (this.phase === 'victory') this.nextShift();
      else this.retryShift();
      return;
    }

    this.keys.add(code);
  }

  private handleKeyUp(e: KeyboardEvent): void {
    this.keys.delete(e.code);
  }

  private handleResize(): void {
    if (this.disposed) return;
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
  }

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      gl.flush();
      const poll = () => {
        if (this.disposed) return;
        const state = sync && gl.getSyncParameter ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 6);
        } else {
          if (sync && gl.deleteSync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(() => this.tick(), 64);
        }
      };
      this.frameId = window.setTimeout(poll, 6);
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private tick(): void {
    if (this.disposed) return;

    const now = performance.now();
    const rawDt = (now - this.lastTimestamp) / 1000;
    this.lastTimestamp = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);
    this.elapsedTime += dt;

    // Brief hitstop pause on playful snowman bonk / wall impact
    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      this.renderer.render(this.scene, this.camera);
      this.scheduleNextFrame();
      return;
    }

    if (this.phase === 'title') {
      this.updateTitleScene(dt);
    } else if (this.phase === 'playing') {
      this.updatePlaying(dt);
    } else {
      // Gentle living snowfall & smoke while paused/shop/victory
      this.updateSnowfall(dt);
      this.updateChimneys(dt);
      this.updateParticles(dt);
      this.truck.beaconGroup.rotation.y += dt * 4.5;
      this.audio.updateContinuous({
        active: false,
        speedRatio: 0,
        snowIntensity: 0,
        driftIntensity: 0,
        boosting: false,
        squall: this.squallActive,
      });
    }

    // Update popups expiry (cheap array prune)
    this.renderer.render(this.scene, this.camera);
    this.scheduleNextFrame();
  }

  private updateTitleScene(dt: number): void {
    this.titleOrbitAngle += dt * 0.14;
    const r = 34;
    this.camera.position.set(
      Math.cos(this.titleOrbitAngle) * r,
      23.5 + Math.sin(this.titleOrbitAngle * 0.7) * 1.4,
      Math.sin(this.titleOrbitAngle) * r
    );
    this.camera.lookAt(0, 1.4, 0);

    this.truck.beaconGroup.rotation.y += dt * 6.5;
    this.updateSnowfall(dt);
    this.updateChimneys(dt);
    this.updateDrivewayBeacons(dt);
    this.updateParticles(dt);

    this.audio.updateContinuous({
      active: false,
      speedRatio: 0,
      snowIntensity: 0,
      driftIntensity: 0,
      boosting: false,
      squall: false,
    });
  }

  private updatePlaying(dt: number): void {
    this.totalSnowClearedThisFrame = 0;

    // Timer & snowfall squalls in Shift mode
    if (this.mode === 'shift') {
      this.timeRemaining = Math.max(0, this.timeRemaining - dt);
      if (this.timeRemaining <= 0) {
        this.finishShift(false);
        return;
      }

      if (this.shift >= 2) {
        this.squallTimer -= dt;
        if (!this.squallActive && this.squallTimer <= 0) {
          this.squallActive = true;
          this.squallTimer = 7.5;
          this.spawnPopup('Snow Squall!', 'Roads re-dusting', this.truckX, this.truckZ, 'cyan');
        } else if (this.squallActive && this.squallTimer <= 0) {
          this.squallActive = false;
          this.squallTimer = 20;
        }
        if (this.squallActive) {
          this.applySquallDusting(dt);
        }
      }
    }

    // Read continuous keyboard inputs
    const throttle = (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) -
                     (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0);
    const steerInput = (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0) -
                       (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0);
    const handbrake = this.keys.has('Space');
    const boostHeld = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');

    // Upgrade stats
    const engineLv = this.save.upgrades.engine;
    const tireLv = this.save.upgrades.tires;
    const boostLv = this.save.upgrades.boost;
    const saltLv = this.save.upgrades.salt;

    const maxSpeed = 12.8 + (engineLv - 1) * 2.15;
    const accel = 18.5 + (engineLv - 1) * 3.8;
    const boostDuration = 2.4 + (boostLv - 1) * 0.85;

    // Turbo boost handling
    if (boostHeld && this.boostCharge > 0.04 && throttle >= 0) {
      this.isBoosting = true;
      this.boostCharge = Math.max(0, this.boostCharge - dt / boostDuration);
      if (!this.wasBoosting) {
        this.audio.playBoostStart();
        this.shakeAmp = Math.max(this.shakeAmp, 0.24);
      }
    } else {
      this.isBoosting = false;
      this.boostCharge = Math.min(1, this.boostCharge + dt * 0.065);
    }
    this.wasBoosting = this.isBoosting;

    const effMaxSpeed = this.isBoosting ? maxSpeed * 1.42 : maxSpeed;
    const fwdX = Math.sin(this.truckHeading);
    const fwdZ = Math.cos(this.truckHeading);
    const rightX = Math.cos(this.truckHeading);
    const rightZ = -Math.sin(this.truckHeading);

    // Decompose velocity into forward & lateral components
    let forwardVel = this.vx * fwdX + this.vz * fwdZ;
    let lateralVel = this.vx * rightX + this.vz * rightZ;

    // Deep snow resistance right in front of blade
    const frontX = this.truckX + fwdX * 2.4;
    const frontZ = this.truckZ + fwdZ * 2.4;
    const snowAhead = this.sampleSnowDepth(frontX, frontZ);
    const onIce = (this.shift >= 2 || (Math.hypot(this.truckX - ICE_PATCHES[0].x, this.truckZ - ICE_PATCHES[0].z) < 4.5)) && isIceAt(this.truckX, this.truckZ);

    const snowDrag = snowAhead * (0.28 - (engineLv - 1) * 0.04);

    if (throttle !== 0) {
      const push = throttle > 0 ? accel * (this.isBoosting ? 1.65 : 1) : accel * 0.68;
      forwardVel += throttle * push * dt;
    } else {
      // Natural cozy coast deceleration
      forwardVel *= Math.exp(-(2.4 + snowDrag * 4) * dt);
    }

    // Smooth cap forward speed
    const cap = effMaxSpeed * (1 - Math.min(0.28, snowDrag));
    forwardVel = THREE.MathUtils.clamp(forwardVel, -maxSpeed * 0.52, cap);

    // Steering response scales nicely with speed and feels super crisp while drifting!
    const speedMag = Math.abs(forwardVel);
    const steerScale = Math.min(1, speedMag / 3.2) * (forwardVel >= -0.2 ? 1 : -1);
    const turnRate = (handbrake ? 3.25 : 2.55) + (tireLv - 1) * 0.14;
    this.truckHeading += steerInput * turnRate * steerScale * dt;

    // Arcade lateral grip: low while holding Space or hitting blue ice!
    let lateralGrip = handbrake ? 2.1 : 6.8 + (tireLv - 1) * 0.9;
    if (onIce) {
      lateralGrip *= 0.34 + (tireLv - 1) * 0.12;
    }
    lateralVel *= Math.exp(-lateralGrip * dt);

    // Gentle drift kick when initiating a turn with handbrake (kicks tail outward!)
    if (handbrake && Math.abs(steerInput) > 0 && speedMag > 4.0) {
      lateralVel += steerInput * 5.2 * dt;
    }

    // Reconstruct world velocity along new heading
    const nFwdX = Math.sin(this.truckHeading);
    const nFwdZ = Math.cos(this.truckHeading);
    const nRightX = Math.cos(this.truckHeading);
    const nRightZ = -Math.sin(this.truckHeading);

    this.vx = nFwdX * forwardVel + nRightX * lateralVel;
    this.vz = nFwdZ * forwardVel + nRightZ * lateralVel;

    // Move truck & keep within cozy town bowl
    this.truckX += this.vx * dt;
    this.truckZ += this.vz * dt;
    const bound = 29.2;
    if (Math.abs(this.truckX) > bound) {
      this.truckX = Math.sign(this.truckX) * bound;
      this.vx *= -0.35;
      this.shakeAmp = Math.max(this.shakeAmp, 0.22);
    }
    if (Math.abs(this.truckZ) > bound) {
      this.truckZ = Math.sign(this.truckZ) * bound;
      this.vz *= -0.35;
      this.shakeAmp = Math.max(this.shakeAmp, 0.22);
    }

    // Soft push-out collisions against buildings, center fountain, and lamps
    const truckRad = 1.28;
    for (let i = 0; i < this.staticColliders.length; i++) {
      const col = this.staticColliders[i];
      const dx = this.truckX - col.x;
      const dz = this.truckZ - col.z;
      const minD = truckRad + col.r;
      const dSq = dx * dx + dz * dz;
      if (dSq < minD * minD && dSq > 0.0001) {
        const d = Math.sqrt(dSq);
        const nx = dx / d;
        const nz = dz / d;
        this.truckX = col.x + nx * minD;
        this.truckZ = col.z + nz * minD;
        const vn = this.vx * nx + this.vz * nz;
        if (vn < 0) {
          this.vx -= nx * vn * 1.45;
          this.vz -= nz * vn * 1.45;
          if (Math.abs(vn) > 3.5) {
            this.audio.playBonk(true);
            this.shakeAmp = Math.max(this.shakeAmp, 0.35);
            this.burstParticles(col.x + nx * col.r, 0.8, col.z + nz * col.r, 8, 0xf2f7fd, 4.5, 3.2);
          }
        }
      }
    }

    // Playful snowman bonking!
    for (const sm of this.snowmen) {
      sm.cooldown = Math.max(0, sm.cooldown - dt);
      const dx = this.truckX - sm.x;
      const dz = this.truckZ - sm.z;
      const minD = truckRad + sm.radius;
      if (dx * dx + dz * dz < minD * minD && sm.cooldown <= 0) {
        sm.cooldown = 0.85;
        sm.tiltVel = 11.5;
        sm.tiltAxisX = -dz;
        sm.tiltAxisZ = dx;
        sm.hatOffset = 0.72;
        this.audio.playBonk(false);
        this.shakeAmp = Math.max(this.shakeAmp, 0.25);
        this.hitstopTimer = 0.032;
        this.burstParticles(sm.x, 1.4, sm.z, 18, 0xf7fbff, 6.2, 4.8);
        this.awardCoins(15, false);
        this.spawnPopup('Bonk! +$15', undefined, sm.x, sm.z, 'white');
      }
      // Springy wobble back upright
      if (Math.abs(sm.tiltAngle) > 0.002 || Math.abs(sm.tiltVel) > 0.01) {
        sm.tiltVel += (-sm.tiltAngle * 48 - sm.tiltVel * 4.5) * dt;
        sm.tiltAngle += sm.tiltVel * dt;
        const axisLen = Math.hypot(sm.tiltAxisX, sm.tiltAxisZ) || 1;
        _axis.set(sm.tiltAxisX / axisLen, 0, sm.tiltAxisZ / axisLen);
        sm.group.quaternion.setFromAxisAngle(_axis, sm.tiltAngle);
      }
      sm.hatOffset = THREE.MathUtils.damp(sm.hatOffset, 0, 5.5, dt);
      sm.hat.position.y = 2.08 + sm.hatOffset;
    }

    // Calculate slip / drift state
    const slipSpeed = Math.abs(lateralVel);
    this.isDrifting = speedMag > 3.6 && (handbrake || slipSpeed > 2.3 || onIce && slipSpeed > 1.7);

    if (this.isDrifting) {
      this.boostCharge = Math.min(1, this.boostCharge + dt * (0.14 + (boostLv - 1) * 0.04));
    }

    // Plow snow right beneath the blade!
    const bladeCenterX = this.truckX + nFwdX * 2.32;
    const bladeCenterZ = this.truckZ + nFwdZ * 2.32;
    const bladeWidth = 2.55 + (this.save.upgrades.blade - 1) * 0.62;
    const clearedAmt = this.plowSnowSwath(bladeCenterX, bladeCenterZ, nRightX, nRightZ, bladeWidth, speedMag);
    this.totalSnowClearedThisFrame = clearedAmt;

    // Drift combo progression & banking!
    if (clearedAmt > 0.01) {
      const saltMult = 1 + (saltLv - 1) * 0.35;
      const baseCoins = clearedAmt * 2.85 * saltMult;
      const comboMult = this.isDrifting ? this.driftCombo : 1;

      this.awardCoins(baseCoins, true);
      this.score += Math.round(clearedAmt * 18 * comboMult * saltMult);

      if (this.isDrifting) {
        this.driftGraceTimer = 1.75;
        this.driftBankValue += baseCoins * 0.9;
        this.driftChargeProgress += clearedAmt * 0.14 + dt * 0.42;
        if (this.driftChargeProgress >= 1 && this.driftCombo < 8) {
          this.driftChargeProgress -= 1;
          this.driftCombo = Math.min(8, this.driftCombo + 1);
          this.maxCombo = Math.max(this.maxCombo, this.driftCombo);
          this.audio.playComboStep(this.driftCombo);
          this.spawnPopup(`×${this.driftCombo} DRIFT`, undefined, this.truckX, this.truckZ, 'cyan');
        }
      } else if (this.driftGraceTimer > 0) {
        this.driftBankValue += baseCoins * 0.45;
      }

      // Emit luscious snow spray bursting out the sides of the plow blade!
      const sprayCount = Math.min(6, Math.ceil(clearedAmt * 2.2) + (this.isDrifting ? 2 : 0));
      for (let i = 0; i < sprayCount; i++) {
        const side = Math.random() > 0.5 ? 1 : -1;
        const off = (Math.random() * 0.9 + 0.15) * bladeWidth * 0.5 * side;
        this.spawnParticle(
          bladeCenterX + nRightX * off,
          0.32,
          bladeCenterZ + nRightZ * off,
          nRightX * side * (3.2 + Math.random() * 3.8) + this.vx * 0.35,
          2.6 + Math.random() * 3.6,
          nRightZ * side * (3.2 + Math.random() * 3.8) + this.vz * 0.35,
          0.42 + Math.random() * 0.28,
          0.16 + Math.random() * 0.16,
          9.8,
          0xf4f9ff
        );
      }
      this.audio.playCoinTick(this.driftCombo);
    }

    // Drift combo grace countdown & banking
    if (!this.isDrifting && this.driftGraceTimer > 0) {
      this.driftGraceTimer -= dt;
      if (this.driftGraceTimer <= 0) {
        this.bankDriftCombo();
      }
    } else if (this.isDrifting && speedMag > 4.2) {
      this.driftGraceTimer = Math.max(this.driftGraceTimer, 1.3);
      // Tire roostertail spray when drifting
      if (Math.random() < 0.72) {
        const side = Math.random() > 0.5 ? 0.95 : -0.95;
        this.spawnParticle(
          this.truckX - nFwdX * 1.1 + nRightX * side,
          0.22,
          this.truckZ - nFwdZ * 1.1 + nRightZ * side,
          -this.vx * 0.25 + (Math.random() - 0.5) * 2.5,
          1.4 + Math.random() * 1.8,
          -this.vz * 0.25 + (Math.random() - 0.5) * 2.5,
          0.35 + Math.random() * 0.2,
          0.14 + Math.random() * 0.1,
          7.5,
          this.isBoosting ? 0xffd27a : 0xdcebf9
        );
      }
    }

    // Rear salt spreader crystals & exhaust puffs
    this.saltTimer -= dt;
    if (speedMag > 1.8 && this.saltTimer <= 0) {
      this.saltTimer = this.save.upgrades.salt >= 3 ? 0.045 : 0.085;
      const sx = this.truckX - nFwdX * 1.75;
      const sz = this.truckZ - nFwdZ * 1.75;
      this.spawnParticle(
        sx,
        0.5,
        sz,
        -nFwdX * 2.2 + (Math.random() - 0.5) * 4.2,
        1.2 + Math.random() * 1.4,
        -nFwdZ * 2.2 + (Math.random() - 0.5) * 4.2,
        0.38,
        0.09,
        8.5,
        this.save.upgrades.salt >= 4 ? 0x7fd8f5 : 0xffe8a3
      );
    }

    this.exhaustTimer -= dt;
    if (this.exhaustTimer <= 0) {
      this.exhaustTimer = this.isBoosting ? 0.04 : 0.14;
      const ex = this.truckX - nRightX * 0.82 - nFwdX * 0.34;
      const ez = this.truckZ - nRightZ * 0.82 - nFwdZ * 0.34;
      this.spawnParticle(
        ex,
        2.32,
        ez,
        (Math.random() - 0.5) * 0.6,
        2.0 + Math.random() * 0.8,
        (Math.random() - 0.5) * 0.6,
        0.65,
        this.isBoosting ? 0.24 : 0.15,
        -0.8,
        this.isBoosting ? 0xffa638 : 0xe8edf2
      );
    }

    // Flush snow updates smoothly
    this.flushSnowUpdates();
    this.checkDrivewaysAndVictory();
    this.updateGifts(dt);

    // Animate Hero Truck rig (wheels, steering, springy body roll/pitch, blade bounce, beacon)
    this.truck.root.position.set(this.truckX, 0, this.truckZ);
    this.truck.root.rotation.y = this.truckHeading;
    this.steerVisual = THREE.MathUtils.damp(this.steerVisual, steerInput * 0.45, 11, dt);
    this.truck.frontLeftPivot.rotation.y = this.steerVisual;
    this.truck.frontRightPivot.rotation.y = this.steerVisual;

    this.wheelSpin += forwardVel * dt * 2.1;
    for (const w of this.truck.wheels) {
      w.rotation.x = this.wheelSpin;
    }
    this.truck.saltSpinner.rotation.y += dt * (4 + speedMag * 1.1);
    this.truck.beaconGroup.rotation.y += dt * (this.isBoosting ? 12 : 7);

    const targetRoll = -THREE.MathUtils.clamp(lateralVel * 0.025 + steerInput * speedMag * 0.008, -0.14, 0.14);
    const targetPitch = THREE.MathUtils.clamp(-throttle * 0.045 + (clearedAmt > 0.05 ? 0.04 : 0), -0.07, 0.07);
    this.bodyRoll = THREE.MathUtils.damp(this.bodyRoll, targetRoll, 9, dt);
    this.bodyPitch = THREE.MathUtils.damp(this.bodyPitch, targetPitch, 9, dt);
    this.truck.bodyGroup.rotation.z = this.bodyRoll;
    this.truck.bodyGroup.rotation.x = this.bodyPitch;

    this.bladeBounce = THREE.MathUtils.damp(this.bladeBounce, clearedAmt > 0.02 ? Math.sin(this.elapsedTime * 34) * 0.035 : 0, 14, dt);
    this.truck.bladePivot.position.y = 0.42 + this.bladeBounce;

    // Smoothly damped isometric follow camera with subtle velocity look-ahead & FOV kick
    const lookTargetX = this.truckX + this.vx * 0.34;
    const lookTargetZ = this.truckZ + this.vz * 0.34;
    this.cameraLook.x = THREE.MathUtils.damp(this.cameraLook.x, lookTargetX, 6.2, dt);
    this.cameraLook.z = THREE.MathUtils.damp(this.cameraLook.z, lookTargetZ, 6.2, dt);
    this.cameraLook.y = 0.5;

    const camOff = this.isBoosting ? 29.2 : 27.2;
    this.cameraPos.x = THREE.MathUtils.damp(this.cameraPos.x, this.cameraLook.x + camOff, 4.5, dt);
    this.cameraPos.y = THREE.MathUtils.damp(this.cameraPos.y, camOff * 0.96, 4.5, dt);
    this.cameraPos.z = THREE.MathUtils.damp(this.cameraPos.z, this.cameraLook.z + camOff, 4.5, dt);

    this.shakeAmp = Math.max(0, this.shakeAmp - dt * 1.45);
    const sx = (Math.random() - 0.5) * this.shakeAmp;
    const sy = (Math.random() - 0.5) * this.shakeAmp * 0.7;
    this.camera.position.set(this.cameraPos.x + sx, this.cameraPos.y + sy, this.cameraPos.z - sx * 0.5);
    this.camera.lookAt(this.cameraLook);

    const targetFov = this.isBoosting ? 31.8 : this.isDrifting ? 30.2 : 29;
    this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 5, dt);
    this.camera.updateProjectionMatrix();

    // Keep tight directional shadow frustum centered near truck
    this.keyLight.position.set(this.cameraLook.x + 28, 44, this.cameraLook.z + 20);
    this.keyLight.target.position.set(this.cameraLook.x, 0, this.cameraLook.z);

    // Update ambient atmosphere
    this.updateSnowfall(dt);
    this.updateChimneys(dt);
    this.updateDrivewayBeacons(dt);
    this.updateParticles(dt);

    // Continuous procedural Web Audio
    this.audio.updateContinuous({
      active: true,
      speedRatio: speedMag / Math.max(1, maxSpeed),
      snowIntensity: Math.min(1, this.totalSnowClearedThisFrame * 0.85),
      driftIntensity: this.isDrifting ? Math.min(1, slipSpeed / 6.5) : 0,
      boosting: this.isBoosting,
      squall: this.squallActive,
    });

    // Throttled HUD & mini-map sync
    this.hudAccum += dt;
    if (this.hudAccum >= 0.08) {
      this.hudAccum = 0;
      this.emitHud(false);
    }
    this.minimapAccum += dt;
    if (this.minimapAccum >= 0.1) {
      this.minimapAccum = 0;
      this.renderMinimap();
    }
  }

  private sampleSnowDepth(wx: number, wz: number): number {
    const col = Math.floor(((wx + HALF_WORLD) / WORLD_SIZE) * (SNOW_GRID - 1));
    const row = Math.floor(((wz + HALF_WORLD) / WORLD_SIZE) * (SNOW_GRID - 1));
    if (col < 0 || col >= SNOW_GRID || row < 0 || row >= SNOW_GRID) return 0;
    const idx = row * SNOW_GRID + col;
    return this.isRoadCell[idx] ? this.snowDepth[idx] : 0;
  }

  private plowSnowSwath(cx: number, cz: number, rx: number, rz: number, width: number, speed: number): number {
    if (speed < 0.4) return 0;

    let clearedTotal = 0;
    const halfW = width * 0.5;
    const saltRadiusBonus = (this.save.upgrades.salt - 1) * 0.16;
    const effRadius = 1.05 + saltRadiusBonus;

    // 1. Update high-res RGBA canvas mask with smooth clear stroke along the blade!
    const samples = 5;
    const ctx = this.snowCtx;
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    for (let s = 0; s < samples; s++) {
      const t = (s / (samples - 1)) * 2 - 1;
      const wx = cx + rx * t * halfW;
      const wz = cz + rz * t * halfW;
      if (!isRoadAt(wx, wz)) continue;
      const u = ((wx + HALF_WORLD) / WORLD_SIZE) * SNOW_MASK_RES;
      const v = ((wz + HALF_WORLD) / WORLD_SIZE) * SNOW_MASK_RES;
      const pr = (effRadius / WORLD_SIZE) * SNOW_MASK_RES * 1.15;

      const grad = ctx.createRadialGradient(u, v, pr * 0.25, u, v, pr);
      grad.addColorStop(0, 'rgba(0,0,0,0.96)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(u, v, pr, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    this.snowTexDirty = true;

    // 2. Update 3D snow heightfield vertices & compute exact cleared snow amount
    const minCol = Math.max(0, Math.floor(((cx - halfW - 1.8 + HALF_WORLD) / WORLD_SIZE) * (SNOW_GRID - 1)));
    const maxCol = Math.min(SNOW_GRID - 1, Math.ceil(((cx + halfW + 1.8 + HALF_WORLD) / WORLD_SIZE) * (SNOW_GRID - 1)));
    const minRow = Math.max(0, Math.floor(((cz - halfW - 1.8 + HALF_WORLD) / WORLD_SIZE) * (SNOW_GRID - 1)));
    const maxRow = Math.min(SNOW_GRID - 1, Math.ceil(((cz + halfW + 1.8 + HALF_WORLD) / WORLD_SIZE) * (SNOW_GRID - 1)));

    const pos = this.snowGeo.attributes.position as THREE.BufferAttribute;

    for (let row = minRow; row <= maxRow; row++) {
      for (let col = minCol; col <= maxCol; col++) {
        const idx = row * SNOW_GRID + col;
        if (!this.isRoadCell[idx]) continue;

        const wx = pos.getX(idx);
        const wz = pos.getZ(idx);
        const dx = wx - cx;
        const dz = wz - cz;

        // Distance along blade right axis and perpendicular forward axis
        const alongBlade = dx * rx + dz * rz;
        const perp = dx * -rz + dz * rx;

        if (Math.abs(alongBlade) <= halfW + 0.55 + saltRadiusBonus && Math.abs(perp) <= effRadius) {
          const prev = this.snowDepth[idx];
          if (prev > 0.04) {
            const removed = prev * 0.92;
            this.snowDepth[idx] = Math.max(0, prev - removed);
            clearedTotal += removed;
            pos.setY(idx, 0.015 + this.snowDepth[idx] * 0.26);
            this.snowVertsDirty = true;
          }
        }
      }
    }

    return clearedTotal;
  }

  private applySquallDusting(dt: number): void {
    // Lightly re-dust a few random road cells during dramatic alpine squalls
    this.snowTickAccum += dt;
    if (this.snowTickAccum < 0.28) return;
    this.snowTickAccum = 0;

    const pos = this.snowGeo.attributes.position as THREE.BufferAttribute;
    const ctx = this.snowCtx;
    ctx.save();
    ctx.fillStyle = 'rgba(244, 249, 255, 0.12)';
    ctx.fillRect(0, 0, SNOW_MASK_RES, SNOW_MASK_RES);
    ctx.restore();
    this.snowTexDirty = true;

    for (let i = 0; i < this.isRoadCell.length; i++) {
      if (!this.isRoadCell[i]) continue;
      if (this.snowDepth[i] < 0.4 && Math.random() < 0.03) {
        this.snowDepth[i] = Math.min(this.initialRoadDepth[i], this.snowDepth[i] + 0.18);
        pos.setY(i, 0.04 + this.snowDepth[i] * 0.26);
        this.snowVertsDirty = true;
      }
    }
  }

  private flushSnowUpdates(): void {
    if (this.snowVertsDirty) {
      const pos = this.snowGeo.attributes.position as THREE.BufferAttribute;
      pos.needsUpdate = true;
      this.snowGeo.computeVertexNormals();
      this.snowVertsDirty = false;
    }
    if (this.snowTexDirty) {
      this.snowMaskTex.needsUpdate = true;
      this.snowTexDirty = false;
    }
  }

  private checkDrivewaysAndVictory(): void {
    let totalCleared = 0;
    for (let i = 0; i < this.isRoadCell.length; i++) {
      if (!this.isRoadCell[i]) continue;
      if (this.snowDepth[i] <= 0.18) totalCleared++;
    }
    this.snowClearedPct = Math.min(100, (totalCleared / this.totalRoadCells) * 100);

    // Check individual priority driveways
    for (const dv of this.drivewayVisuals) {
      if (dv.cleared) continue;
      let clean = 0;
      for (const idx of dv.cellIndices) {
        if (this.snowDepth[idx] <= 0.22) clean++;
      }
      if (clean / dv.totalCells >= 0.8) {
        dv.cleared = true;
        dv.beacon.visible = false;
        (dv.ring.material as THREE.MeshBasicMaterial).color.setHex(0x45c486);
        (dv.ring.material as THREE.MeshBasicMaterial).opacity = 0.25;

        const zone = DRIVEWAY_ZONES.find((z) => z.id === dv.zoneId);
        if (zone) {
          const reward = Math.round(zone.reward * (1 + (this.save.upgrades.salt - 1) * 0.25));
          this.awardCoins(reward, false);
          this.score += reward * 4;
          this.boostCharge = Math.min(1, this.boostCharge + 0.45);
          this.audio.playDrivewayClear();
          this.burstParticles(zone.x, 1.2, zone.z, 26, 0xf5c542, 7.2, 6.0);
          this.spawnPopup(`${zone.name}`, `+$${reward} Cleared!`, zone.x, zone.z, 'gold');
        }
      }
    }

    // Victory condition in Shift mode
    if (this.mode === 'shift' && this.snowClearedPct >= this.targetPct) {
      this.finishShift(true);
    }
  }

  private finishShift(victory: boolean): void {
    this.bankDriftCombo();
    this.keys.clear();

    if (victory) {
      this.bonusPerfect = this.snowClearedPct >= 95;
      const shiftBonus = 200 + this.shift * 80 + (this.bonusPerfect ? 250 : 0) + Math.floor(this.timeRemaining * 4);
      this.awardCoins(shiftBonus, false);
      this.score += shiftBonus * 2;
      this.save.highestShift = Math.max(this.save.highestShift, this.shift + 1);
      this.audio.playVictoryFanfare();
      this.phase = 'victory';
    } else {
      this.audio.playShiftEnd();
      this.phase = 'gameover';
    }

    if (this.score > this.save.bestScore) {
      this.save.bestScore = this.score;
    }
    persistSave(this.save);
    this.emitHud(true);
  }

  private bankDriftCombo(): void {
    if (this.driftBankValue >= 4 && this.driftCombo >= 2) {
      const magMult = 1 + (this.save.upgrades.magnet - 1) * 0.12;
      const bonus = Math.round(this.driftBankValue * this.driftCombo * 0.72 * magMult);
      this.awardCoins(bonus, false);
      this.score += bonus * 3;
      this.audio.playComboBank(this.driftCombo);
      this.burstParticles(this.truckX, 1.4, this.truckZ, 20, 0xf5c542, 5.8, 5.2);
      this.spawnPopup(`+$${bonus}`, `×${this.driftCombo} Drift Bank!`, this.truckX, this.truckZ, 'amber');
    }
    this.driftCombo = 1;
    this.driftChargeProgress = 0;
    this.driftBankValue = 0;
    this.driftGraceTimer = 0;
    this.audio.resetComboStep();
  }

  private awardCoins(amount: number, fractional: boolean): void {
    if (fractional) {
      this.shiftCoins += amount;
      const whole = Math.floor(this.shiftCoins);
      const prevWhole = Math.floor(this.shiftCoins - amount);
      const delta = whole - prevWhole;
      if (delta > 0) {
        this.save.coins += delta;
      }
    } else {
      const rounded = Math.round(amount);
      this.shiftCoins += rounded;
      this.save.coins += rounded;
    }
  }

  private updateGifts(dt: number): void {
    const magnetRange = 2.6 + (this.save.upgrades.magnet - 1) * 1.4;
    let activeCount = 0;

    for (const g of this.gifts) {
      if (!g.active) continue;
      activeCount++;
      g.bobPhase += dt * 3.1;
      g.group.rotation.y += dt * 1.4;
      g.group.position.y = Math.sin(g.bobPhase) * 0.18;

      const dx = this.truckX - g.x;
      const dz = this.truckZ - g.z;
      const dist = Math.hypot(dx, dz);

      if (dist < magnetRange) {
        const pull = 12 * dt;
        g.x += (dx / Math.max(0.1, dist)) * pull;
        g.z += (dz / Math.max(0.1, dist)) * pull;
        g.group.position.x = g.x;
        g.group.position.z = g.z;
      }

      if (dist < 1.8) {
        g.active = false;
        g.group.visible = false;
        this.awardCoins(g.value, false);
        this.score += g.value * 3;
        this.boostCharge = Math.min(1, this.boostCharge + 0.5);
        this.audio.playPickup();
        this.burstParticles(g.x, 1.0, g.z, 22, 0xf5c542, 6.4, 5.2);
        this.spawnPopup(`+$${g.value}`, 'Gift Bonus!', g.x, g.z, 'gold');
      }
    }

    if (activeCount < 3) {
      this.giftSpawnTimer -= dt;
      if (this.giftSpawnTimer <= 0) {
        this.giftSpawnTimer = 8.5;
        const inactive = this.gifts.find((g) => !g.active);
        if (inactive) {
          const spots: [number, number][] = [
            [-18, -14], [18, -14], [-18, 14], [18, 14],
            [0, -18], [0, 18], [18, 0], [-18, 0],
            [5, 5], [-5, -5],
          ];
          const pick = spots[Math.floor(Math.random() * spots.length)];
          inactive.x = pick[0];
          inactive.z = pick[1];
          inactive.active = true;
          inactive.group.visible = true;
          inactive.group.position.set(pick[0], 0, pick[1]);
        }
      }
    }
  }

  private updateDrivewayBeacons(dt: number): void {
    for (let i = 0; i < this.drivewayVisuals.length; i++) {
      const dv = this.drivewayVisuals[i];
      if (dv.cleared) continue;
      dv.beacon.rotation.y += dt * 1.8;
      dv.beacon.position.y = 2.4 + Math.sin(this.elapsedTime * 2.8 + i) * 0.28;
    }
  }

  private updateSnowfall(dt: number): void {
    const pos = this.snowPoints.geometry.attributes.position as THREE.BufferAttribute;
    const arr = this.snowPointPositions;
    const windX = this.squallActive ? -4.8 : -0.85;
    const windZ = this.squallActive ? 2.4 : 0.45;
    const speedMult = this.squallActive ? 2.1 : 1.0;

    for (let i = 0; i < SNOWFLAKE_COUNT; i++) {
      const idx = i * 3;
      arr[idx] += (windX + Math.sin(this.elapsedTime * 1.1 + i) * 0.45) * dt;
      arr[idx + 1] -= this.snowPointSpeeds[i] * speedMult * dt;
      arr[idx + 2] += windZ * dt;

      if (arr[idx + 1] < 0) {
        arr[idx] = (Math.random() - 0.5) * 68;
        arr[idx + 1] = 22 + Math.random() * 4;
        arr[idx + 2] = (Math.random() - 0.5) * 68;
      }
    }
    pos.needsUpdate = true;
  }

  private updateChimneys(dt: number): void {
    for (const c of this.chimneys) {
      c.timer -= dt;
      if (c.timer <= 0) {
        c.timer = 0.28 + Math.random() * 0.18;
        this.spawnParticle(
          c.x,
          c.y,
          c.z,
          -0.55 + (Math.random() - 0.5) * 0.35,
          1.45 + Math.random() * 0.45,
          0.35 + (Math.random() - 0.5) * 0.35,
          1.6,
          0.26 + Math.random() * 0.1,
          -0.25,
          0xf2f4f7
        );
      }
    }
  }

  private spawnParticle(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    maxLife: number,
    size: number,
    gravity: number,
    hex: number
  ): void {
    const p = this.particles[this.particleWriteIdx];
    this.particleWriteIdx = (this.particleWriteIdx + 1) % MAX_PARTICLES;
    p.active = true;
    p.x = x;
    p.y = y;
    p.z = z;
    p.vx = vx;
    p.vy = vy;
    p.vz = vz;
    p.life = maxLife;
    p.maxLife = maxLife;
    p.size = size;
    p.gravity = gravity;
    p.color.setHex(hex);
  }

  private burstParticles(x: number, y: number, z: number, count: number, hex: number, speed: number, lift: number): void {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = speed * (0.4 + Math.random() * 0.65);
      this.spawnParticle(
        x,
        y,
        z,
        Math.cos(ang) * spd,
        lift * (0.55 + Math.random() * 0.6),
        Math.sin(ang) * spd,
        0.55 + Math.random() * 0.35,
        0.16 + Math.random() * 0.14,
        10.5,
        hex
      );
    }
  }

  private updateParticles(dt: number): void {
    let any = false;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      any = true;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        _mat4.makeScale(0, 0, 0);
        this.particleMesh.setMatrixAt(i, _mat4);
        continue;
      }

      p.vy -= p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.y < 0.08 && p.gravity > 0) {
        p.y = 0.08;
        p.vy *= -0.25;
        p.vx *= 0.7;
        p.vz *= 0.7;
      }

      const lifeRatio = p.life / p.maxLife;
      const sc = p.size * (p.gravity < 0 ? 1 + (1 - lifeRatio) * 1.4 : lifeRatio * 1.15);
      _vec3.set(p.x, p.y, p.z);
      _euler.set(lifeRatio * 3, lifeRatio * 2, 0);
      _quat.setFromEuler(_euler);
      _vec3b.set(sc, sc, sc);
      _mat4.compose(_vec3, _quat, _vec3b);
      this.particleMesh.setMatrixAt(i, _mat4);
      this.particleMesh.setColorAt(i, p.color);
    }
    if (any) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
      if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
    }
  }

  private spawnPopup(
    text: string,
    subText: string | undefined,
    worldX: number,
    worldZ: number,
    color: FloatingPopup['color']
  ): void {
    _vec3.set(worldX, 2.3, worldZ);
    _vec3.project(this.camera);
    const x = Math.max(14, Math.min(86, (_vec3.x * 0.5 + 0.5) * 100));
    const y = Math.max(16, Math.min(76, (-_vec3.y * 0.5 + 0.5) * 100));
    const id = this.popupNextId++;
    this.popups = [...this.popups.slice(-5), { id, text, subText, x, y, color }];
    window.setTimeout(() => {
      this.popups = this.popups.filter((p) => p.id !== id);
    }, 1150);
  }

  private renderMinimap(): void {
    const ctx = this.minimapCtx;
    const canvas = this.minimapCanvas;
    if (!ctx || !canvas) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Soft alpine pine backdrop
    ctx.fillStyle = '#1b2b38';
    ctx.fillRect(0, 0, w, h);

    // Draw road cells (white = snow remaining, slate = cleared!)
    const cellW = w / SNOW_GRID;
    const cellH = h / SNOW_GRID;
    for (let row = 0; row < SNOW_GRID; row++) {
      for (let col = 0; col < SNOW_GRID; col++) {
        const idx = row * SNOW_GRID + col;
        if (!this.isRoadCell[idx]) continue;
        const depth = this.snowDepth[idx];
        ctx.fillStyle = depth <= 0.18 ? '#3e5263' : '#e8f1fa';
        ctx.fillRect(col * cellW, row * cellH, cellW + 0.6, cellH + 0.6);
      }
    }

    // Priority driveways beacons
    for (const dv of this.drivewayVisuals) {
      if (dv.cleared) continue;
      const zone = DRIVEWAY_ZONES.find((z) => z.id === dv.zoneId);
      if (!zone) continue;
      const mx = ((zone.x + HALF_WORLD) / WORLD_SIZE) * w;
      const my = ((zone.z + HALF_WORLD) / WORLD_SIZE) * h;
      ctx.fillStyle = '#f5b841';
      ctx.beginPath();
      ctx.arc(mx, my, 3.6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Gift pickups
    for (const g of this.gifts) {
      if (!g.active) continue;
      const mx = ((g.x + HALF_WORLD) / WORLD_SIZE) * w;
      const my = ((g.z + HALF_WORLD) / WORLD_SIZE) * h;
      ctx.fillStyle = '#ff6b5e';
      ctx.beginPath();
      ctx.arc(mx, my, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Player truck directional chevron
    const tx = ((this.truckX + HALF_WORLD) / WORLD_SIZE) * w;
    const ty = ((this.truckZ + HALF_WORLD) / WORLD_SIZE) * h;
    ctx.save();
    ctx.translate(tx, ty);
    ctx.rotate(-this.truckHeading + Math.PI);
    ctx.fillStyle = '#f07c24';
    ctx.beginPath();
    ctx.moveTo(0, -5.2);
    ctx.lineTo(4.0, 4.2);
    ctx.lineTo(0, 2.0);
    ctx.lineTo(-4.0, 4.2);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  private emitHud(force: boolean): void {
    if (this.disposed && !force) return;
    const speedKmh = Math.round(Math.hypot(this.vx, this.vz) * 3.1);
    const drivewaysCleared = this.drivewayVisuals.filter((d) => d.cleared).length;
    const canQuickBuy = UPGRADE_DEFS.some((def) => {
      const lv = this.save.upgrades[def.id];
      return lv < def.maxLevel && this.save.coins >= def.costs[lv - 1];
    });

    this.onHudUpdate({
      phase: this.phase,
      mode: this.mode,
      shift: this.shift,
      timeRemaining: this.timeRemaining,
      snowClearedPct: this.snowClearedPct,
      targetPct: this.targetPct,
      score: this.score,
      coins: this.save.coins,
      shiftCoins: Math.floor(this.shiftCoins),
      speedKmh,
      boostCharge: this.boostCharge,
      isBoosting: this.isBoosting,
      isDrifting: this.isDrifting,
      driftCombo: this.driftCombo,
      driftBankValue: Math.floor(this.driftBankValue),
      driftGracePct: Math.max(0, Math.min(1, this.driftGraceTimer / 1.75)),
      drivewaysCleared,
      drivewaysTotal: this.drivewayVisuals.length,
      maxCombo: this.maxCombo,
      bestScore: this.save.bestScore,
      upgrades: { ...this.save.upgrades },
      selectedPaint: this.save.selectedPaint,
      unlockedPaints: [...this.save.unlockedPaints],
      muted: this.save.muted,
      squallActive: this.squallActive,
      canQuickBuy,
      popups: this.popups,
      bonusPerfect: this.bonusPerfect,
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);

    window.removeEventListener('keydown', this.keyDownHandler);
    window.removeEventListener('keyup', this.keyUpHandler);
    window.removeEventListener('blur', this.blurHandler);
    window.removeEventListener('resize', this.resizeHandler);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.contextLostHandler);

    this.audio.dispose();
    this.textures.dispose();
    this.snowMaskTex.dispose();
    this.renderer.dispose();

    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
