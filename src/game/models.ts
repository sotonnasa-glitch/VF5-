import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { ProceduralTextureSet } from './textures';
import type {
  FacilityId,
  PlatformId,
  SignalId,
  SwitchId,
  TrainBlueprint,
} from './types';

export interface BuiltTrainRig {
  root: THREE.Group;
  cars: THREE.Group[];
  wheels: THREE.Object3D[];
  doors: { left: THREE.Mesh[]; right: THREE.Mesh[] };
  warningBeacon: THREE.Mesh;
  statusLight: THREE.Mesh;
  hitbox: THREE.Mesh;
}

export interface BuiltSwitchRig {
  root: THREE.Group;
  leverArm: THREE.Group;
  mainArrow: THREE.Mesh;
  altArrow: THREE.Mesh;
  hitbox: THREE.Mesh;
}

export interface BuiltSignalRig {
  root: THREE.Group;
  redLamp: THREE.Mesh;
  greenLamp: THREE.Mesh;
  topBeacon: THREE.Mesh;
  semaphoreArm: THREE.Group;
  hitbox: THREE.Mesh;
}

export interface BuiltPlatformRig {
  id: PlatformId;
  root: THREE.Group;
  progressRing: THREE.Mesh;
  hitbox: THREE.Mesh;
}

// Toy plastic / matte palette material helper
function toyMat(color: number, roughness = 0.78, metalness = 0.04): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

function bevelBox(w: number, h: number, d: number, radius = 0.05): THREE.BufferGeometry {
  const r = Math.min(radius, w * 0.24, h * 0.24, d * 0.24);
  return new RoundedBoxGeometry(w, h, d, 2, r);
}

// Static geometry merger per material so 60fps holds effortlessly on mobile
class MergeCollector {
  private buckets = new Map<THREE.Material, THREE.BufferGeometry[]>();
  private shadowCasting = new Set<THREE.Material>();

  add(
    mat: THREE.Material,
    geo: THREE.BufferGeometry,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0,
    castShadow = false
  ): void {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    if (rx !== 0) g.rotateX(rx);
    if (ry !== 0) g.rotateY(ry);
    if (rz !== 0) g.rotateZ(rz);
    g.translate(x, y, z);

    let list = this.buckets.get(mat);
    if (!list) {
      list = [];
      this.buckets.set(mat, list);
    }
    list.push(g);
    if (castShadow) this.shadowCasting.add(mat);
  }

  flushInto(parent: THREE.Group, allowShadows: boolean, receiveShadow = true): void {
    for (const [mat, geos] of this.buckets.entries()) {
      if (geos.length === 0) continue;
      const merged = mergeGeometries(geos, false);
      for (const g of geos) g.dispose();
      if (!merged) continue;
      const mesh = new THREE.Mesh(merged, mat);
      mesh.castShadow = allowShadows && this.shadowCasting.has(mat);
      mesh.receiveShadow = receiveShadow;
      parent.add(mesh);
    }
    this.buckets.clear();
    this.shadowCasting.clear();
  }
}

