import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { soundEngine } from './audio';
import {
  buildPerimeterNature,
  buildSignalRig,
  buildStationComplex,
  buildStylizedTrain,
  buildSwitchRig,
  type BuiltPlatformRig,
  type BuiltSignalRig,
  type BuiltSwitchRig,
  type BuiltTrainRig,
} from './models';
import {
  advanceToNextShift,
  createInitialSimulation,
  dispatchPlatformNow,
  evaluatePolylineSpline,
  setPlatformArrivalInterval,
  setPlatformDwellDuration,
  stepSimulation,
  togglePlatformBoardingPaused,
  togglePlatformHold,
  toggleSignalInState,
  toggleSwitchInState,
  TRACK_SEGMENTS,
  TRAIN_BLUEPRINTS,
  unlockOrDeployTrainInState,
  upgradeFacilityInState,
  upgradePlatformInState,
} from './railwayNetwork';
import { createProceduralTextures, type ProceduralTextureSet } from './textures';
import type {
  FacilityId,
  GamePhase,
  GameSnapshot,
  PlatformId,
  SignalId,
  SwitchId,
} from './types';

export interface SceneCallbacks {
  onSnapshot: (snap: GameSnapshot) => void;
  onSelectContext?: (kind: 'platform' | 'train' | 'switch' | 'signal' | 'facility', id: string) => void;
}

const _pos = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _side = new THREE.Vector3();
const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

type CommuterStage =
  | 'road_to_entrance'
  | 'to_ticket_queue'
  | 'to_lounge'
  | 'to_platform'
  | 'boarding';

interface Waypoint {
  x: number;
  z: number;
}

interface CommuterAgent {
  x: number;
  z: number;
  waypoints: Waypoint[];
  speed: number;
  phase: number;
  waitTimer: number;
  stage: CommuterStage;
  platformId: PlatformId;
}

interface PuffParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  scale: number;
  color: number;
}

interface CoinPopupSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  life: number;
  maxLife: number;
  star: THREE.Sprite;
  label: THREE.Sprite;
}

function bevelBox(w: number, h: number, d: number): THREE.BufferGeometry {
  return new THREE.BoxGeometry(w, h, d);
}

export class RailwaySceneController {
  private container: HTMLElement;
  private callbacks: SceneCallbacks;
  private sim: GameSnapshot;
  private isSoftwareGl: boolean;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.OrthographicCamera;
  private controls: OrbitControls;
  private textures: ProceduralTextureSet;

  private trainRigs = new Map<string, BuiltTrainRig>();
  private trainDoorOpen = new Map<string, number>();
  private switchRigs = new Map<SwitchId, BuiltSwitchRig>();
  private signalRigs = new Map<SignalId, BuiltSignalRig>();
  private platformRigs: Record<PlatformId, BuiltPlatformRig>;
  private ticketProgressRings: THREE.Mesh[] = [];
  private thoughtSprites: { sprite: THREE.Sprite; baseY: number }[] = [];
  private interactables: THREE.Object3D[] = [];

  // 120 Instanced blocky voxel/toy commuters (~0.8 tall) with animated legs & arms
  private commuterAgents: CommuterAgent[] = [];
  private commuterTorsoInst: THREE.InstancedMesh;
  private commuterHeadInst: THREE.InstancedMesh;
  private commuterHairInst: THREE.InstancedMesh;
  private commuterLegLInst: THREE.InstancedMesh;
  private commuterLegRInst: THREE.InstancedMesh;
  private commuterArmLInst: THREE.InstancedMesh;
  private commuterArmRInst: THREE.InstancedMesh;
  private commuterShadowInst: THREE.InstancedMesh;

  // Pooled particle & coin burst FX
  private particlePool: PuffParticle[] = [];
  private particleCursor = 0;
  private particleInst: THREE.InstancedMesh;
  private coinPopups: CoinPopupSlot[] = [];
  private coinPopupCursor = 0;
  private idleFxTimer = 0;

  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private pointerDownPos = { x: 0, y: 0 };
  private lastTapTime = 0;
  private lastTapPos = { x: 0, y: 0 };

  private frameId = 0;
  private lastTime = performance.now();
  private lastUiEmit = 0;
  private hitstopTimer = 0;
  private cameraTrauma = 0;
  private cameraResetActive = false;
  private disposed = false;

  // Fixed isometric angle: yaw 45 deg, pitch ~32.8 deg, mobile portrait first
  private readonly camIsoOffset = new THREE.Vector3(37, 31.5, 37);
  private defaultCamPos = new THREE.Vector3(36, 32, 36);
  private defaultTarget = new THREE.Vector3(-1, 0.5, 4.5);
  private currentFrustumSize = 34;
  private hasUserPanned = false;
  private resizeObserver: ResizeObserver;

  constructor(container: HTMLElement, callbacks: SceneCallbacks, initialPhase: GamePhase = 'title') {
    this.container = container;
    this.callbacks = callbacks;
    this.sim = createInitialSimulation(1);
    this.sim.phase = initialPhase;

    // 1. Software WebGL probe
    this.isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    // 2. Renderer setup (pixelRatio <= 2, one soft-shadow light)
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.04;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    this.container.appendChild(this.renderer.domElement);

    // 3. Bright toy daylight scene & soft horizon
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xc5e8f7);
    this.scene.fog = new THREE.Fog(0xc5e8f7, 175, 310);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.5;
    pmrem.dispose();

    // 4. Fixed Isometric Orthographic Camera (yaw 45°, pitch 32.8°, no rotation)
    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    const aspect = w / h;
    this.syncDefaultPose(aspect);
    this.currentFrustumSize = this.computeFrustumSize(aspect);
    this.camera = new THREE.OrthographicCamera(
      (-this.currentFrustumSize * aspect) / 2,
      (this.currentFrustumSize * aspect) / 2,
      this.currentFrustumSize / 2,
      -this.currentFrustumSize / 2,
      0.5,
      220
    );
    this.camera.position.copy(this.defaultCamPos);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.copy(this.defaultTarget);
    this.controls.enableRotate = false;
    this.controls.enablePan = true;
    this.controls.screenSpacePanning = true;
    this.controls.enableZoom = true;
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.08;
    this.controls.minZoom = 0.6;
    this.controls.maxZoom = 2.6;
    this.controls.touches = {
      ONE: THREE.TOUCH.PAN,
      TWO: THREE.TOUCH.DOLLY_PAN,
    };
    const fixedPolar = Math.atan2(
      Math.hypot(
        this.defaultCamPos.x - this.defaultTarget.x,
        this.defaultCamPos.z - this.defaultTarget.z
      ),
      this.defaultCamPos.y - this.defaultTarget.y
    );
    this.controls.minPolarAngle = fixedPolar;
    this.controls.maxPolarAngle = fixedPolar;
    this.controls.minAzimuthAngle = Math.PI / 4;
    this.controls.maxAzimuthAngle = Math.PI / 4;
    this.controls.addEventListener('start', () => {
      this.cameraResetActive = false;
      this.hasUserPanned = true;
    });
    this.controls.update();