export function buildStylizedTrain(
  bp: TrainBlueprint,
  textures: ProceduralTextureSet,
  castShadows: boolean
): BuiltTrainRig {
  const root = new THREE.Group();
  const cars: THREE.Group[] = [];
  const wheels: THREE.Object3D[] = [];
  const leftDoors: THREE.Mesh[] = [];
  const rightDoors: THREE.Mesh[] = [];

  const primaryMat = toyMat(bp.primaryNum, 0.48, 0.08);
  const accentMat = toyMat(bp.accentNum, 0.52, 0.05);
  const whiteMat = toyMat(0xf8fafc, 0.5, 0.04);
  const navyRoofMat = toyMat(0x2b3a78, 0.6, 0.14);
  const darkTrimMat = toyMat(0x242c3c, 0.65, 0.18);
  const chassisMat = toyMat(0x1e2532, 0.78, 0.15);
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x1e3a5f,
    roughness: 0.16,
    metalness: 0.35,
  });
  const wheelMat = toyMat(0x64748b, 0.36, 0.62);
  const lampMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xfacc15,
    emissiveIntensity: 1.0,
    roughness: 0.2,
  });

  const wheelGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.14, 12);
  wheelGeo.rotateX(Math.PI / 2);

  // Train carriage ≈ 1.6 tall (top at y ≈ 1.65 above rail bed)
  const totalCars = bp.carCount;
  const cargoColors = [0xef8a23, 0x2b3a78, 0x6cc644, 0xc0262d];

  for (let c = 0; c < totalCars; c++) {
    const car = new THREE.Group();
    const isLoco = c === 0;
    const carLength = isLoco ? 3.7 : 3.32;

    // Fake soft AO shadow under every car
    const aoShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(carLength + 0.35, 1.85),
      new THREE.MeshBasicMaterial({
        color: 0x0f172a,
        transparent: true,
        opacity: 0.24,
        depthWrite: false,
      })
    );
    aoShadow.rotation.x = -Math.PI / 2;
    aoShadow.position.y = 0.05;
    car.add(aoShadow);

    // Chunky beveled bogie chassis
    const chassis = new THREE.Mesh(bevelBox(carLength, 0.26, 1.42, 0.04), chassisMat);
    chassis.position.y = 0.32;
    chassis.castShadow = castShadows;
    car.add(chassis);

    // Flanged bogie wheels
    const wheelXs = isLoco ? [-1.2, 0, 1.2] : [-1.0, 1.0];
    for (const wx of wheelXs) {
      for (const wz of [-0.66, 0.66]) {
        const w = new THREE.Mesh(wheelGeo, wheelMat);
        w.position.set(wx, 0.22, wz);
        car.add(w);
        wheels.push(w);
      }
    }

    if (isLoco) {
      if (bp.type === 'bullet') {
        // White bullet train with navy-blue stripe
        const body = new THREE.Mesh(bevelBox(2.95, 1.04, 1.44, 0.1), whiteMat);
        body.position.set(-0.32, 0.96, 0);
        body.castShadow = castShadows;
        car.add(body);

        const stripe = new THREE.Mesh(bevelBox(3.0, 0.2, 1.48, 0.03), primaryMat);
        stripe.position.set(-0.32, 0.62, 0);
        car.add(stripe);

        const nose = new THREE.Mesh(bevelBox(1.3, 0.78, 1.36, 0.16), whiteMat);
        nose.position.set(1.38, 0.8, 0);
        nose.rotation.z = -0.24;
        nose.castShadow = castShadows;
        car.add(nose);

        const noseTip = new THREE.Mesh(bevelBox(0.65, 0.54, 1.24, 0.18), primaryMat);
        noseTip.position.set(1.78, 0.62, 0);
        car.add(noseTip);

        const cabGlass = new THREE.Mesh(bevelBox(0.74, 0.38, 1.14, 0.05), glassMat);
        cabGlass.position.set(1.22, 1.12, 0);
        cabGlass.rotation.z = -0.34;
        car.add(cabGlass);

        const sideGlass = new THREE.Mesh(bevelBox(2.35, 0.32, 1.48, 0.04), glassMat);
        sideGlass.position.set(-0.38, 1.08, 0);
        car.add(sideGlass);

        const roofPod = new THREE.Mesh(bevelBox(1.4, 0.14, 0.82, 0.04), navyRoofMat);
        roofPod.position.set(-0.35, 1.54, 0);
        car.add(roofPod);
      } else if (bp.type === 'diesel') {
        // Purple diesel locomotive
        const hood = new THREE.Mesh(bevelBox(2.25, 0.86, 1.18, 0.07), primaryMat);
        hood.position.set(0.42, 0.88, 0);
        hood.castShadow = castShadows;
        car.add(hood);

        const cab = new THREE.Mesh(bevelBox(1.38, 1.16, 1.46, 0.08), primaryMat);
        cab.position.set(-1.0, 1.02, 0);
        cab.castShadow = castShadows;
        car.add(cab);

        const cabRoof = new THREE.Mesh(bevelBox(1.52, 0.15, 1.54, 0.04), darkTrimMat);
        cabRoof.position.set(-1.0, 1.64, 0);
        car.add(cabRoof);

        const creamBand = new THREE.Mesh(bevelBox(3.45, 0.16, 1.48, 0.02), accentMat);
        creamBand.position.set(-0.08, 0.66, 0);
        car.add(creamBand);

        const cabGlass = new THREE.Mesh(bevelBox(1.06, 0.4, 1.5, 0.03), glassMat);
        cabGlass.position.set(-0.98, 1.24, 0);
        car.add(cabGlass);

        const stack = new THREE.Mesh(bevelBox(0.28, 0.34, 0.28, 0.05), darkTrimMat);
        stack.position.set(0.75, 1.44, 0);
        car.add(stack);

        const plow = new THREE.Mesh(
          bevelBox(0.38, 0.38, 1.52, 0.04),
          new THREE.MeshStandardMaterial({ map: textures.hazardStripe, roughness: 0.55 })
        );
        plow.position.set(1.78, 0.32, 0);
        car.add(plow);
      } else if (bp.type === 'imperial') {
        // Red freight loco
        const hood = new THREE.Mesh(bevelBox(2.35, 0.92, 1.28, 0.07), primaryMat);
        hood.position.set(0.38, 0.9, 0);
        hood.castShadow = castShadows;
        car.add(hood);

        const cab = new THREE.Mesh(bevelBox(1.35, 1.22, 1.48, 0.08), primaryMat);
        cab.position.set(-1.02, 1.05, 0);
        cab.castShadow = castShadows;
        car.add(cab);

        const roof = new THREE.Mesh(bevelBox(1.48, 0.16, 1.54, 0.04), darkTrimMat);
        roof.position.set(-1.02, 1.68, 0);
        car.add(roof);

        const orangeBand = new THREE.Mesh(bevelBox(3.52, 0.18, 1.5, 0.03), accentMat);
        orangeBand.position.set(-0.06, 0.64, 0);
        car.add(orangeBand);

        const cabGlass = new THREE.Mesh(bevelBox(1.04, 0.42, 1.52, 0.03), glassMat);
        cabGlass.position.set(-1.0, 1.28, 0);
        car.add(cabGlass);

        const grill = new THREE.Mesh(bevelBox(0.22, 0.54, 0.96, 0.03), darkTrimMat);
        grill.position.set(1.58, 0.88, 0);
        car.add(grill);

        const plow = new THREE.Mesh(
          bevelBox(0.4, 0.38, 1.52, 0.04),
          new THREE.MeshStandardMaterial({ map: textures.hazardStripe, roughness: 0.55 })
        );
        plow.position.set(1.8, 0.32, 0);
        car.add(plow);
      } else {
        // Red commuter loco
        const body = new THREE.Mesh(bevelBox(3.45, 1.06, 1.46, 0.1), primaryMat);
        body.position.set(-0.08, 0.97, 0);
        body.castShadow = castShadows;
        car.add(body);

        const whiteStripe = new THREE.Mesh(bevelBox(3.49, 0.2, 1.5, 0.03), whiteMat);
        whiteStripe.position.set(-0.08, 0.62, 0);
        car.add(whiteStripe);

        const roof = new THREE.Mesh(bevelBox(3.2, 0.16, 1.32, 0.04), darkTrimMat);
        roof.position.set(-0.08, 1.54, 0);
        car.add(roof);

        const frontMask = new THREE.Mesh(bevelBox(0.32, 1.0, 1.48, 0.08), whiteMat);
        frontMask.position.set(1.56, 0.97, 0);
        car.add(frontMask);

        const windshield = new THREE.Mesh(bevelBox(0.28, 0.44, 1.2, 0.04), glassMat);
        windshield.position.set(1.66, 1.12, 0);
        windshield.rotation.z = -0.14;
        car.add(windshield);

        const sideWindows = new THREE.Mesh(bevelBox(2.6, 0.34, 1.5, 0.04), glassMat);
        sideWindows.position.set(-0.18, 1.1, 0);
        car.add(sideWindows);
      }

      // Glowing chunky headlights
      for (const lz of [-0.4, 0.4]) {
        const lamp = new THREE.Mesh(bevelBox(0.14, 0.18, 0.2, 0.04), lampMat);
        lamp.position.set(1.86, 0.64, lz);
        car.add(lamp);
      }
    } else if (bp.type === 'imperial') {
      // Freight cargo container cars (~1.6 tall!)
      const flatbed = new THREE.Mesh(bevelBox(carLength, 0.14, 1.48, 0.03), darkTrimMat);
      flatbed.position.y = 0.5;
      car.add(flatbed);

      const containerColor = cargoColors[(c - 1) % cargoColors.length];
      const container = new THREE.Mesh(
        bevelBox(carLength - 0.34, 0.98, 1.38, 0.07),
        toyMat(containerColor, 0.64)
      );
      container.position.y = 1.06;
      container.castShadow = castShadows;
      car.add(container);

      for (const rx of [-1.0, 0, 1.0]) {
        const rib = new THREE.Mesh(bevelBox(0.12, 1.02, 1.42, 0.02), toyMat(0xf8fafc, 0.6));
        rib.position.set(rx, 1.06, 0);
        car.add(rib);
      }
    } else {
      // Passenger coach carriage (~1.6 tall) with window strip, roof AC pods & animated doors!
      const isBullet = bp.type === 'bullet';
      const isMetro = bp.type === 'metro';
      const hullMat = isBullet ? whiteMat : isMetro ? primaryMat : accentMat;
      const stripeMat = isBullet ? primaryMat : isMetro ? whiteMat : primaryMat;

      const hull = new THREE.Mesh(bevelBox(carLength, 1.02, 1.44, 0.09), hullMat);
      hull.position.y = 0.95;
      hull.castShadow = castShadows;
      car.add(hull);

      const band = new THREE.Mesh(bevelBox(carLength + 0.02, 0.22, 1.48, 0.03), stripeMat);
      band.position.y = 0.6;
      car.add(band);

      const windows = new THREE.Mesh(bevelBox(2.72, 0.34, 1.48, 0.04), glassMat);
      windows.position.y = 1.08;
      car.add(windows);

      const roof = new THREE.Mesh(bevelBox(carLength - 0.12, 0.16, 1.32, 0.04), navyRoofMat);
      roof.position.y = 1.51;
      car.add(roof);

      const acPod = new THREE.Mesh(bevelBox(0.86, 0.12, 0.72, 0.03), whiteMat);
      acPod.position.y = 1.63;
      car.add(acPod);

      // Animated sliding doors on both sides of passenger coaches
      const doorMat = toyMat(isMetro ? 0xf8fafc : 0x334155, 0.42);
      for (const sideZ of [-0.74, 0.74]) {
        const dl = new THREE.Mesh(bevelBox(0.36, 0.72, 0.06, 0.02), doorMat);
        dl.position.set(-0.2, 0.88, sideZ);
        car.add(dl);
        leftDoors.push(dl);

        const dr = new THREE.Mesh(bevelBox(0.36, 0.72, 0.06, 0.02), doorMat);
        dr.position.set(0.2, 0.88, sideZ);
        car.add(dr);
        rightDoors.push(dr);
      }
    }

    cars.push(car);
    root.add(car);
  }

  const statusLight = new THREE.Mesh(
    bevelBox(0.32, 0.24, 0.32, 0.08),
    new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x10b981,
      emissiveIntensity: 0.95,
      roughness: 0.2,
    })
  );
  statusLight.position.set(0, 1.92, 0);
  cars[0].add(statusLight);

  const warningBeacon = new THREE.Mesh(
    new THREE.RingGeometry(0.65, 0.98, 20),
    new THREE.MeshBasicMaterial({
      color: 0xc0262d,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
    })
  );
  warningBeacon.rotation.x = -Math.PI / 2;
  warningBeacon.position.y = 2.15;
  warningBeacon.visible = false;
  cars[0].add(warningBeacon);

  const hitbox = new THREE.Mesh(
    new THREE.BoxGeometry(4.4, 2.4, 2.4),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitbox.position.y = 1.0;
  hitbox.userData = { kind: 'train', id: bp.id };
  cars[0].add(hitbox);

  return {
    root,
    cars,
    wheels,
    doors: { left: leftDoors, right: rightDoors },
    warningBeacon,
    statusLight,
    hitbox,
  };
}