    // 5. Warm Sun from Top-Left + Cool/Neutral Hemisphere Fill
    const hemi = new THREE.HemisphereLight(0xffffff, 0xdbeafe, 1.05);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff5e4, 1.25);
    sun.position.set(-28, 48, 22);
    sun.castShadow = !this.isSoftwareGl;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.radius = 4;
    sun.shadow.camera.left = -45;
    sun.shadow.camera.right = 45;
    sun.shadow.camera.top = 42;
    sun.shadow.camera.bottom = -42;
    sun.shadow.camera.near = 10;
    sun.shadow.camera.far = 125;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.02;
    this.scene.add(sun);

    const fill = new THREE.DirectionalLight(0xe0f2fe, 0.32);
    fill.position.set(34, 20, -26);
    this.scene.add(fill);

    // 6. Procedural Textures & Toy Station Diorama
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createProceduralTextures(maxAniso);

    const station = buildStationComplex(this.textures, !this.isSoftwareGl);
    this.scene.add(station.root);
    this.platformRigs = station.platforms;
    this.ticketProgressRings = station.ticketProgressRings;
    this.thoughtSprites = station.thoughtSprites.map((sprite) => ({
      sprite,
      baseY: sprite.position.y,
    }));
    this.interactables.push(...station.facilityHitboxes, ...station.platformHitboxes);

    this.scene.add(buildPerimeterNature(!this.isSoftwareGl));
    this.buildRailwayTracksGeometry();

    // 7. Interactive Switches & Signals
    for (const sw of this.sim.switches) {
      const rig = buildSwitchRig(sw.id, sw.position);
      this.scene.add(rig.root);
      this.switchRigs.set(sw.id, rig);
      this.interactables.push(rig.hitbox);
    }

    for (const sig of this.sim.signals) {
      const rig = buildSignalRig(sig.id, sig.position);
      this.scene.add(rig.root);
      this.signalRigs.set(sig.id, rig);
      this.interactables.push(rig.hitbox);
    }

    // 8. 4 Toy Train Rigs
    for (const bp of TRAIN_BLUEPRINTS) {
      const rig = buildStylizedTrain(bp, this.textures, !this.isSoftwareGl);
      rig.root.visible = false;
      this.scene.add(rig.root);
      this.trainRigs.set(bp.id, rig);
      this.trainDoorOpen.set(bp.id, 0);
      this.interactables.push(rig.hitbox);
    }

    // 9. 120 Blocky Toy People (~0.8 tall, cube head + hair/cap, torso, swinging arms & legs)
    const commuterCount = 120;
    const matPersonWhite = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.78 });
    this.commuterLegLInst = new THREE.InstancedMesh(bevelBox(0.1, 0.24, 0.1), matPersonWhite, commuterCount);
    this.commuterLegRInst = new THREE.InstancedMesh(bevelBox(0.1, 0.24, 0.1), matPersonWhite, commuterCount);
    this.commuterTorsoInst = new THREE.InstancedMesh(bevelBox(0.26, 0.27, 0.16), matPersonWhite, commuterCount);
    this.commuterArmLInst = new THREE.InstancedMesh(bevelBox(0.08, 0.22, 0.08), matPersonWhite, commuterCount);
    this.commuterArmRInst = new THREE.InstancedMesh(bevelBox(0.08, 0.22, 0.08), matPersonWhite, commuterCount);
    this.commuterHeadInst = new THREE.InstancedMesh(bevelBox(0.22, 0.22, 0.22), matPersonWhite, commuterCount);
    this.commuterHairInst = new THREE.InstancedMesh(bevelBox(0.24, 0.08, 0.24), matPersonWhite, commuterCount);

    const shadowGeo = new THREE.CircleGeometry(0.22, 10);
    shadowGeo.rotateX(-Math.PI / 2);
    this.commuterShadowInst = new THREE.InstancedMesh(
      shadowGeo,
      new THREE.MeshBasicMaterial({ color: 0x0f172a, transparent: true, opacity: 0.14, depthWrite: false }),
      commuterCount
    );

    const instList = [
      this.commuterShadowInst,
      this.commuterLegLInst,
      this.commuterLegRInst,
      this.commuterTorsoInst,
      this.commuterArmLInst,
      this.commuterArmRInst,
      this.commuterHeadInst,
      this.commuterHairInst,
    ];
    for (const inst of instList) {
      inst.frustumCulled = false;
      this.scene.add(inst);
    }
    this.initCommuterAgents(commuterCount);

    // 10. Pooled Particle Pool + Pooled Star-Burst & "+N" Coin Popups
    const maxParticles = 64;
    this.particleInst = new THREE.InstancedMesh(
      new THREE.IcosahedronGeometry(0.26, 0),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 }),
      maxParticles
    );
    this.particleInst.frustumCulled = false;
    this.scene.add(this.particleInst);
    for (let i = 0; i < maxParticles; i++) {
      this.particlePool.push({
        active: false,
        x: 0,
        y: -50,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        scale: 0,
        color: 0xffffff,
      });
    }

    for (let i = 0; i < 16; i++) {
      const star = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: this.textures.starBurst, transparent: true })
      );
      const label = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: this.textures.getCoinPopupTexture(10), transparent: true })
      );
      star.visible = false;
      label.visible = false;
      this.scene.add(star, label);
      this.coinPopups.push({
        active: false,
        x: 0,
        y: 0,
        z: 0,
        life: 0,
        maxLife: 1.0,
        star,
        label,
      });
    }

    // 11. Pre-warm GPU shaders
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // 12. ResizeObserver & Pointer/Touch Input (including double-tap/double-click reset)
    this.renderer.setSize(w, h);
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);

    this.renderer.domElement.addEventListener('pointerdown', this.onPointerDown);
    this.renderer.domElement.addEventListener('pointerup', this.onPointerUp);
    this.renderer.domElement.addEventListener('dblclick', this.onDoubleClick);

    this.syncVisualsFromState(0.016);
    this.emitSnapshot(true);
    this.scheduleNextTick();
  }

  private syncDefaultPose(aspect: number): void {
    if (aspect < 1.0) {
      this.defaultTarget.set(3.0, 0.5, 9.2);
    } else {
      this.defaultTarget.set(-1, 0.5, 4.5);
    }
    this.defaultCamPos.copy(this.defaultTarget).add(this.camIsoOffset);
  }

  private computeFrustumSize(aspect: number): number {
    // Mobile portrait first: fit full ~44u station width cleanly at default zoom
    if (aspect < 1.0) {
      return Math.min(72, 33.5 / Math.max(aspect, 0.45));
    }
    return 33.5;
  }

  private buildRailwayTracksGeometry(): void {
    const railMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.28,
      metalness: 0.7,
    });
    const concreteCurbMat = new THREE.MeshStandardMaterial({
      color: 0x5a7a82,
      roughness: 0.86,
    });
    const sleeperMat = new THREE.MeshStandardMaterial({
      color: 0x7b4b5c,
      roughness: 0.84,
    });

    const sleeperTransforms: { pos: THREE.Vector3; yaw: number }[] = [];

    for (const seg of Object.values(TRACK_SEGMENTS)) {
      const sampleCount = Math.max(12, Math.round(seg.length * 1.4));
      const leftPts: THREE.Vector3[] = [];
      const rightPts: THREE.Vector3[] = [];
      const centerPts: THREE.Vector3[] = [];

      for (let i = 0; i <= sampleCount; i++) {
        const t = i / sampleCount;
        const { pos, dir } = evaluatePolylineSpline(seg.points, t);
        _pos.set(pos.x, pos.y + 0.16, pos.z);
        _dir.set(dir.x, dir.y, dir.z).normalize();
        _side.crossVectors(_dir, _up).normalize();

        centerPts.push(new THREE.Vector3(pos.x, pos.y + 0.05, pos.z));
        leftPts.push(_pos.clone().addScaledVector(_side, -0.4));
        rightPts.push(_pos.clone().addScaledVector(_side, 0.4));
      }

      const leftCurve = new THREE.CatmullRomCurve3(leftPts);
      const rightCurve = new THREE.CatmullRomCurve3(rightPts);
      const centerCurve = new THREE.CatmullRomCurve3(centerPts);

      const tubeSegs = Math.max(10, Math.round(seg.length * 1.2));
      const leftRail = new THREE.Mesh(new THREE.TubeGeometry(leftCurve, tubeSegs, 0.06, 5, false), railMat);
      const rightRail = new THREE.Mesh(new THREE.TubeGeometry(rightCurve, tubeSegs, 0.06, 5, false), railMat);
      const curbBed = new THREE.Mesh(new THREE.TubeGeometry(centerCurve, tubeSegs, 0.84, 6, false), concreteCurbMat);
      curbBed.scale.set(1, 0.11, 1);
      curbBed.receiveShadow = true;

      this.scene.add(curbBed, leftRail, rightRail);

      const sleeperCount = Math.max(3, Math.floor(seg.length / 0.85));
      for (let s = 0; s < sleeperCount; s++) {
        const t = (s + 0.5) / sleeperCount;
        const { pos, dir } = evaluatePolylineSpline(seg.points, t);
        sleeperTransforms.push({
          pos: new THREE.Vector3(pos.x, pos.y + 0.095, pos.z),
          yaw: Math.atan2(dir.x, dir.z),
        });
      }
    }

    const sleeperInst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1.24, 0.07, 0.24),
      sleeperMat,
      sleeperTransforms.length
    );
    sleeperTransforms.forEach((st, idx) => {
      _dummy.position.copy(st.pos);
      _dummy.rotation.set(0, st.yaw, 0);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      sleeperInst.setMatrixAt(idx, _dummy.matrix);
    });
    sleeperInst.instanceMatrix.needsUpdate = true;
    sleeperInst.computeBoundingSphere();
    this.scene.add(sleeperInst);
  }

  private buildPathToStage(
    fromX: number,
    fromZ: number,
    targetStage: CommuterStage,
    agentIdx: number,
    platformId: PlatformId
  ): Waypoint[] {
    const kioskXs = [-7.8, -6.1, -4.4, -1.3, 1.3, 4.4, 6.1, 7.8];
    const gateXs = [-5.4, -3.4, -1.2, 1.2, 3.4, 5.4];
    const wps: Waypoint[] = [];

    if (targetStage === 'to_ticket_queue') {
      // Road -> Crosswalk -> Glass Entrance Door -> Ticket Kiosk/Counter
      if (fromZ > 22.0) {
        wps.push({ x: (Math.random() - 0.5) * 2.2, z: 24.4 });
        wps.push({ x: (Math.random() - 0.5) * 2.2, z: 21.1 });
      }
      wps.push({ x: kioskXs[agentIdx % kioskXs.length] + (Math.random() - 0.5) * 0.4, z: 16.4 + Math.random() * 1.2 });
    } else if (targetStage === 'to_lounge') {
      const destChoice = agentIdx % 5;
      if (destChoice === 0) {
        // Cafe via open doorway at x = -9.6, z = 12.1
        wps.push({ x: -9.5, z: 13.0 });
        wps.push({ x: -9.5, z: 11.2 });
        wps.push({ x: -12.5 - Math.random() * 4.5, z: 5.2 + Math.random() * 4.5 });
      } else if (destChoice === 1) {
        // Shop via open doorway at x = +9.6, z = 12.1
        wps.push({ x: 9.5, z: 13.0 });
        wps.push({ x: 9.5, z: 11.2 });
        wps.push({ x: 11.0 + Math.random() * 3.5, z: 5.2 + Math.random() * 4.5 });
      } else {
        // Central Waiting Hall (open front at z = 12.1)
        const aisleXs = [-6.2, -2.1, 2.1, 6.2];
        wps.push({ x: aisleXs[agentIdx % aisleXs.length] + (Math.random() - 0.5) * 0.6, z: 7.2 + Math.random() * 3.4 });
      }
    } else if (targetStage === 'to_platform') {
      // Exit Cafe/Shop through doorway back to central hall, then through turnstiles
      if (fromX < -8.2) {
        wps.push({ x: -9.5, z: 11.2 });
        wps.push({ x: -6.2, z: 10.6 });
      } else if (fromX > 8.2) {
        wps.push({ x: 9.5, z: 11.2 });
        wps.push({ x: 6.2, z: 10.6 });
      }
      const gx = gateXs[agentIdx % gateXs.length];
      wps.push({ x: gx, z: 2.25 });
      const pz = platformId === 'p1' ? 0.4 : platformId === 'p2' ? -5.35 : -11.95;
      if (platformId !== 'p1') {
        // Walk along Platform 1 to end stairs before crossing to P2/P3
        const endX = agentIdx % 2 === 0 ? -15.4 : 15.4;
        wps.push({ x: endX, z: 0.4 });
        wps.push({ x: endX, z: pz });
      }
      wps.push({ x: -10 + Math.random() * 20, z: pz + (Math.random() - 0.5) * 0.6 });
    } else if (targetStage === 'boarding') {
      const pz = platformId === 'p1' ? -0.9 : platformId === 'p2' ? -6.65 : -13.25;
      wps.push({ x: Math.max(-8, Math.min(8, fromX)), z: pz });
    } else {
      // Respawn at road / bus stop
      wps.push({ x: (Math.random() - 0.5) * 2.2, z: 24.8 });
      wps.push({ x: (Math.random() - 0.5) * 2.2, z: 21.1 });
    }
    return wps;
  }

  private initCommuterAgents(count: number): void {
    const shirtPalette = [0xef8a23, 0x2b3a78, 0xc0262d, 0x10b981, 0xfacc15, 0x8b5cf6, 0x38bdf8, 0xec4899];
    const skinPalette = [0xfcd5b5, 0xf1b98a, 0xd68d5b, 0x8d5524];
    const legPalette = [0x1e293b, 0x334155, 0x475569, 0x1e3a8a, 0x7c2d12];
    const hairPalette = [0x1e293b, 0x78350f, 0xfacc15, 0x94a3b8, 0xb91c1c, 0x451a03];
    const platforms: PlatformId[] = ['p1', 'p2', 'p3'];
    const stages: CommuterStage[] = [
      'road_to_entrance',
      'to_ticket_queue',
      'to_lounge',
      'to_platform',
      'to_platform',
    ];

    for (let i = 0; i < count; i++) {
      const stage = stages[i % stages.length];
      const pid = platforms[i % platforms.length];
      let x = -14 + Math.random() * 28;
      let z = 25.4 + Math.random() * 2.5;

      if (stage === 'to_ticket_queue') {
        x = -7 + Math.random() * 14;
        z = 17.5 + Math.random() * 2.2;
      } else if (stage === 'to_lounge') {
        x = -6 + Math.random() * 12;
        z = 7.5 + Math.random() * 3.5;
      } else if (stage === 'to_platform') {
        x = -11 + Math.random() * 22;
        z = pid === 'p1' ? 0.4 : pid === 'p2' ? -5.35 : -11.95;
      }

      const waypoints = this.buildPathToStage(x, z, stage, i, pid);

      this.commuterAgents.push({
        x,
        z,
        waypoints,
        speed: 1.9 + Math.random() * 0.8,
        phase: Math.random() * Math.PI * 2,
        waitTimer: Math.random() * 1.4,
        stage,
        platformId: pid,
      });

      _color.setHex(shirtPalette[i % shirtPalette.length]);
      this.commuterTorsoInst.setColorAt(i, _color);
      this.commuterArmLInst.setColorAt(i, _color);
      this.commuterArmRInst.setColorAt(i, _color);

      _color.setHex(skinPalette[i % skinPalette.length]);
      this.commuterHeadInst.setColorAt(i, _color);

      _color.setHex(legPalette[(i * 3) % legPalette.length]);
      this.commuterLegLInst.setColorAt(i, _color);
      this.commuterLegRInst.setColorAt(i, _color);

      _color.setHex(hairPalette[(i * 5) % hairPalette.length]);
      this.commuterHairInst.setColorAt(i, _color);
    }

    for (const inst of [
      this.commuterTorsoInst,
      this.commuterArmLInst,
      this.commuterArmRInst,
      this.commuterHeadInst,
      this.commuterLegLInst,
      this.commuterLegRInst,
      this.commuterHairInst,
    ]) {
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    }
  }

  private updateCommuters(dt: number): void {
    const platformsById = new Map(this.sim.platforms.map((p) => [p.id, p]));

    for (let i = 0; i < this.commuterAgents.length; i++) {
      const a = this.commuterAgents[i];
      if (a.waitTimer > 0) a.waitTimer -= dt;

      const wp = a.waypoints[0];
      const dx = wp ? wp.x - a.x : 0;
      const dz = wp ? wp.z - a.z : 0;
      const dist = wp ? Math.hypot(dx, dz) : 0;
      let moving = false;

      if (!wp || dist < 0.26) {
        if (a.waypoints.length > 1) {
          a.waypoints.shift();
        } else if (a.waitTimer <= 0) {
          if (a.stage === 'road_to_entrance') {
            a.stage = 'to_ticket_queue';
            a.waitTimer = 0.8 + Math.random() * 1.0;
          } else if (a.stage === 'to_ticket_queue') {
            a.stage = 'to_lounge';
            a.waitTimer = 1.4 + Math.random() * 1.4;
          } else if (a.stage === 'to_lounge') {
            a.stage = 'to_platform';
            const platOrder: PlatformId[] = ['p1', 'p2', 'p3'];
            a.platformId = platOrder[i % platOrder.length];
            a.waitTimer = 1.8 + Math.random() * 1.6;
          } else if (a.stage === 'to_platform') {
            const plat = platformsById.get(a.platformId);
            if (plat && plat.currentTrainId && plat.boardingPhase === 'boarding') {
              a.stage = 'boarding';
              a.waitTimer = 0.1;
            } else {
              a.waitTimer = 1.5 + Math.random() * 1.5;
            }
          } else if (a.stage === 'boarding') {
            a.stage = 'road_to_entrance';
            a.x = -14 + Math.random() * 28;
            a.z = 26.2 + Math.random() * 2.2;
            a.waitTimer = 0;
          }
          a.waypoints = this.buildPathToStage(a.x, a.z, a.stage, i, a.platformId);
        }
      } else {
        moving = true;
        const step = Math.min(dist, a.speed * dt);
        a.x += (dx / dist) * step;
        a.z += (dz / dist) * step;
        a.phase += dt * 11;
      }

      const baseY = a.z < 1.8 ? 0.44 : a.z > 22.0 ? 0.23 : 0.34;
      const swing = moving ? Math.sin(a.phase) * 0.55 : 0;
      const bob = moving ? Math.abs(Math.sin(a.phase)) * 0.045 : 0;
      const yaw = moving && dist > 0.08 ? Math.atan2(dx, dz) : 0;
      const cos = Math.cos(yaw);
      const sin = Math.sin(yaw);

      // Shadow
      _dummy.position.set(a.x, baseY + 0.018, a.z);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      this.commuterShadowInst.setMatrixAt(i, _dummy.matrix);

      // Legs (~0.24 tall, swinging around hip)
      const lxOff = -0.07 * cos;
      const lzOff = 0.07 * sin;
      _dummy.position.set(a.x + lxOff, baseY + 0.12, a.z + lzOff);
      _dummy.rotation.set(swing, yaw, 0, 'YXZ');
      _dummy.updateMatrix();
      this.commuterLegLInst.setMatrixAt(i, _dummy.matrix);

      _dummy.position.set(a.x - lxOff, baseY + 0.12, a.z - lzOff);
      _dummy.rotation.set(-swing, yaw, 0, 'YXZ');
      _dummy.updateMatrix();
      this.commuterLegRInst.setMatrixAt(i, _dummy.matrix);

      // Torso
      _dummy.position.set(a.x, baseY + 0.37 + bob, a.z);
      _dummy.rotation.set(0, yaw, 0);
      _dummy.updateMatrix();
      this.commuterTorsoInst.setMatrixAt(i, _dummy.matrix);

      // Arms swinging opposite to legs
      const axOff = -0.18 * cos;
      const azOff = 0.18 * sin;
      _dummy.position.set(a.x + axOff, baseY + 0.37 + bob, a.z + azOff);
      _dummy.rotation.set(-swing * 0.85, yaw, 0, 'YXZ');
      _dummy.updateMatrix();
      this.commuterArmLInst.setMatrixAt(i, _dummy.matrix);

      _dummy.position.set(a.x - axOff, baseY + 0.37 + bob, a.z - azOff);
      _dummy.rotation.set(swing * 0.85, yaw, 0, 'YXZ');
      _dummy.updateMatrix();
      this.commuterArmRInst.setMatrixAt(i, _dummy.matrix);

      // Cube Head & Hair/Cap (total height ~0.8!)
      _dummy.position.set(a.x, baseY + 0.62 + bob, a.z);
      _dummy.rotation.set(0, yaw, 0);
      _dummy.updateMatrix();
      this.commuterHeadInst.setMatrixAt(i, _dummy.matrix);

      _dummy.position.set(a.x, baseY + 0.75 + bob, a.z);
      _dummy.updateMatrix();
      this.commuterHairInst.setMatrixAt(i, _dummy.matrix);
    }

    this.commuterShadowInst.instanceMatrix.needsUpdate = true;
    this.commuterLegLInst.instanceMatrix.needsUpdate = true;
    this.commuterLegRInst.instanceMatrix.needsUpdate = true;
    this.commuterTorsoInst.instanceMatrix.needsUpdate = true;
    this.commuterArmLInst.instanceMatrix.needsUpdate = true;
    this.commuterArmRInst.instanceMatrix.needsUpdate = true;
    this.commuterHeadInst.instanceMatrix.needsUpdate = true;
    this.commuterHairInst.instanceMatrix.needsUpdate = true;
  }

  private spawnCoinPopup(x: number, y: number, z: number, amount: number): void {
    const slot = this.coinPopups[this.coinPopupCursor];
    this.coinPopupCursor = (this.coinPopupCursor + 1) % this.coinPopups.length;
    slot.active = true;
    slot.x = x + (Math.random() - 0.5) * 0.6;
    slot.y = y;
    slot.z = z + (Math.random() - 0.5) * 0.6;
    slot.life = 0;
    slot.maxLife = 1.05;
    (slot.label.material as THREE.SpriteMaterial).map = this.textures.getCoinPopupTexture(amount);
    slot.star.visible = true;
    slot.label.visible = true;
  }

  private updateCoinPopups(dt: number): void {
    for (let i = 0; i < this.coinPopups.length; i++) {
      const p = this.coinPopups[i];
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        p.star.visible = false;
        p.label.visible = false;
        continue;
      }
      const prog = p.life / p.maxLife;
      const rise = prog * 1.8;
      const alpha = prog < 0.7 ? 1 : 1 - (prog - 0.7) / 0.3;
      const burstScale = prog < 0.18 ? 0.5 + (prog / 0.18) * 0.9 : 1.4 - prog * 0.45;

      p.star.position.set(p.x, p.y + rise * 0.6, p.z);
      p.star.scale.set(burstScale * 1.15, burstScale * 1.15, 1);
      (p.star.material as THREE.SpriteMaterial).opacity = alpha * 0.9;

      p.label.position.set(p.x, p.y + 0.55 + rise, p.z);
      p.label.scale.set(1.5, 0.75, 1);
      (p.label.material as THREE.SpriteMaterial).opacity = alpha;
    }
  }

  private spawnParticle(x: number, y: number, z: number, color: number, count = 1): void {
    for (let c = 0; c < count; c++) {
      const p = this.particlePool[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % this.particlePool.length;
      p.active = true;
      p.x = x + (Math.random() - 0.5) * 0.35;
      p.y = y;
      p.z = z + (Math.random() - 0.5) * 0.35;
      p.vx = (Math.random() - 0.5) * 2.0;
      p.vy = 1.5 + Math.random() * 2.0;
      p.vz = (Math.random() - 0.5) * 2.0;
      p.life = 0;
      p.maxLife = 0.5 + Math.random() * 0.45;
      p.scale = 0.65 + Math.random() * 0.65;
      p.color = color;
    }
  }

  private updateParticles(dt: number): void {
    for (let i = 0; i < this.particlePool.length; i++) {
      const p = this.particlePool[i];
      if (!p.active) {
        _dummy.position.set(0, -50, 0);
        _dummy.scale.set(0.001, 0.001, 0.001);
        _dummy.updateMatrix();
        this.particleInst.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const ratio = 1 - p.life / p.maxLife;
      const s = p.scale * ratio;
      _dummy.position.set(p.x, p.y, p.z);
      _dummy.scale.set(s, s, s);
      _dummy.updateMatrix();
      this.particleInst.setMatrixAt(i, _dummy.matrix);
      _color.setHex(p.color);
      this.particleInst.setColorAt(i, _color);
    }
    this.particleInst.instanceMatrix.needsUpdate = true;
    if (this.particleInst.instanceColor) {
      this.particleInst.instanceColor.needsUpdate = true;
    }
  }

  private handleResize(): void {
    if (this.disposed) return;
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    const aspect = w / h;
    this.syncDefaultPose(aspect);
    this.currentFrustumSize = this.computeFrustumSize(aspect);
    this.camera.left = (-this.currentFrustumSize * aspect) / 2;
    this.camera.right = (this.currentFrustumSize * aspect) / 2;
    this.camera.top = this.currentFrustumSize / 2;
    this.camera.bottom = -this.currentFrustumSize / 2;
    if (!this.hasUserPanned) {
      this.camera.position.copy(this.defaultCamPos);
      this.controls.target.copy(this.defaultTarget);
      this.controls.update();
    }
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  private onDoubleClick = (): void => {
    this.resetCamera();
  };

  private onPointerDown = (e: PointerEvent): void => {
    this.pointerDownPos = { x: e.clientX, y: e.clientY };
    if (e.pointerType === 'touch') {
      const now = performance.now();
      const dtTap = now - this.lastTapTime;
      const dPos = Math.hypot(e.clientX - this.lastTapPos.x, e.clientY - this.lastTapPos.y);
      if (dtTap < 320 && dPos < 30) {
        this.resetCamera();
        this.lastTapTime = 0;
      } else {
        this.lastTapTime = now;
        this.lastTapPos = { x: e.clientX, y: e.clientY };
      }
    }
  };

  private onPointerUp = (e: PointerEvent): void => {
    if (this.sim.phase !== 'playing') return;
    const moveDist = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
    if (moveDist > 8) return;

    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.interactables, false);
    if (hits.length === 0) return;

    const { kind, id } = hits[0].object.userData as { kind?: string; id?: string };
    if (!kind || !id) return;

    if (kind === 'switch') {
      this.toggleSwitch(id as SwitchId);
      this.callbacks.onSelectContext?.('switch', id);
    } else if (kind === 'signal') {
      this.toggleSignal(id as SignalId);
      this.callbacks.onSelectContext?.('signal', id);
    } else if (kind === 'train') {
      this.sim.selectedTrainId = id;
      this.toggleTrainHalt(id);
      this.callbacks.onSelectContext?.('train', id);
    } else if (kind === 'platform') {
      this.sim.selectedPlatformId = id as PlatformId;
      this.callbacks.onSelectContext?.('platform', id);
      this.emitSnapshot(true);
    } else if (kind === 'facility') {
      this.sim.selectedFacilityId = id as FacilityId;
      this.callbacks.onSelectContext?.('facility', id);
      this.emitSnapshot(true);
    }
  };

  private syncVisualsFromState(dt: number): void {
    // Switches
    for (const sw of this.sim.switches) {
      const rig = this.switchRigs.get(sw.id);
      if (!rig) continue;
      const targetYaw = sw.branch === 'main' ? 0 : 0.65;
      rig.leverArm.rotation.y = THREE.MathUtils.damp(rig.leverArm.rotation.y, targetYaw, 12, dt);
      (rig.mainArrow.material as THREE.MeshBasicMaterial).color.setHex(
        sw.branch === 'main' ? 0x22c55e : 0x64748b
      );
      (rig.altArrow.material as THREE.MeshBasicMaterial).color.setHex(
        sw.branch === 'alt' ? 0xef8a23 : 0x64748b
      );
    }

    // Signals
    for (const sig of this.sim.signals) {
      const rig = this.signalRigs.get(sig.id);
      if (!rig) continue;
      const isGreen = sig.aspect === 'green';
      const redMat = rig.redLamp.material as THREE.MeshStandardMaterial;
      const greenMat = rig.greenLamp.material as THREE.MeshStandardMaterial;
      redMat.emissiveIntensity = isGreen ? 0.1 : 1.5;
      redMat.color.setHex(isGreen ? 0x450a0a : 0xef4444);
      greenMat.emissiveIntensity = isGreen ? 1.5 : 0.1;
      greenMat.color.setHex(isGreen ? 0x22c55e : 0x064e3b);
      rig.topBeacon.material = isGreen ? greenMat : redMat;
      const targetBlade = isGreen ? -0.75 : 0.0;
      rig.semaphoreArm.rotation.z = THREE.MathUtils.damp(rig.semaphoreArm.rotation.z, targetBlade, 12, dt);
    }

    // Platform & Ticket Machine Green Radial Serving Rings
    const nowSec = performance.now() * 0.001;
    for (const p of this.sim.platforms) {
      const rig = this.platformRigs[p.id];
      if (!rig) continue;
      const activeBoard = p.currentTrainId !== null;
      rig.progressRing.visible = activeBoard;
      if (activeBoard) {
        rig.progressRing.quaternion.copy(this.camera.quaternion);
        rig.progressRing.rotateZ(-nowSec * 2.8);
      }
    }
    for (let i = 0; i < this.ticketProgressRings.length; i++) {
      const r = this.ticketProgressRings[i];
      r.quaternion.copy(this.camera.quaternion);
      r.rotateZ(-nowSec * (2.2 + i * 0.4));
    }

    // Trains: spline positioning + ease-out door open animation
    for (const train of this.sim.trains) {
      const rig = this.trainRigs.get(train.id);
      if (!rig) continue;
      rig.root.visible = train.activeOnTrack;
      if (!train.activeOnTrack) continue;

      const seg = TRACK_SEGMENTS[train.segmentId];
      if (!seg) continue;

      const carSpacingT = 3.48 / Math.max(1, seg.length);
      for (let c = 0; c < rig.cars.length; c++) {
        const carT = Math.max(0, train.t - c * carSpacingT);
        const { pos, dir } = evaluatePolylineSpline(seg.points, carT);
        const car = rig.cars[c];
        car.position.set(pos.x, pos.y + 0.12, pos.z);
        const yaw = Math.atan2(-dir.z, dir.x);
        car.rotation.set(0, yaw, 0);
      }

      // Doors open when docked at platform!
      const doorTarget = train.boardingPlatform ? 1 : 0;
      const curDoor = this.trainDoorOpen.get(train.id) ?? 0;
      const nextDoor = THREE.MathUtils.damp(curDoor, doorTarget, 10, dt);
      this.trainDoorOpen.set(train.id, nextDoor);
      const slide = nextDoor * 0.28;
      for (const dl of rig.doors.left) dl.position.x = -0.2 - slide;
      for (const dr of rig.doors.right) dr.position.x = 0.2 + slide;

      const wheelSpin = train.currentSpeed * dt * 2.5;
      for (const w of rig.wheels) {
        w.rotation.z -= wheelSpin;
      }

      const statusMat = rig.statusLight.material as THREE.MeshStandardMaterial;
      if (train.haltedByPlayer || train.haltedBySignal) {
        statusMat.color.setHex(0xc0262d);
        statusMat.emissive.setHex(0xc0262d);
      } else if (train.boardingPlatform) {
        statusMat.color.setHex(0x38bdf8);
        statusMat.emissive.setHex(0x38bdf8);
      } else {
        statusMat.color.setHex(0x22c55e);
        statusMat.emissive.setHex(0x22c55e);
      }
      rig.warningBeacon.visible = train.collisionWarning;
      if (train.collisionWarning) {
        const s = 1 + Math.sin(this.sim.elapsedSeconds * 16) * 0.22;
        rig.warningBeacon.scale.set(s, s, 1);
      }

      if (train.currentSpeed > 1 && Math.random() < dt * 6) {
        const leadPos = rig.cars[0].position;
        this.spawnParticle(leadPos.x, leadPos.y + 1.7, leadPos.z, 0xf8fafc, 1);
      }
    }

    // Bobbing thought bubbles
    for (let i = 0; i < this.thoughtSprites.length; i++) {
      const ts = this.thoughtSprites[i];
      ts.sprite.position.y = ts.baseY + Math.sin(nowSec * 2.4 + i * 1.7) * 0.12;
    }
  }

  private tick = (): void => {
    if (this.disposed) return;

    const now = performance.now();
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    if (this.sim.phase === 'title') {
      // Fixed isometric diorama alive on its own: trains glide, commuters walk, coins pop!
      this.updateCommuters(dt);
      this.idleFxTimer += dt;
      if (this.idleFxTimer >= 1.6) {
        this.idleFxTimer = 0;
        const spots: [number, number, number, number][] = [
          [-6.1, 2.3, 15.0, 8],
          [6.1, 2.3, 15.0, 8],
          [-14.8, 2.1, 6.2, 12],
          [14.8, 2.1, 6.2, 14],
        ];
        const s = spots[Math.floor(Math.random() * spots.length)];
        this.spawnCoinPopup(s[0], s[1], s[2], s[3]);
      }

      // Keep 2 active trains gliding smoothly across the station diorama
      for (let ti = 0; ti < 2; ti++) {
        const tr = this.sim.trains[ti];
        if (!tr) continue;
        tr.activeOnTrack = true;
        const seg = TRACK_SEGMENTS[tr.segmentId];
        if (seg) {
          tr.t += (tr.baseSpeed * 0.75 * dt) / Math.max(1, seg.length);
          if (tr.t >= 1) {
            tr.t = 0;
            tr.segmentId =
              tr.segmentId === 'west_approach'
                ? ti === 0
                  ? 'throat_to_p1'
                  : 'throat_upper'
                : tr.segmentId === 'throat_to_p1'
                  ? 'p1_platform'
                  : tr.segmentId === 'throat_upper'
                    ? 'p2_entry'
                    : tr.segmentId === 'p2_entry'
                      ? 'p2_platform'
                      : tr.segmentId === 'p1_platform'
                        ? 'p1_exit'
                        : tr.segmentId === 'p2_platform'
                          ? 'p2_exit'
                          : tr.segmentId === 'p1_exit' || tr.segmentId === 'p2_exit'
                            ? 'east_merge'
                            : tr.segmentId === 'east_merge'
                              ? 'inner_loop'
                              : 'west_approach';
          }
        }
      }
      this.syncVisualsFromState(dt);
    } else if (this.sim.phase === 'playing') {
      if (this.hitstopTimer > 0) {
        this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      } else {
        const events = stepSimulation(this.sim, dt);
        for (const ev of events) {
          if (ev.type === 'boarded' || ev.type === 'alighted') {
            if (ev.position && ev.coinsEarned) {
              this.spawnCoinPopup(ev.position.x, 2.1, ev.position.z, ev.coinsEarned);
            }
            if (ev.type === 'boarded') soundEngine.playCoinChime(1.0);
          } else if (ev.type === 'departed') {
            soundEngine.playTrainWhistle();
          } else if (ev.type === 'collision') {
            this.hitstopTimer = 0.06;
            this.cameraTrauma = 1.0;
            soundEngine.playCollisionCrash();
            if (ev.position) {
              this.spawnParticle(ev.position.x, 1.4, ev.position.z, 0xc0262d, 18);
            }
            this.emitSnapshot(true);
          } else if (ev.type === 'victory') {
            soundEngine.playUpgradeFanfare();
            this.emitSnapshot(true);
          } else if (ev.type === 'defeat') {
            soundEngine.playCollisionCrash();
            this.emitSnapshot(true);
          }
        }
        this.idleFxTimer += dt;
        if (this.idleFxTimer >= 2.1) {
          this.idleFxTimer = 0;
          const spots: [number, number, number, number][] = [
            [-6.1, 2.3, 15.0, 6],
            [6.1, 2.3, 15.0, 6],
            [-14.8, 2.1, 6.2, 9],
            [14.8, 2.1, 6.2, 10],
          ];
          const s = spots[Math.floor(Math.random() * spots.length)];
          this.spawnCoinPopup(s[0], s[1], s[2], s[3]);
        }
        this.updateCommuters(dt);
      }

      this.syncVisualsFromState(dt);

      if (this.cameraResetActive) {
        this.camera.position.lerp(this.defaultCamPos, 1 - Math.exp(-7 * dt));
        this.controls.target.lerp(this.defaultTarget, 1 - Math.exp(-7 * dt));
        this.camera.zoom = THREE.MathUtils.damp(this.camera.zoom, 1, 7, dt);
        this.camera.updateProjectionMatrix();
        if (
          this.camera.position.distanceTo(this.defaultCamPos) < 0.15 &&
          Math.abs(this.camera.zoom - 1) < 0.01
        ) {
          this.camera.zoom = 1;
          this.camera.updateProjectionMatrix();
          this.cameraResetActive = false;
        }
      }

      if (this.cameraTrauma > 0) {
        const shake = this.cameraTrauma * this.cameraTrauma * 0.55;
        this.camera.position.x += (Math.random() - 0.5) * shake;
        this.camera.position.y += (Math.random() - 0.5) * shake;
        this.cameraTrauma = Math.max(0, this.cameraTrauma - dt * 2.4);
      }

      this.controls.update();

      if (now - this.lastUiEmit >= 160) {
        this.emitSnapshot(false);
        this.lastUiEmit = now;
      }
    } else {
      this.controls.update();
    }

    this.updateCoinPopups(dt);
    this.updateParticles(dt);
    this.renderer.render(this.scene, this.camera);
    this.scheduleNextTick();
  };

  private scheduleNextTick(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) return;
        const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (status === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(this.tick, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  private emitSnapshot(force: boolean): void {
    if (force) {
      this.lastUiEmit = performance.now();
    }
    this.callbacks.onSnapshot({
      ...this.sim,
      platforms: this.sim.platforms.map((p) => ({ ...p })),
      switches: this.sim.switches.map((s) => ({ ...s })),
      signals: this.sim.signals.map((s) => ({ ...s })),
      facilities: this.sim.facilities.map((f) => ({ ...f })),
      trains: this.sim.trains.map((t) => ({ ...t })),
    });
  }

  public startGame(): void {
    this.sim = createInitialSimulation(1);
    this.sim.phase = 'playing';
    this.cameraResetActive = false;
    this.hasUserPanned = false;
    this.camera.zoom = 1;
    this.camera.updateProjectionMatrix();
    this.camera.position.copy(this.defaultCamPos);
    this.controls.target.copy(this.defaultTarget);
    this.controls.update();
    soundEngine.playTrainWhistle();
    this.emitSnapshot(true);
  }

  public restartGame(): void {
    this.startGame();
  }

  public nextShift(): void {
    advanceToNextShift(this.sim);
    soundEngine.playUpgradeFanfare();
    this.emitSnapshot(true);
  }

  public setPhase(phase: GamePhase): void {
    this.sim.phase = phase;
    this.emitSnapshot(true);
  }

  public resetCamera(): void {
    this.cameraResetActive = true;
  }

  public toggleMute(): void {
    this.sim.muted = !this.sim.muted;
    soundEngine.muted = this.sim.muted;
    this.emitSnapshot(true);
  }

  public toggleSwitch(switchId: SwitchId): void {
    const sw = toggleSwitchInState(this.sim, switchId);
    if (sw) {
      soundEngine.playSwitchClack(sw.branch);
      this.emitSnapshot(true);
    }
  }

  public toggleSignal(signalId: SignalId): void {
    const sig = toggleSignalInState(this.sim, signalId);
    if (sig) {
      soundEngine.playSignalToggle(sig.aspect);
      this.emitSnapshot(true);
    }
  }

  public selectPlatform(platformId: PlatformId): void {
    this.sim.selectedPlatformId = platformId;
    this.emitSnapshot(true);
  }

  public selectTrain(trainId: string): void {
    this.sim.selectedTrainId = trainId;
    this.emitSnapshot(true);
  }

  public toggleTrainHalt(trainId: string): void {
    const t = this.sim.trains.find((tr) => tr.id === trainId);
    if (!t) return;
    t.haltedByPlayer = !t.haltedByPlayer;
    this.sim.selectedTrainId = trainId;
    this.sim.lastNotice = t.haltedByPlayer
      ? `${t.name} با دستور شما متوقف شد`
      : `${t.name} دوباره حرکت کرد`;
    soundEngine.playSignalToggle(t.haltedByPlayer ? 'red' : 'green');
    this.emitSnapshot(true);
  }

  public setTrainSpeedMultiplier(trainId: string, mult: number): void {
    const t = this.sim.trains.find((tr) => tr.id === trainId);
    if (!t) return;
    t.speedMultiplier = mult;
    this.sim.selectedTrainId = trainId;
    this.emitSnapshot(true);
  }

  public setPlatformArrival(platformId: PlatformId, sec: number): void {
    setPlatformArrivalInterval(this.sim, platformId, sec);
    this.emitSnapshot(true);
  }

  public setPlatformDwell(platformId: PlatformId, sec: number): void {
    setPlatformDwellDuration(this.sim, platformId, sec);
    this.emitSnapshot(true);
  }

  public toggleHoldDeparture(platformId: PlatformId): void {
    const held = togglePlatformHold(this.sim, platformId);
    soundEngine.playSignalToggle(held ? 'red' : 'green');
    this.emitSnapshot(true);
  }

  public toggleBoardingPause(platformId: PlatformId): void {
    const paused = togglePlatformBoardingPaused(this.sim, platformId);
    soundEngine.playSwitchClack(paused ? 'alt' : 'main');
    this.emitSnapshot(true);
  }

  public dispatchNow(platformId: PlatformId): void {
    dispatchPlatformNow(this.sim, platformId);
    soundEngine.playTrainWhistle();
    this.emitSnapshot(true);
  }

  public upgradePlatform(platformId: PlatformId): void {
    if (upgradePlatformInState(this.sim, platformId)) {
      soundEngine.playUpgradeFanfare();
      const rig = this.platformRigs[platformId];
      if (rig) {
        this.spawnParticle(rig.root.position.x, 2.5, rig.root.position.z, 0xef8a23, 10);
      }
      this.emitSnapshot(true);
    }
  }

  public upgradeFacility(facilityId: FacilityId): void {
    if (upgradeFacilityInState(this.sim, facilityId)) {
      soundEngine.playUpgradeFanfare();
      const fxCoords: Record<FacilityId, [number, number]> = {
        ticketing: [0, 15.5],
        cafe: [-14.8, 7.0],
        bookshop: [15.0, 7.0],
        lounge: [0, 7.0],
      };
      const [fx, fz] = fxCoords[facilityId];
      this.spawnCoinPopup(fx, 2.6, fz, 25);
      this.emitSnapshot(true);
    }
  }

  public unlockOrDeployTrain(trainId: string): void {
    if (unlockOrDeployTrainInState(this.sim, trainId)) {
      soundEngine.playUpgradeFanfare();
      this.emitSnapshot(true);
    }
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.resizeObserver.disconnect();
    this.renderer.domElement.removeEventListener('pointerdown', this.onPointerDown);
    this.renderer.domElement.removeEventListener('pointerup', this.onPointerUp);
    this.renderer.domElement.removeEventListener('dblclick', this.onDoubleClick);
    this.controls.dispose();
    this.textures.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