export function buildSwitchRig(
  swId: SwitchId,
  pos: { x: number; y: number; z: number }
): BuiltSwitchRig {
  const root = new THREE.Group();
  root.position.set(pos.x, pos.y, pos.z);

  const housingMat = toyMat(0x2b3a78, 0.6, 0.15);
  const orangeMat = toyMat(0xef8a23, 0.5, 0.08);

  const base = new THREE.Mesh(bevelBox(1.1, 0.44, 1.1, 0.07), housingMat);
  base.position.set(0, 0.22, 1.75);
  root.add(base);

  const cap = new THREE.Mesh(bevelBox(0.88, 0.14, 0.88, 0.04), orangeMat);
  cap.position.set(0, 0.48, 1.75);
  root.add(cap);

  const leverArm = new THREE.Group();
  leverArm.position.set(0, 0.62, 1.75);

  const mast = new THREE.Mesh(bevelBox(0.18, 1.1, 0.18, 0.04), housingMat);
  mast.position.y = 0.48;
  leverArm.add(mast);

  const arrowMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xef8a23,
    emissiveIntensity: 0.45,
    roughness: 0.35,
  });
  const vane = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.76, 4), arrowMat);
  vane.rotation.z = -Math.PI / 2;
  vane.position.set(0.3, 0.94, 0);
  leverArm.add(vane);
  root.add(leverArm);

  const chevronGeo = new THREE.ConeGeometry(0.36, 0.68, 3);
  chevronGeo.rotateZ(-Math.PI / 2);
  const mainArrow = new THREE.Mesh(chevronGeo, new THREE.MeshBasicMaterial({ color: 0x22c55e }));
  mainArrow.position.set(1.75, 0.4, 0.55);
  root.add(mainArrow);

  const altArrow = new THREE.Mesh(chevronGeo, new THREE.MeshBasicMaterial({ color: 0x64748b }));
  altArrow.position.set(1.75, 0.4, -0.78);
  altArrow.rotation.y = 0.42;
  root.add(altArrow);

  const hitbox = new THREE.Mesh(
    new THREE.CylinderGeometry(2.0, 2.0, 2.6, 12),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitbox.position.set(0, 1.1, 0.8);
  hitbox.userData = { kind: 'switch', id: swId };
  root.add(hitbox);

  return { root, leverArm, mainArrow, altArrow, hitbox };
}

export function buildSignalRig(
  sigId: SignalId,
  pos: { x: number; y: number; z: number }
): BuiltSignalRig {
  const root = new THREE.Group();
  root.position.set(pos.x, pos.y, pos.z);

  const metalMat = toyMat(0x283142, 0.52, 0.35);

  const plinth = new THREE.Mesh(bevelBox(0.84, 0.28, 0.84, 0.07), metalMat);
  plinth.position.y = 0.14;
  root.add(plinth);

  const post = new THREE.Mesh(bevelBox(0.22, 2.55, 0.22, 0.05), metalMat);
  post.position.y = 1.4;
  root.add(post);

  const headBox = new THREE.Mesh(bevelBox(0.68, 1.3, 0.68, 0.1), metalMat);
  headBox.position.y = 2.74;
  root.add(headBox);

  const redMat = new THREE.MeshStandardMaterial({
    color: 0x7f1d1d,
    emissive: 0xef4444,
    emissiveIntensity: 0.15,
    roughness: 0.22,
  });
  const greenMat = new THREE.MeshStandardMaterial({
    color: 0x22c55e,
    emissive: 0x22c55e,
    emissiveIntensity: 1.35,
    roughness: 0.22,
  });

  const redLamp = new THREE.Mesh(bevelBox(0.38, 0.38, 0.22, 0.08), redMat);
  redLamp.position.set(0, 3.04, 0.32);
  root.add(redLamp);

  const greenLamp = new THREE.Mesh(bevelBox(0.38, 0.38, 0.22, 0.08), greenMat);
  greenLamp.position.set(0, 2.46, 0.32);
  root.add(greenLamp);

  const topBeacon = new THREE.Mesh(bevelBox(0.36, 0.28, 0.36, 0.08), greenMat);
  topBeacon.position.set(0, 3.52, 0);
  root.add(topBeacon);

  const semaphoreArm = new THREE.Group();
  semaphoreArm.position.set(0, 2.1, 0.18);
  const blade = new THREE.Mesh(bevelBox(0.95, 0.22, 0.1, 0.03), toyMat(0xc0262d, 0.45));
  blade.position.x = -0.45;
  semaphoreArm.add(blade);
  semaphoreArm.rotation.z = -0.75;
  root.add(semaphoreArm);

  const hitbox = new THREE.Mesh(
    new THREE.CylinderGeometry(1.4, 1.4, 3.8, 10),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitbox.position.y = 1.9;
  hitbox.userData = { kind: 'signal', id: sigId };
  root.add(hitbox);

  return { root, redLamp, greenLamp, topBeacon, semaphoreArm, hitbox };
}

export function buildStationComplex(
  textures: ProceduralTextureSet,
  castShadows: boolean
): {
  root: THREE.Group;
  platforms: Record<PlatformId, BuiltPlatformRig>;
  facilityHitboxes: THREE.Mesh[];
  platformHitboxes: THREE.Mesh[];
  thoughtSprites: THREE.Sprite[];
  ticketProgressRings: THREE.Mesh[];
} {
  const root = new THREE.Group();
  const staticBucket = new MergeCollector();
  const facilityHitboxes: THREE.Mesh[] = [];
  const platformHitboxes: THREE.Mesh[] = [];
  const thoughtSprites: THREE.Sprite[] = [];
  const ticketProgressRings: THREE.Mesh[] = [];

  // Shared toy palette materials
  const matGrass = new THREE.MeshStandardMaterial({ map: textures.grassLawn, color: 0xffffff, roughness: 0.9 });
  const matTrackBed = new THREE.MeshStandardMaterial({ map: textures.trackBed, color: 0xffffff, roughness: 0.88 });
  const matTicketFloor = new THREE.MeshStandardMaterial({ map: textures.ticketHallFloor, color: 0xffffff, roughness: 0.78 });
  const matWaitFloor = new THREE.MeshStandardMaterial({ map: textures.waitingHallFloor, color: 0xffffff, roughness: 0.78 });
  const matCafeFloor = new THREE.MeshStandardMaterial({ map: textures.cafeParquet, color: 0xffffff, roughness: 0.74 });
  const matPlatformTile = new THREE.MeshStandardMaterial({ map: textures.platformTile, color: 0xffffff, roughness: 0.76 });
  const matAsphalt = new THREE.MeshStandardMaterial({ map: textures.asphaltRoad, color: 0xffffff, roughness: 0.88 });
  const matAwning = new THREE.MeshStandardMaterial({ map: textures.awningStripe, color: 0xffffff, roughness: 0.65 });
  const matCurb = new THREE.MeshStandardMaterial({ map: textures.platformCurb, color: 0xffffff, roughness: 0.6 });

  const matWall = toyMat(0xe8eaed, 0.8);
  const matWallCap = toyMat(0xffffff, 0.65);
  const matRed = toyMat(0xc0262d, 0.65);
  const matOrange = toyMat(0xef8a23, 0.58);
  const matNavy = toyMat(0x2b3a78, 0.62);
  const matWood = toyMat(0x8b4a33, 0.74);
  const matDark = toyMat(0x272d38, 0.72);
  const matSteel = toyMat(0x64748b, 0.45, 0.45);
  const matLightGrey = toyMat(0xcbd5e1, 0.72);
  const matWhite = toyMat(0xffffff, 0.65);
  const matSkin = toyMat(0xfcd5b5, 0.78);
  const matHairDark = toyMat(0x1e293b, 0.82);
  const matHairBrown = toyMat(0x78350f, 0.82);
  const matBlueScreen = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.85,
    roughness: 0.25,
  });
  const matGreenBtn = new THREE.MeshStandardMaterial({
    color: 0x22c55e,
    emissive: 0x16a34a,
    emissiveIntensity: 0.7,
    roughness: 0.3,
  });
  const matGlassDoor = new THREE.MeshStandardMaterial({
    color: 0xbae6fd,
    roughness: 0.15,
    metalness: 0.25,
    transparent: true,
    opacity: 0.55,
  });
  const matAo = new THREE.MeshBasicMaterial({
    color: 0x0f172a,
    transparent: true,
    opacity: 0.12,
    depthWrite: false,
  });

  const addAO = (x: number, y: number, z: number, w: number, d: number) => {
    staticBucket.add(matAo, new THREE.PlaneGeometry(w, d), x, y, z, -Math.PI / 2, 0, 0, false);
  };

  const addFacilityHitbox = (id: FacilityId, x: number, z: number, w: number, d: number) => {
    const hb = new THREE.Mesh(
      new THREE.BoxGeometry(w, 2.2, d),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hb.position.set(x, 1.3, z);
    hb.userData = { kind: 'facility', id };
    root.add(hb);
    facilityHitboxes.push(hb);
  };

  // Helper to add a chunky toy seated/standing staff or bench patron (~0.8 tall!)
  const addSeatedToyPerson = (
    x: number,
    yBase: number,
    z: number,
    shirtHex: number,
    yaw = 0,
    hairMat = matHairDark
  ) => {
    const shirtMat = toyMat(shirtHex, 0.74);
    const legGeo = bevelBox(0.11, 0.16, 0.2, 0.03);
    const torsoGeo = bevelBox(0.28, 0.26, 0.18, 0.04);
    const armGeo = bevelBox(0.08, 0.2, 0.09, 0.02);
    const headGeo = bevelBox(0.22, 0.22, 0.22, 0.05);
    const hairGeo = bevelBox(0.24, 0.08, 0.24, 0.03);

    const sin = Math.sin(yaw);
    const cos = Math.cos(yaw);
    const place = (mat: THREE.Material, geo: THREE.BufferGeometry, lx: number, ly: number, lz: number) => {
      staticBucket.add(mat, geo, x + lx * cos + lz * sin, yBase + ly, z - lx * sin + lz * cos, 0, yaw, 0, true);
    };

    place(matDark, legGeo, -0.07, 0.08, 0.07);
    place(matDark, legGeo, 0.07, 0.08, 0.07);
    place(shirtMat, torsoGeo, 0, 0.28, 0);
    place(shirtMat, armGeo, -0.18, 0.28, 0.03);
    place(shirtMat, armGeo, 0.18, 0.28, 0.03);
    place(matSkin, headGeo, 0, 0.54, 0);
    place(hairMat, hairGeo, 0, 0.67, 0);
  };

  const addStandingStaff = (x: number, yBase: number, z: number, shirtMat: THREE.Material, yaw = 0) => {
    staticBucket.add(matDark, bevelBox(0.1, 0.22, 0.1, 0.02), x - 0.07, yBase + 0.11, z, 0, yaw, 0, true);
    staticBucket.add(matDark, bevelBox(0.1, 0.22, 0.1, 0.02), x + 0.07, yBase + 0.11, z, 0, yaw, 0, true);
    staticBucket.add(shirtMat, bevelBox(0.28, 0.28, 0.18, 0.04), x, yBase + 0.36, z, 0, yaw, 0, true);
    staticBucket.add(shirtMat, bevelBox(0.08, 0.22, 0.09, 0.02), x - 0.18, yBase + 0.36, z, 0, yaw, 0, true);
    staticBucket.add(shirtMat, bevelBox(0.08, 0.22, 0.09, 0.02), x + 0.18, yBase + 0.36, z, 0, yaw, 0, true);
    staticBucket.add(matSkin, bevelBox(0.23, 0.23, 0.23, 0.05), x, yBase + 0.63, z, 0, yaw, 0, true);
    staticBucket.add(matRed, bevelBox(0.24, 0.07, 0.26, 0.02), x, yBase + 0.77, z + 0.02, 0, yaw, 0, true);
  };

  // =========================================================================
  // 1. GROUND LAWN (#6CC644) & TRACK BED (#5A7A82 + #7B4B5C bands)
  // =========================================================================
  const ground = new THREE.Mesh(new THREE.BoxGeometry(380, 2.0, 380), matGrass);
  ground.position.set(0, -1.04, 0);
  ground.receiveShadow = true;
  root.add(ground);

  const railBed = new THREE.Mesh(new THREE.BoxGeometry(38.5, 0.1, 16.8), matTrackBed);
  railBed.position.set(0, -0.01, -9.0);
  railBed.receiveShadow = true;
  root.add(railBed);
  staticBucket.add(matLightGrey, bevelBox(39.0, 0.18, 0.36, 0.04), 0, 0.08, -17.45, 0, 0, 0, false);

  // =========================================================================
  // 2. STATION FLOOR SLABS (distinct colored zones at y = 0.34)
  // =========================================================================
  // Ticket Hall Floor (#D3D6DB) across front concourse z ∈ [12.2, 21.0]
  const ticketSlab = new THREE.Mesh(bevelBox(44.2, 0.34, 9.0, 0.06), matTicketFloor);
  ticketSlab.position.set(0, 0.17, 16.6);
  ticketSlab.receiveShadow = true;
  root.add(ticketSlab);

  // Waiting Hall Floor (#E6CBA6) center back wing z ∈ [2.2, 12.2], x ∈ [-8.1, 8.1]
  const waitSlab = new THREE.Mesh(bevelBox(16.2, 0.34, 10.2, 0.04), matWaitFloor);
  waitSlab.position.set(0, 0.17, 7.1);
  waitSlab.receiveShadow = true;
  root.add(waitSlab);

  // Cafe Parquet Floor (#B27B57) left wing z ∈ [2.2, 12.2], x ∈ [-22.1, -8.1]
  const cafeSlab = new THREE.Mesh(bevelBox(14.0, 0.34, 10.2, 0.04), matCafeFloor);
  cafeSlab.position.set(-15.1, 0.17, 7.1);
  cafeSlab.receiveShadow = true;
  root.add(cafeSlab);

  // Shop Floor (#E6CBA6 warm wood/tile) right wing z ∈ [2.2, 12.2], x ∈ [8.1, 22.1]
  const shopSlab = new THREE.Mesh(bevelBox(14.0, 0.34, 10.2, 0.04), matWaitFloor);
  shopSlab.position.set(15.1, 0.17, 7.1);
  shopSlab.receiveShadow = true;
  root.add(shopSlab);

  // =========================================================================
  // 3. CUTAWAY WALLS (#E8EAED, back full-height, front knee-high/open!)
  // =========================================================================
  const addWall = (
    x: number,
    z: number,
    w: number,
    d: number,
    h: number,
    bodyMat: THREE.Material = matWall
  ) => {
    staticBucket.add(bodyMat, bevelBox(w, h, d, 0.04), x, 0.34 + h / 2, z, 0, 0, 0, true);
    staticBucket.add(matWallCap, bevelBox(w + 0.06, 0.12, d + 0.06, 0.03), x, 0.34 + h + 0.06, z, 0, 0, 0, false);
    addAO(x + 0.12, 0.355, z - 0.12, w + 0.35, d + 0.35);
  };

  // Back side walls (full height 2.55)
  addWall(-21.9, 11.4, 0.48, 19.6, 2.55); // Left outer back wall
  addWall(21.9, 11.4, 0.48, 19.6, 2.55);  // Right outer back wall

  // Cafe divider wall (x = -8.2) with wide open doorway at z ∈ [9.2, 11.8]!
  addWall(-8.2, 5.5, 0.4, 7.2, 2.35, matWall);
  // Shop divider wall (x = +8.2) with wide open doorway at z ∈ [9.2, 11.8]!
  addWall(8.2, 5.5, 0.4, 7.2, 2.35, matWall);

  // Knee-high front cutaway walls for Cafe & Shop (h = 0.65) with open doorway toward ticket hall
  addWall(-16.2, 12.1, 11.4, 0.36, 0.65, matRed);
  addWall(16.2, 12.1, 11.4, 0.36, 0.65, matWood);

  // Front perimeter wall along road (z = 21.1) — low cutaway wings flanking the entrance building!
  addWall(-13.4, 21.1, 17.2, 0.48, 0.82, matWall);
  addWall(13.4, 21.1, 17.2, 0.48, 0.82, matWall);

  // =========================================================================
  // 4. ENTRANCE BUILDING (orange #EF8A23 facade, red #C0262D roof, sign, clock, glass doors)
  // =========================================================================
  for (const px of [-4.4, 4.4]) {
    staticBucket.add(matOrange, bevelBox(0.95, 2.8, 1.05, 0.07), px, 1.72, 21.1, 0, 0, 0, true);
  }
  // Framing door jambs
  for (const jx of [-2.4, 2.4]) {
    staticBucket.add(matOrange, bevelBox(0.42, 2.2, 0.65, 0.05), jx, 1.42, 21.1, 0, 0, 0, true);
  }
  // Translucent glass sliding doors (framed cleanly)
  staticBucket.add(matGlassDoor, bevelBox(4.3, 1.95, 0.14, 0.02), 0, 1.32, 21.1, 0, 0, 0, false);

  // Orange upper facade beam + Red toy roof
  staticBucket.add(matOrange, bevelBox(10.0, 1.35, 1.35, 0.08), 0, 3.25, 21.1, 0, 0, 0, true);
  staticBucket.add(matRed, bevelBox(10.8, 0.42, 1.95, 0.08), 0, 4.08, 21.1, 0, 0, 0, true);

  // Sign «ایستگاه راه‌آهن» + Round Station Clock facing camera
  const signMesh = new THREE.Mesh(
    bevelBox(5.6, 0.92, 0.16, 0.03),
    new THREE.MeshBasicMaterial({ map: textures.entranceSign })
  );
  signMesh.position.set(0, 3.35, 21.82);
  root.add(signMesh);

  const clockDrum = new THREE.Mesh(
    new THREE.CylinderGeometry(0.46, 0.46, 0.16, 16).rotateX(Math.PI / 2),
    [
      matNavy,
      new THREE.MeshBasicMaterial({ map: textures.stationClock }),
      matNavy,
    ]
  );
  clockDrum.position.set(0, 2.52, 21.82);
  root.add(clockDrum);

  // =========================================================================
  // 5. ROAD (dashed lines) + BUS STOP + PARK STRIP (pines, bushes, benches, street lamps)
  // =========================================================================
  const sidewalk = new THREE.Mesh(bevelBox(120, 0.24, 5.2, 0.05), matLightGrey);
  sidewalk.position.set(0, 0.11, 23.7);
  sidewalk.receiveShadow = true;
  root.add(sidewalk);

  const road = new THREE.Mesh(new THREE.BoxGeometry(280, 0.14, 6.4), matAsphalt);
  road.position.set(0, 0.02, 29.4);
  road.receiveShadow = true;
  root.add(road);

  // White dashed lines & crosswalk
  for (let sx = -125; sx <= 125; sx += 5.0) {
    staticBucket.add(matWhite, new THREE.BoxGeometry(2.5, 0.03, 0.22), sx, 0.1, 29.4);
  }
  for (let cz = 26.8; cz <= 32.0; cz += 1.0) {
    staticBucket.add(matWhite, new THREE.BoxGeometry(3.2, 0.03, 0.44), 0, 0.1, cz);
  }

  // Park benches (#8B4A33 wood) + street lamps along sidewalk park strip
  for (const bx of [-16.5, -13.5, 11.5, 15.0, 18.5]) {
    addAO(bx, 0.24, 22.8, 1.8, 0.8);
    staticBucket.add(matWood, bevelBox(1.55, 0.16, 0.56, 0.04), bx, 0.5, 22.8, 0, 0, 0, true);
    staticBucket.add(matWood, bevelBox(1.55, 0.34, 0.12, 0.03), bx, 0.72, 22.58, 0, 0, 0, true);
    staticBucket.add(matDark, bevelBox(0.12, 0.28, 0.5, 0.02), bx - 0.6, 0.34, 22.8);
    staticBucket.add(matDark, bevelBox(0.12, 0.28, 0.5, 0.02), bx + 0.6, 0.34, 22.8);
  }

  const lampGlowMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xfacc15,
    emissiveIntensity: 1.1,
    roughness: 0.2,
  });
  for (const lx of [-19.5, -5.5, 5.5, 19.5]) {
    staticBucket.add(matDark, bevelBox(0.16, 2.2, 0.16, 0.03), lx, 1.32, 25.3, 0, 0, 0, true);
    staticBucket.add(matDark, bevelBox(0.48, 0.1, 0.18, 0.02), lx, 2.38, 25.4);
    staticBucket.add(lampGlowMat, bevelBox(0.28, 0.24, 0.28, 0.05), lx, 2.26, 25.55);
  }

  // Bus Stop Shelter + Pole + City Shuttle Bus
  staticBucket.add(matNavy, bevelBox(3.4, 0.16, 1.5, 0.04), -10.5, 2.15, 25.1, 0, 0, 0, true);
  staticBucket.add(matOrange, bevelBox(3.5, 0.14, 0.22, 0.03), -10.5, 2.26, 25.8);
  for (const sx of [-11.9, -9.1]) {
    staticBucket.add(matSteel, bevelBox(0.14, 1.9, 0.14, 0.03), sx, 1.18, 24.55);
  }
  staticBucket.add(matOrange, bevelBox(2.2, 0.34, 0.56, 0.05), -10.5, 0.54, 24.85);
  // Bus stop sign pole
  staticBucket.add(matNavy, bevelBox(0.12, 1.9, 0.12, 0.02), -7.8, 1.15, 25.6);
  staticBucket.add(matOrange, bevelBox(0.55, 0.55, 0.12, 0.05), -7.8, 2.05, 25.6);

  // City Shuttle Bus (chunky beveled toy bus)
  const busWindowMat = toyMat(0x1e293b, 0.22, 0.2);
  staticBucket.add(matOrange, bevelBox(4.6, 1.38, 1.62, 0.14), -10.5, 0.96, 27.6, 0, 0, 0, true);
  staticBucket.add(matWhite, bevelBox(4.4, 0.28, 1.46, 0.06), -10.5, 1.66, 27.6);
  staticBucket.add(busWindowMat, bevelBox(4.15, 0.46, 1.66, 0.04), -10.5, 1.18, 27.6);
  for (const wx of [-12.0, -9.0]) {
    for (const wz of [26.82, 28.38]) {
      staticBucket.add(matDark, bevelBox(0.54, 0.54, 0.18, 0.12), wx, 0.34, wz);
    }
  }

  // =========================================================================
  // 6. TICKET HALL (#D3D6DB): lane paint, machines, counter + 2 red staff, stanchions, boards, turnstiles
  // =========================================================================
  // White lane paint
  for (const qx of [-6.0, -4.4, -2.8, 2.8, 4.4, 6.0]) {
    staticBucket.add(matWhite, new THREE.BoxGeometry(0.14, 0.02, 4.0), qx, 0.355, 18.0);
  }
  for (const ax of [-1.2, 1.2]) {
    staticBucket.add(matWhite, new THREE.BoxGeometry(0.18, 0.02, 3.4), ax, 0.355, 18.2);
  }

  // Main Ticket Counter + 2 Staff in Red Uniforms (#C0262D)
  addAO(0.15, 0.355, 15.1, 6.4, 3.2);
  staticBucket.add(matOrange, bevelBox(5.8, 0.24, 2.4, 0.06), 0, 0.46, 15.2);
  staticBucket.add(matWhite, bevelBox(5.4, 0.86, 1.05, 0.08), 0, 0.96, 15.8, 0, 0, 0, true);
  staticBucket.add(matNavy, bevelBox(5.5, 0.16, 1.12, 0.04), 0, 1.38, 15.8);
  for (const postX of [-2.45, 2.45]) {
    staticBucket.add(matSteel, bevelBox(0.18, 1.5, 0.18, 0.03), postX, 2.08, 14.35, 0, 0, 0, true);
    staticBucket.add(matSteel, bevelBox(0.18, 1.5, 0.18, 0.03), postX, 2.08, 15.8, 0, 0, 0, true);
  }
  staticBucket.add(matOrange, bevelBox(5.4, 0.36, 2.2, 0.09), 0, 2.82, 15.2, 0, 0, 0, true);

  for (const cx of [-1.35, 1.35]) {
    addStandingStaff(cx, 0.56, 14.85, matRed, 0);
    staticBucket.add(matDark, bevelBox(0.56, 0.38, 0.08, 0.02), cx, 1.62, 15.72);
    staticBucket.add(matBlueScreen, new THREE.BoxGeometry(0.48, 0.3, 0.09), cx, 1.62, 15.73);
  }

  // Queue stanchions (dark posts + red ropes) in front of counter
  for (const sx of [-2.4, -0.8, 0.8, 2.4]) {
    staticBucket.add(matDark, bevelBox(0.12, 0.72, 0.12, 0.03), sx, 0.7, 17.3);
  }
  staticBucket.add(matRed, bevelBox(1.55, 0.08, 0.08, 0.02), -1.6, 0.96, 17.3);
  staticBucket.add(matRed, bevelBox(1.55, 0.08, 0.08, 0.02), 1.6, 0.96, 17.3);

  // 6 Self-Service Ticket Machines (grey body, blue screen, green button) + green radial progress rings
  const ringMat = new THREE.MeshBasicMaterial({
    map: textures.radialRing,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  for (const kx of [-7.8, -6.1, -4.4, 4.4, 6.1, 7.8]) {
    addAO(kx + 0.1, 0.355, 15.0, 1.2, 1.1);
    staticBucket.add(matLightGrey, bevelBox(0.92, 1.62, 0.76, 0.08), kx, 1.15, 15.0, 0, 0, 0, true);
    staticBucket.add(matNavy, bevelBox(0.96, 0.24, 0.8, 0.04), kx, 1.88, 15.0);
    staticBucket.add(matBlueScreen, bevelBox(0.68, 0.52, 0.08, 0.02), kx, 1.42, 15.39, -0.15, 0, 0);
    staticBucket.add(matGreenBtn, bevelBox(0.18, 0.14, 0.1, 0.03), kx + 0.18, 1.02, 15.4);

    if (kx === -6.1 || kx === 6.1) {
      const ring = new THREE.Mesh(new THREE.PlaneGeometry(1.22, 1.22), ringMat);
      ring.position.set(kx, 2.75, 15.0);
      root.add(ring);
      ticketProgressRings.push(ring);
    }
  }

  // Departure Boards in Ticket Hall
  for (const bx of [-10.2, 10.2]) {
    staticBucket.add(matDark, bevelBox(2.4, 1.2, 0.18, 0.04), bx, 2.25, 14.5, 0, 0, 0, true);
    staticBucket.add(matDark, bevelBox(0.16, 1.5, 0.16, 0.02), bx, 1.05, 14.5);
    const boardFace = new THREE.Mesh(
      new THREE.PlaneGeometry(2.15, 1.0),
      new THREE.MeshBasicMaterial({ map: textures.departureBoard })
    );
    boardFace.position.set(bx, 2.25, 14.61);
    root.add(boardFace);
  }

  // Dark Turnstile Gates with Green Lights leading from Waiting/Ticket Hall to Platforms (z = 2.2)
  for (const tx of [-6.4, -4.4, -2.4, 2.4, 4.4, 6.4]) {
    staticBucket.add(matDark, bevelBox(0.42, 0.98, 1.18, 0.06), tx, 0.83, 2.25, 0, 0, 0, true);
    staticBucket.add(matGreenBtn, bevelBox(0.28, 0.08, 0.28, 0.03), tx, 1.35, 2.25);
    staticBucket.add(matRed, bevelBox(0.68, 0.08, 0.12, 0.02), tx + 0.55, 0.92, 2.25);
  }
  addFacilityHitbox('ticketing', 0, 16.0, 17, 6.2);

  // =========================================================================
  // 7. WAITING HALL (#E6CBA6): black benches full of seated people + vending machine
  // =========================================================================
  const benchSeats = [
    { x: -4.2, z: 5.6 },
    { x: 0.0, z: 5.6 },
    { x: 4.2, z: 5.6 },
    { x: -4.2, z: 8.8 },
    { x: 0.0, z: 8.8 },
    { x: 4.2, z: 8.8 },
  ];
  const seatedShirtPalette = [0xef8a23, 0x2b3a78, 0xc0262d, 0x10b981, 0xfacc15, 0x8b5cf6, 0x38bdf8];
  let seatIdx = 0;
  for (const b of benchSeats) {
    addAO(b.x + 0.1, 0.355, b.z - 0.1, 3.1, 1.25);
    // Black toy bench
    staticBucket.add(matDark, bevelBox(2.8, 0.22, 0.82, 0.06), b.x, 0.62, b.z, 0, 0, 0, true);
    staticBucket.add(matDark, bevelBox(2.8, 0.42, 0.18, 0.05), b.x, 0.9, b.z - 0.32, 0, 0, 0, true);
    for (const ax of [-1.35, 0, 1.35]) {
      staticBucket.add(matSteel, bevelBox(0.1, 0.26, 0.78, 0.02), b.x + ax, 0.72, b.z);
    }
    // 2–3 seated people per black bench!
    for (const pxOff of [-0.78, 0.02, 0.82]) {
      if ((seatIdx + (pxOff > 0 ? 1 : 0)) % 4 === 3) continue; // keep a couple empty spots naturally
      addSeatedToyPerson(
        b.x + pxOff,
        0.72,
        b.z + 0.04,
        seatedShirtPalette[seatIdx % seatedShirtPalette.length],
        0,
        seatIdx % 2 === 0 ? matHairDark : matHairBrown
      );
      seatIdx++;
    }
  }

  // Vending Machine in Waiting Hall
  addAO(7.1, 0.355, 4.2, 1.3, 1.1);
  staticBucket.add(matRed, bevelBox(1.05, 1.85, 0.85, 0.08), 7.1, 1.26, 4.2, 0, 0, 0, true);
  staticBucket.add(matBlueScreen, bevelBox(0.74, 1.0, 0.08, 0.02), 7.05, 1.4, 4.64);
  staticBucket.add(matDark, bevelBox(0.7, 0.26, 0.12, 0.02), 7.05, 0.65, 4.62);
  addFacilityHitbox('lounge', 0, 7.1, 15.4, 9.6);

  // =========================================================================
  // 8. CAFE (cutaway, parquet #B27B57, red booths + dark tables, food counter, coffee machine, staff, wall TV)
  // =========================================================================
  // Food Counter + Coffee Machine + Staff + Wall TV
  addAO(-14.8, 0.355, 3.1, 8.6, 1.9);
  staticBucket.add(matDark, bevelBox(8.2, 0.98, 1.4, 0.07), -14.8, 0.83, 3.1, 0, 0, 0, true);
  staticBucket.add(matWhite, bevelBox(8.3, 0.12, 1.48, 0.03), -14.8, 1.35, 3.1);
  for (const [fx, fc] of [[-17.6, 0xc0262d], [-16.2, 0xef8a23], [-14.8, 0x6cc644], [-13.4, 0xfacc15]] as const) {
    staticBucket.add(toyMat(fc, 0.45), bevelBox(0.9, 0.18, 0.62, 0.04), fx, 1.48, 3.15);
  }
  // Espresso coffee machine on counter
  staticBucket.add(matSteel, bevelBox(0.95, 0.68, 0.68, 0.05), -11.6, 1.72, 3.0, 0, 0, 0, true);
  staticBucket.add(matRed, bevelBox(0.98, 0.2, 0.72, 0.04), -11.6, 2.02, 3.0);

  // 2 Cafe Staff behind counter
  addStandingStaff(-16.2, 0.34, 2.25, matOrange, 0);
  addStandingStaff(-13.2, 0.34, 2.25, matRed, 0);

  // Wall TV on left full-height back wall (x = -21.55)
  staticBucket.add(matDark, bevelBox(0.14, 1.15, 1.9, 0.04), -21.58, 1.95, 6.2);
  const tvScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(1.72, 0.98),
    new THREE.MeshBasicMaterial({ map: textures.wallTv })
  );
  tvScreen.rotation.y = Math.PI / 2;
  tvScreen.position.set(-21.49, 1.95, 6.2);
  root.add(tvScreen);

  // Red Booths (#C0262D) + Dark Tables + Seated Cafe Customers
  let dinerIdx = 0;
  for (const tx of [-18.8, -14.8, -11.0]) {
    for (const tz of [6.0, 9.4]) {
      addAO(tx + 0.1, 0.355, tz - 0.08, 2.1, 2.3);
      staticBucket.add(matDark, bevelBox(1.55, 0.14, 0.92, 0.05), tx, 0.96, tz, 0, 0, 0, true);
      staticBucket.add(matSteel, bevelBox(0.32, 0.56, 0.32, 0.03), tx, 0.62, tz);
      for (const side of [-0.82, 0.82]) {
        staticBucket.add(matRed, bevelBox(1.56, 0.68, 0.24, 0.06), tx, 0.72, tz + side * 1.08, 0, 0, 0, true);
        staticBucket.add(matRed, bevelBox(1.56, 0.34, 0.44, 0.06), tx, 0.54, tz + side * 0.78);
      }
      if (dinerIdx % 2 === 0 || dinerIdx === 1) {
        addSeatedToyPerson(
          tx - 0.28,
          0.7,
          tz - 0.65,
          seatedShirtPalette[(dinerIdx + 2) % seatedShirtPalette.length],
          0,
          matHairBrown
        );
      }
      if (dinerIdx % 3 === 0) {
        addSeatedToyPerson(
          tx + 0.28,
          0.7,
          tz + 0.65,
          seatedShirtPalette[(dinerIdx + 4) % seatedShirtPalette.length],
          Math.PI,
          matHairDark
        );
      }
      dinerIdx++;
    }
  }
  const cafeBubble = new THREE.Sprite(new THREE.SpriteMaterial({ map: textures.thoughtHappy, transparent: true }));
  cafeBubble.position.set(-14.8, 2.75, 6.2);
  cafeBubble.scale.set(2.0, 2.0, 1);
  root.add(cafeBubble);
  thoughtSprites.push(cafeBubble);
  addFacilityHitbox('cafe', -15.0, 7.1, 13.6, 9.8);

  // =========================================================================
  // 9. SHOP (cutaway, wooden #8B4A33 shelves with colorful products + cashier)
  // =========================================================================
  const productColors = [0xc0262d, 0xef8a23, 0x2b3a78, 0x6cc644, 0xfacc15, 0x38bdf8];
  for (let i = 0; i < 3; i++) {
    const sx = 12.2 + i * 3.5;
    addAO(sx + 0.1, 0.355, 7.2, 1.4, 5.2);
    staticBucket.add(matWood, bevelBox(1.05, 1.75, 4.9, 0.06), sx, 1.22, 7.2, 0, 0, 0, true);
    staticBucket.add(matWood, bevelBox(1.16, 0.14, 5.02, 0.04), sx, 2.12, 7.2);
    for (let b = 0; b < 3; b++) {
      const bz = 5.65 + b * 1.55;
      staticBucket.add(
        toyMat(productColors[(i + b) % productColors.length], 0.55),
        bevelBox(1.12, 0.34, 1.15, 0.04),
        sx,
        1.58,
        bz
      );
      staticBucket.add(
        toyMat(productColors[(i + b + 3) % productColors.length], 0.55),
        bevelBox(1.12, 0.34, 1.15, 0.04),
        sx,
        1.0,
        bz
      );
    }
  }
  // Shop Cashier Counter + Staff
  addAO(10.6, 0.355, 3.2, 3.6, 1.5);
  staticBucket.add(matWood, bevelBox(3.4, 0.96, 1.15, 0.06), 10.6, 0.82, 3.2, 0, 0, 0, true);
  staticBucket.add(matDark, bevelBox(0.55, 0.38, 0.32, 0.03), 10.6, 1.48, 3.2);
  addStandingStaff(10.6, 0.34, 2.35, matNavy, 0);

  const shopBubble = new THREE.Sprite(new THREE.SpriteMaterial({ map: textures.thoughtLove, transparent: true }));
  shopBubble.position.set(15.2, 2.95, 7.2);
  shopBubble.scale.set(2.0, 2.0, 1);
  root.add(shopBubble);
  thoughtSprites.push(shopBubble);
  addFacilityHitbox('bookshop', 15.0, 7.1, 13.6, 9.8);

  // =========================================================================
  // 10. PLATFORMS 1–3 (#98B8B3/#8BABA6 checker, white/yellow curb, orange benches, blue-white awnings, stairs, number signs)
  // =========================================================================
  const platformDefs: { id: PlatformId; zPlatform: number; color: number; signTex: THREE.CanvasTexture }[] = [
    { id: 'p1', zPlatform: 0.35, color: 0x2b3a78, signTex: textures.platformSign1 },
    { id: 'p2', zPlatform: -5.4, color: 0xc0262d, signTex: textures.platformSign2 },
    { id: 'p3', zPlatform: -12.0, color: 0xef8a23, signTex: textures.platformSign3 },
  ];

  const platforms = {} as Record<PlatformId, BuiltPlatformRig>;

  for (const pd of platformDefs) {
    const pGroup = new THREE.Group();
    pGroup.position.set(0, 0.06, pd.zPlatform);

    const deck = new THREE.Mesh(bevelBox(30.4, 0.38, 3.0, 0.05), matPlatformTile);
    deck.position.y = 0.19;
    deck.receiveShadow = true;
    pGroup.add(deck);

    // Trackside white/yellow safety edge line
    const curb = new THREE.Mesh(new THREE.BoxGeometry(30.2, 0.04, 0.24), matCurb);
    curb.position.set(0, 0.39, -1.36);
    pGroup.add(curb);

    // White queue line + boarding ticks
    const qLine = new THREE.Mesh(new THREE.BoxGeometry(22.0, 0.02, 0.14), matWhite);
    qLine.position.set(0, 0.39, -0.38);
    pGroup.add(qLine);

    // Blue-white striped canopy awning (with navy steel support pillars)
    const canopy = new THREE.Mesh(bevelBox(8.6, 0.16, 1.85, 0.05), matAwning);
    canopy.position.set(-1.5, 2.34, 0.45);
    canopy.castShadow = castShadows;
    pGroup.add(canopy);
    for (const px of [-5.0, -1.5, 2.0]) {
      const col = new THREE.Mesh(bevelBox(0.18, 1.96, 0.18, 0.04), matNavy);
      col.position.set(px, 1.34, 0.55);
      pGroup.add(col);
    }

    // Orange benches on platform
    for (const bx of [-3.2, 0.4, 6.2]) {
      const pBench = new THREE.Mesh(bevelBox(1.9, 0.38, 0.62, 0.06), matOrange);
      pBench.position.set(bx, 0.56, 0.52);
      pBench.castShadow = castShadows;
      pGroup.add(pBench);
    }

    // Stepped toy stairs at both ends of platform
    for (const endDir of [-1, 1]) {
      for (let st = 0; st < 3; st++) {
        const step = new THREE.Mesh(
          bevelBox(0.55, 0.14, 1.4, 0.03),
          matLightGrey
        );
        step.position.set(endDir * (15.4 + st * 0.48), 0.32 - st * 0.11, 0.2);
        pGroup.add(step);
      }
    }

    // Number sign (1, 2, 3)
    const signPole = new THREE.Mesh(bevelBox(0.16, 1.7, 0.16, 0.03), matNavy);
    signPole.position.set(-11.8, 1.2, 0.25);
    pGroup.add(signPole);
    const signPanel = new THREE.Mesh(
      bevelBox(2.1, 1.05, 0.16, 0.04),
      new THREE.MeshBasicMaterial({ map: pd.signTex })
    );
    signPanel.position.set(-11.8, 2.05, 0.25);
    pGroup.add(signPanel);

    // Green radial serving ring above platform when train is boarding
    const progressRing = new THREE.Mesh(
      new THREE.PlaneGeometry(1.45, 1.45),
      new THREE.MeshBasicMaterial({
        map: textures.radialRing,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    progressRing.position.set(0, 3.05, 0);
    progressRing.visible = false;
    pGroup.add(progressRing);

    const hb = new THREE.Mesh(
      new THREE.BoxGeometry(29, 2.8, 3.6),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hb.position.set(0, 1.4, -0.4);
    hb.userData = { kind: 'platform', id: pd.id };
    pGroup.add(hb);
    platformHitboxes.push(hb);

    root.add(pGroup);
    platforms[pd.id] = { id: pd.id, root: pGroup, progressRing, hitbox: hb };
  }

  // =========================================================================
  // 11. LATTICE CATENARY PYLONS + OVERHEAD CONTACT WIRES (for the 4 tracks)
  // =========================================================================
  const wireMat = toyMat(0x334155, 0.5, 0.4);
  for (const gx of [-14, -4.5, 4.5, 14]) {
    for (const gz of [-3.35, -9.85, -16.5]) {
      staticBucket.add(matWood, bevelBox(0.5, 0.2, 0.5, 0.04), gx, 0.1, gz);
      for (const cx of [-0.12, 0.12]) {
        for (const cz of [-0.12, 0.12]) {
          staticBucket.add(matSteel, new THREE.BoxGeometry(0.06, 3.0, 0.06), gx + cx, 1.65, gz + cz);
        }
      }
      for (const ry of [0.95, 1.75, 2.55, 3.08]) {
        staticBucket.add(matSteel, new THREE.BoxGeometry(0.32, 0.07, 0.32), gx, ry, gz);
      }
      staticBucket.add(matSteel, new THREE.BoxGeometry(0.12, 0.12, 1.85), gx, 3.05, gz + 0.88);
    }
  }
  // Thin catenary contact wires over the 4 parallel station tracks
  for (const wz of [-2.0, -8.5, -15.0, -21.8]) {
    staticBucket.add(wireMat, new THREE.BoxGeometry(34, 0.04, 0.04), 0, 2.95, wz);
  }

  staticBucket.flushInto(root, castShadows, true);

  return {
    root,
    platforms,
    facilityHitboxes,
    platformHitboxes,
    thoughtSprites,
    ticketProgressRings,
  };
}

export function buildPerimeterNature(castShadows: boolean): THREE.Group {
  const group = new THREE.Group();

  // Instanced low-poly voxel/toy pines + bushes around park strip & perimeter
  const treeCoords: [number, number][] = [
    [-20.5, 22.8], [-18.0, 22.8], [-11.5, 22.8], [-8.0, 22.8],
    [8.0, 22.8], [13.2, 22.8], [16.8, 22.8], [20.5, 22.8],
    [-25.5, 19.5], [25.5, 19.5], [-25.5, 2.5], [25.5, 2.5],
    [-25.5, 10.5], [25.5, 10.5], [-9, -25.8], [9, -25.8],
  ];
  for (let i = 0; i < 36; i++) {
    const angle = (i / 36) * Math.PI * 2;
    const radX = 41 + (i % 3) * 4.5;
    const radZ = 33 + (i % 4) * 4.5;
    const tx = Math.cos(angle) * radX;
    const tz = Math.sin(angle) * radZ - 4;
    if (tz > 18 && Math.abs(tx) < 28) continue;
    treeCoords.push([tx, tz]);
  }

  const count = treeCoords.length;
  const trunkInst = new THREE.InstancedMesh(
    bevelBox(0.45, 1.15, 0.45, 0.06),
    toyMat(0x8b4a33, 0.85),
    count
  );
  const tier1Inst = new THREE.InstancedMesh(
    bevelBox(1.85, 1.1, 1.85, 0.14),
    toyMat(0x4cb034, 0.78),
    count
  );
  const tier2Inst = new THREE.InstancedMesh(
    bevelBox(1.25, 0.95, 1.25, 0.12),
    toyMat(0x3f9e2a, 0.76),
    count
  );
  trunkInst.castShadow = castShadows;
  tier1Inst.castShadow = castShadows;
  tier2Inst.castShadow = castShadows;

  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  treeCoords.forEach(([x, z], idx) => {
    const s = z > 20 ? 0.72 : 0.88 + ((idx * 17) % 9) * 0.035;
    dummy.position.set(x, 0.55 * s, z);
    dummy.scale.setScalar(s);
    dummy.rotation.y = (idx * 0.85) % (Math.PI * 2);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(x, 1.45 * s, z);
    dummy.updateMatrix();
    tier1Inst.setMatrixAt(idx, dummy.matrix);
    tint.setHSL(0.3 + ((idx % 5) - 2) * 0.015, 0.65, 0.44 + (idx % 3) * 0.04);
    tier1Inst.setColorAt(idx, tint);

    dummy.position.set(x, 2.25 * s, z);
    dummy.updateMatrix();
    tier2Inst.setMatrixAt(idx, dummy.matrix);
    tier2Inst.setColorAt(idx, tint);
  });
  trunkInst.instanceMatrix.needsUpdate = true;
  tier1Inst.instanceMatrix.needsUpdate = true;
  tier2Inst.instanceMatrix.needsUpdate = true;
  if (tier1Inst.instanceColor) tier1Inst.instanceColor.needsUpdate = true;
  if (tier2Inst.instanceColor) tier2Inst.instanceColor.needsUpdate = true;
  trunkInst.computeBoundingSphere();
  tier1Inst.computeBoundingSphere();
  tier2Inst.computeBoundingSphere();

  // Toy bushes along the park strip & building edges
  const bushCoords: [number, number][] = [
    [-19.2, 21.8], [-15.2, 21.8], [-9.6, 21.8], [-6.4, 21.8],
    [6.4, 21.8], [9.6, 21.8], [15.2, 21.8], [19.2, 21.8],
    [-23.2, 18.0], [-23.2, 12.0], [-23.2, 6.0],
    [23.2, 18.0], [23.2, 12.0], [23.2, 6.0],
  ];
  const bushInst = new THREE.InstancedMesh(
    bevelBox(0.95, 0.72, 0.95, 0.2),
    toyMat(0x52c437, 0.78),
    bushCoords.length
  );
  bushCoords.forEach(([bx, bz], idx) => {
    const s = 0.85 + (idx % 3) * 0.14;
    dummy.position.set(bx, 0.36 * s, bz);
    dummy.scale.setScalar(s);
    dummy.rotation.y = idx * 0.4;
    dummy.updateMatrix();
    bushInst.setMatrixAt(idx, dummy.matrix);
  });
  bushInst.instanceMatrix.needsUpdate = true;
  bushInst.computeBoundingSphere();

  group.add(trunkInst, tier1Inst, tier2Inst, bushInst);
  return group;
}
