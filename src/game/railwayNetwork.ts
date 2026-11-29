import type {
  FacilityId,
  FacilityState,
  GameSnapshot,
  PlatformId,
  PlatformScheduleState,
  SignalId,
  SignalState,
  SwitchId,
  SwitchState,
  TrackSegmentDef,
  TrainBlueprint,
  TrainRuntimeState,
  Vec3,
} from './types';

export const TRAIN_BLUEPRINTS: TrainBlueprint[] = [
  {
    id: 'train_bullet',
    name: 'سریع‌السیر آبی',
    type: 'bullet',
    primaryHex: '#2B3A78',
    primaryNum: 0x2b3a78,
    accentNum: 0xf8fafc,
    baseSpeed: 10.8,
    capacity: 24,
    carCount: 3,
    unlockCost: 0,
  },
  {
    id: 'train_metro',
    name: 'قطار شهری سرخ',
    type: 'metro',
    primaryHex: '#C0262D',
    primaryNum: 0xc0262d,
    accentNum: 0xf8fafc,
    baseSpeed: 8.2,
    capacity: 28,
    carCount: 3,
    unlockCost: 140,
  },
  {
    id: 'train_diesel',
    name: 'دیزل بنفش کوهستان',
    type: 'diesel',
    primaryHex: '#7C3AED',
    primaryNum: 0x7c3aed,
    accentNum: 0xe8eaed,
    baseSpeed: 6.4,
    capacity: 34,
    carCount: 3,
    unlockCost: 260,
  },
  {
    id: 'train_imperial',
    name: 'لوکوموتیو باری سرخ',
    type: 'imperial',
    primaryHex: '#C0262D',
    primaryNum: 0xc0262d,
    accentNum: 0xef8a23,
    baseSpeed: 9.6,
    capacity: 36,
    carCount: 4,
    unlockCost: 420,
  },
];

function catmullRom1D(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
  );
}

export function evaluatePolylineSpline(points: Vec3[], tRaw: number): { pos: Vec3; dir: Vec3 } {
  const t = Math.max(0, Math.min(1, tRaw));
  if (points.length < 2) {
    return { pos: { ...(points[0] ?? { x: 0, y: 0, z: 0 }) }, dir: { x: 1, y: 0, z: 0 } };
  }
  const n = points.length - 1;
  const scaled = t * n;
  const segIdx = Math.min(n - 1, Math.floor(scaled));
  const localT = scaled - segIdx;

  const p0 = points[Math.max(0, segIdx - 1)];
  const p1 = points[segIdx];
  const p2 = points[Math.min(n, segIdx + 1)];
  const p3 = points[Math.min(n, segIdx + 2)];

  const pos: Vec3 = {
    x: catmullRom1D(p0.x, p1.x, p2.x, p3.x, localT),
    y: catmullRom1D(p0.y, p1.y, p2.y, p3.y, localT),
    z: catmullRom1D(p0.z, p1.z, p2.z, p3.z, localT),
  };

  const eps = 0.005;
  const tNext = Math.min(1, t + eps);
  const tPrev = Math.max(0, t - eps);
  const scaledN = tNext * n;
  const idxN = Math.min(n - 1, Math.floor(scaledN));
  const ltN = scaledN - idxN;
  const np0 = points[Math.max(0, idxN - 1)];
  const np1 = points[idxN];
  const np2 = points[Math.min(n, idxN + 1)];
  const np3 = points[Math.min(n, idxN + 2)];

  const scaledP = tPrev * n;
  const idxP = Math.min(n - 1, Math.floor(scaledP));
  const ltP = scaledP - idxP;
  const pp0 = points[Math.max(0, idxP - 1)];
  const pp1 = points[idxP];
  const pp2 = points[Math.min(n, idxP + 1)];
  const pp3 = points[Math.min(n, idxP + 2)];

  const dx = catmullRom1D(np0.x, np1.x, np2.x, np3.x, ltN) - catmullRom1D(pp0.x, pp1.x, pp2.x, pp3.x, ltP);
  const dy = catmullRom1D(np0.y, np1.y, np2.y, np3.y, ltN) - catmullRom1D(pp0.y, pp1.y, pp2.y, pp3.y, ltP);
  const dz = catmullRom1D(np0.z, np1.z, np2.z, np3.z, ltN) - catmullRom1D(pp0.z, pp1.z, pp2.z, pp3.z, ltP);
  const mag = Math.hypot(dx, dy, dz) || 1;

  return {
    pos,
    dir: { x: dx / mag, y: dy / mag, z: dz / mag },
  };
}

function estimateSplineLength(points: Vec3[], samples = 48): number {
  let len = 0;
  let prev = evaluatePolylineSpline(points, 0).pos;
  for (let i = 1; i <= samples; i++) {
    const cur = evaluatePolylineSpline(points, i / samples).pos;
    len += Math.hypot(cur.x - prev.x, cur.y - prev.y, cur.z - prev.z);
    prev = cur;
  }
  return Math.max(0.1, len);
}

function makeSegment(
  partial: Omit<TrackSegmentDef, 'length'>
): TrackSegmentDef {
  return {
    ...partial,
    length: estimateSplineLength(partial.points),
  };
}

export const TRACK_SEGMENTS: Record<string, TrackSegmentDef> = {
  west_approach: makeSegment({
    id: 'west_approach',
    label: 'ورودی غربی',
    points: [
      { x: -38, y: 0, z: -8.5 },
      { x: -32, y: 0, z: -8.5 },
      { x: -26, y: 0, z: -8.5 },
    ],
    nextSegmentId: null,
    switchId: 'S1',
    signalId: 'R1',
    signalT: 0.72,
  }),
  throat_to_p1: makeSegment({
    id: 'throat_to_p1',
    label: 'انشعاب سکو ۱',
    points: [
      { x: -26, y: 0, z: -8.5 },
      { x: -21, y: 0, z: -5.2 },
      { x: -15, y: 0, z: -2.0 },
    ],
    nextSegmentId: 'p1_platform',
  }),
  throat_upper: makeSegment({
    id: 'throat_upper',
    label: 'خط میانی',
    points: [
      { x: -26, y: 0, z: -8.5 },
      { x: -23, y: 0, z: -8.5 },
      { x: -20, y: 0, z: -8.5 },
    ],
    nextSegmentId: null,
    switchId: 'S2',
  }),
  p2_entry: makeSegment({
    id: 'p2_entry',
    label: 'ورودی سکو ۲',
    points: [
      { x: -20, y: 0, z: -8.5 },
      { x: -17.5, y: 0, z: -8.5 },
      { x: -15, y: 0, z: -8.5 },
    ],
    nextSegmentId: 'p2_platform',
  }),
  throat_north: makeSegment({
    id: 'throat_north',
    label: 'انشعاب شمالی',
    points: [
      { x: -20, y: 0, z: -8.5 },
      { x: -17.5, y: 0, z: -11.8 },
      { x: -15, y: 0, z: -15.0 },
    ],
    nextSegmentId: null,
    switchId: 'S3',
  }),
  p1_platform: makeSegment({
    id: 'p1_platform',
    label: 'سکوی ۱ (سریع‌السیر)',
    points: [
      { x: -15, y: 0, z: -2.0 },
      { x: 0, y: 0, z: -2.0 },
      { x: 15, y: 0, z: -2.0 },
    ],
    nextSegmentId: 'p1_exit',
    platformId: 'p1',
    platformStopT: 0.48,
    signalId: 'R2',
    signalT: 0.88,
  }),
  p2_platform: makeSegment({
    id: 'p2_platform',
    label: 'سکوی ۲ (مسافربری)',
    points: [
      { x: -15, y: 0, z: -8.5 },
      { x: 0, y: 0, z: -8.5 },
      { x: 15, y: 0, z: -8.5 },
    ],
    nextSegmentId: 'p2_exit',
    platformId: 'p2',
    platformStopT: 0.48,
    signalId: 'R3',
    signalT: 0.88,
  }),
  p3_platform: makeSegment({
    id: 'p3_platform',
    label: 'سکوی ۳ (بین‌شهری)',
    points: [
      { x: -15, y: 0, z: -15.0 },
      { x: 0, y: 0, z: -15.0 },
      { x: 15, y: 0, z: -15.0 },
    ],
    nextSegmentId: 'p3_exit',
    platformId: 'p3',
    platformStopT: 0.48,
    signalId: 'R4',
    signalT: 0.88,
  }),
  bypass_track: makeSegment({
    id: 'bypass_track',
    label: 'خط کنارگذر شمالی',
    points: [
      { x: -15, y: 0, z: -15.0 },
      { x: -9, y: 0, z: -21.8 },
      { x: 0, y: 0, z: -22.5 },
      { x: 11, y: 0, z: -21.5 },
      { x: 20, y: 0, z: -14.5 },
      { x: 25, y: 0, z: -8.5 },
    ],
    nextSegmentId: 'east_merge',
  }),
  p1_exit: makeSegment({
    id: 'p1_exit',
    label: 'خروجی سکو ۱',
    points: [
      { x: 15, y: 0, z: -2.0 },
      { x: 20, y: 0, z: -5.0 },
      { x: 25, y: 0, z: -8.5 },
    ],
    nextSegmentId: 'east_merge',
  }),
  p2_exit: makeSegment({
    id: 'p2_exit',
    label: 'خروجی سکو ۲',
    points: [
      { x: 15, y: 0, z: -8.5 },
      { x: 20, y: 0, z: -8.5 },
      { x: 25, y: 0, z: -8.5 },
    ],
    nextSegmentId: 'east_merge',
  }),
  p3_exit: makeSegment({
    id: 'p3_exit',
    label: 'خروجی سکو ۳',
    points: [
      { x: 15, y: 0, z: -15.0 },
      { x: 20, y: 0, z: -11.8 },
      { x: 25, y: 0, z: -8.5 },
    ],
    nextSegmentId: 'east_merge',
  }),
  east_merge: makeSegment({
    id: 'east_merge',
    label: 'خروجی شرقی',
    points: [
      { x: 25, y: 0, z: -8.5 },
      { x: 27, y: 0, z: -8.5 },
      { x: 29, y: 0, z: -8.5 },
    ],
    nextSegmentId: null,
    switchId: 'S4',
  }),
  outer_loop: makeSegment({
    id: 'outer_loop',
    label: 'حلقه بیرونی کوهستان',
    points: [
      { x: 29, y: 0, z: -8.5 },
      { x: 38, y: 0, z: -9.5 },
      { x: 42, y: 0, z: -19.5 },
      { x: 30, y: 0, z: -31.5 },
      { x: 0, y: 0, z: -33.0 },
      { x: -30, y: 0, z: -31.5 },
      { x: -42, y: 0, z: -19.5 },
      { x: -38, y: 0, z: -8.5 },
    ],
    nextSegmentId: 'west_approach',
  }),
  inner_loop: makeSegment({
    id: 'inner_loop',
    label: 'پل میان‌بر بازگشت',
    points: [
      { x: 29, y: 0, z: -8.5 },
      { x: 34, y: 0, z: -14.0 },
      { x: 30, y: 0, z: -26.5 },
      { x: 14, y: 0, z: -28.0 },
      { x: -14, y: 0, z: -28.0 },
      { x: -30, y: 0, z: -26.5 },
      { x: -37, y: 0, z: -15.5 },
      { x: -38, y: 0, z: -8.5 },
    ],
    nextSegmentId: 'west_approach',
  }),
};

export function createInitialSwitches(): SwitchState[] {
  return [
    {
      id: 'S1',
      label: 'سوزن ۱ (ورودی)',
      shortCode: 'S1',
      branch: 'main',
      mainTargetId: 'throat_to_p1',
      altTargetId: 'throat_upper',
      mainLabel: 'سکو ۱',
      altLabel: 'سکو ۲ و ۳',
      position: { x: -26, y: 0, z: -8.5 },
    },
    {
      id: 'S2',
      label: 'سوزن ۲ (میانی)',
      shortCode: 'S2',
      branch: 'main',
      mainTargetId: 'p2_entry',
      altTargetId: 'throat_north',
      mainLabel: 'سکو ۲',
      altLabel: 'سکو ۳ / کنارگذر',
      position: { x: -20, y: 0, z: -8.5 },
    },
    {
      id: 'S3',
      label: 'سوزن ۳ (شمالی)',
      shortCode: 'S3',
      branch: 'main',
      mainTargetId: 'p3_platform',
      altTargetId: 'bypass_track',
      mainLabel: 'سکو ۳',
      altLabel: 'عبور آزاد',
      position: { x: -15, y: 0, z: -15.0 },
    },
    {
      id: 'S4',
      label: 'سوزن ۴ (بازگشت)',
      shortCode: 'S4',
      branch: 'main',
      mainTargetId: 'outer_loop',
      altTargetId: 'inner_loop',
      mainLabel: 'حلقه بیرونی',
      altLabel: 'پل میان‌بر',
      position: { x: 29, y: 0, z: -8.5 },
    },
  ];
}

export function createInitialSignals(): SignalState[] {
  return [
    {
      id: 'R1',
      label: 'سیگنال ورودی غرب',
      shortCode: 'R1',
      aspect: 'green',
      segmentId: 'west_approach',
      stopT: 0.72,
      position: { x: -29.3, y: 0, z: -6.4 },
      autoReleaseOnBoardComplete: false,
    },
    {
      id: 'R2',
      label: 'سیگنال خروجی سکو ۱',
      shortCode: 'R2',
      aspect: 'green',
      segmentId: 'p1_platform',
      stopT: 0.88,
      position: { x: 11.4, y: 0, z: -0.2 },
      autoReleaseOnBoardComplete: true,
    },
    {
      id: 'R3',
      label: 'سیگنال خروجی سکو ۲',
      shortCode: 'R3',
      aspect: 'green',
      segmentId: 'p2_platform',
      stopT: 0.88,
      position: { x: 11.4, y: 0, z: -6.7 },
      autoReleaseOnBoardComplete: true,
    },
    {
      id: 'R4',
      label: 'سیگنال خروجی سکو ۳',
      shortCode: 'R4',
      aspect: 'green',
      segmentId: 'p3_platform',
      stopT: 0.88,
      position: { x: 11.4, y: 0, z: -13.2 },
      autoReleaseOnBoardComplete: true,
    },
  ];
}

export function createInitialPlatforms(): PlatformScheduleState[] {
  return [
    {
      id: 'p1',
      name: 'سکوی ۱ · سریع‌السیر',
      colorHex: '#2563EB',
      colorNum: 0x2563eb,
      level: 1,
      queueCount: 8,
      maxQueue: 26,
      arrivalIntervalSec: 18,
      nextArrivalCountdown: 6,
      dwellDurationSec: 7,
      dwellTimer: 0,
      holdDeparture: false,
      boardingPaused: false,
      priorityMode: 'express',
      boardingPhase: 'idle',
      currentTrainId: null,
      passengersBoardedThisStop: 0,
      passengersAlightedThisStop: 0,
      servedTotal: 0,
    },
    {
      id: 'p2',
      name: 'سکوی ۲ · قطار شهری',
      colorHex: '#E11D48',
      colorNum: 0xe11d48,
      level: 1,
      queueCount: 6,
      maxQueue: 26,
      arrivalIntervalSec: 22,
      nextArrivalCountdown: 14,
      dwellDurationSec: 8,
      dwellTimer: 0,
      holdDeparture: false,
      boardingPaused: false,
      priorityMode: 'standard',
      boardingPhase: 'idle',
      currentTrainId: null,
      passengersBoardedThisStop: 0,
      passengersAlightedThisStop: 0,
      servedTotal: 0,
    },
    {
      id: 'p3',
      name: 'سکوی ۳ · بین‌شهری',
      colorHex: '#D97706',
      colorNum: 0xd97706,
      level: 1,
      queueCount: 5,
      maxQueue: 26,
      arrivalIntervalSec: 28,
      nextArrivalCountdown: 20,
      dwellDurationSec: 9,
      dwellTimer: 0,
      holdDeparture: false,
      boardingPaused: false,
      priorityMode: 'standard',
      boardingPhase: 'idle',
      currentTrainId: null,
      passengersBoardedThisStop: 0,
      passengersAlightedThisStop: 0,
      servedTotal: 0,
    },
  ];
}

export function createInitialFacilities(): FacilityState[] {
  return [
    {
      id: 'ticketing',
      name: 'گیشه بلیت و کیوسک',
      subtitle: 'افزایش سرعت ورود مسافر',
      level: 1,
      maxLevel: 4,
      upgradeCost: 90,
      revenuePerVisit: 8,
    },
    {
      id: 'cafe',
      name: 'کافه ایستگاه',
      subtitle: 'درآمد جانبی و رضایت مسافر',
      level: 1,
      maxLevel: 4,
      upgradeCost: 120,
      revenuePerVisit: 12,
    },
    {
      id: 'bookshop',
      name: 'کتاب‌فروشی و هدیه',
      subtitle: 'فروش به مسافران در انتظار',
      level: 1,
      maxLevel: 4,
      upgradeCost: 150,
      revenuePerVisit: 14,
    },
    {
      id: 'lounge',
      name: 'سالن انتظار و رفاه',
      subtitle: 'ظرفیت بیشتر و صبر بالاتر',
      level: 1,
      maxLevel: 4,
      upgradeCost: 130,
      revenuePerVisit: 10,
    },
  ];
}

export function createInitialTrains(): TrainRuntimeState[] {
  return TRAIN_BLUEPRINTS.map((bp, idx) => {
    const startActive = idx < 2; // Start with 2 active trains so switching & signaling matter right away
    return {
      id: bp.id,
      name: bp.name,
      type: bp.type,
      primaryHex: bp.primaryHex,
      primaryNum: bp.primaryNum,
      accentNum: bp.accentNum,
      unlocked: bp.unlockCost === 0 || idx === 1,
      unlockCost: bp.unlockCost,
      activeOnTrack: startActive,
      segmentId: idx === 0 ? 'p1_platform' : 'throat_upper',
      t: idx === 0 ? 0.22 : 0.55,
      baseSpeed: bp.baseSpeed,
      speedMultiplier: 1,
      currentSpeed: startActive ? bp.baseSpeed : 0,
      capacity: bp.capacity,
      passengersOnBoard: idx === 0 ? 10 : 12,
      carCount: bp.carCount,
      haltedByPlayer: false,
      haltedBySignal: null,
      boardingPlatform: null,
      collisionWarning: false,
      recoveryTimer: 0,
      tripsCompleted: 0,
    };
  });
}

export function computeIdleIncomePerSec(facilities: FacilityState[]): number {
  return Number(
    facilities.reduce((sum, f) => sum + (f.revenuePerVisit * f.level) / 6, 0).toFixed(1)
  );
}

export function createInitialSimulation(shift = 1): GameSnapshot {
  const facilities = createInitialFacilities();
  return {
    phase: 'title',
    outcome: null,
    shift,
    shiftGoalPassengers: 45 + (shift - 1) * 35,
    passengersServed: 0,
    coins: 180,
    incomePerSec: computeIdleIncomePerSec(facilities),
    satisfaction: 92,
    safetyHearts: 3,
    maxSafetyHearts: 3,
    elapsedSeconds: 0,
    selectedPlatformId: 'p1',
    selectedTrainId: 'train_bullet',
    selectedSwitchId: null,
    selectedSignalId: null,
    selectedFacilityId: null,
    lastNotice: null,
    muted: false,
    platforms: createInitialPlatforms(),
    switches: createInitialSwitches(),
    signals: createInitialSignals(),
    facilities,
    trains: createInitialTrains(),
  };
}

export function getNextSegmentForSegment(
  segmentId: string,
  switches: SwitchState[]
): string {
  const seg = TRACK_SEGMENTS[segmentId];
  if (!seg) return 'west_approach';
  if (seg.switchId) {
    const sw = switches.find((s) => s.id === seg.switchId);
    if (sw) {
      return sw.branch === 'main' ? sw.mainTargetId : sw.altTargetId;
    }
  }
  return seg.nextSegmentId ?? 'west_approach';
}

export function getTrainWorldTransform(train: TrainRuntimeState): { pos: Vec3; dir: Vec3 } {
  const seg = TRACK_SEGMENTS[train.segmentId] ?? TRACK_SEGMENTS.west_approach;
  return evaluatePolylineSpline(seg.points, train.t);
}

export function toggleSwitchInState(state: GameSnapshot, switchId: SwitchId): SwitchState | null {
  const sw = state.switches.find((s) => s.id === switchId);
  if (!sw) return null;
  sw.branch = sw.branch === 'main' ? 'alt' : 'main';
  state.selectedSwitchId = switchId;
  const targetName = sw.branch === 'main' ? sw.mainLabel : sw.altLabel;
  state.lastNotice = `${sw.label} به مسیر «${targetName}» تغییر یافت`;
  return sw;
}

export function toggleSignalInState(state: GameSnapshot, signalId: SignalId): SignalState | null {
  const sig = state.signals.find((s) => s.id === signalId);
  if (!sig) return null;
  sig.aspect = sig.aspect === 'green' ? 'red' : 'green';
  state.selectedSignalId = signalId;
  state.lastNotice = `${sig.label}: ${sig.aspect === 'green' ? 'سبز (عبور آزاد)' : 'قرمز (توقف قطار)'}`;
  return sig;
}

export function setPlatformArrivalInterval(
  state: GameSnapshot,
  platformId: PlatformId,
  seconds: number
): void {
  const p = state.platforms.find((pl) => pl.id === platformId);
  if (!p) return;
  const clamped = Math.max(10, Math.min(45, Math.round(seconds)));
  p.arrivalIntervalSec = clamped;
  p.nextArrivalCountdown = Math.min(p.nextArrivalCountdown, clamped);
}

export function setPlatformDwellDuration(
  state: GameSnapshot,
  platformId: PlatformId,
  seconds: number
): void {
  const p = state.platforms.find((pl) => pl.id === platformId);
  if (!p) return;
  p.dwellDurationSec = Math.max(4, Math.min(20, Math.round(seconds)));
}

export function togglePlatformHold(state: GameSnapshot, platformId: PlatformId): boolean {
  const p = state.platforms.find((pl) => pl.id === platformId);
  if (!p) return false;
  p.holdDeparture = !p.holdDeparture;
  state.lastNotice = p.holdDeparture
    ? `توقف خروج در ${p.name} فعال شد`
    : `اجازه خروج برای ${p.name} صادر شد`;
  return p.holdDeparture;
}

export function togglePlatformBoardingPaused(state: GameSnapshot, platformId: PlatformId): boolean {
  const p = state.platforms.find((pl) => pl.id === platformId);
  if (!p) return false;
  p.boardingPaused = !p.boardingPaused;
  state.lastNotice = p.boardingPaused
    ? `مسافرگیری در ${p.name} متوقف شد`
    : `مسافرگیری در ${p.name} از سر گرفته شد`;
  return p.boardingPaused;
}

export function dispatchPlatformNow(state: GameSnapshot, platformId: PlatformId): boolean {
  const p = state.platforms.find((pl) => pl.id === platformId);
  if (!p) return false;

  if (p.currentTrainId) {
    const train = state.trains.find((t) => t.id === p.currentTrainId);
    p.holdDeparture = false;
    p.dwellTimer = 0;
    const sigId: SignalId = platformId === 'p1' ? 'R2' : platformId === 'p2' ? 'R3' : 'R4';
    const sig = state.signals.find((s) => s.id === sigId);
    if (sig && sig.aspect === 'red') {
      sig.aspect = 'green';
    }
    if (train) {
      train.haltedByPlayer = false;
      train.boardingPlatform = null;
      train.t = Math.max(train.t, 0.52);
    }
    p.currentTrainId = null;
    p.boardingPhase = 'idle';
    state.lastNotice = `قطار از ${p.name} اعزام شد`;
    return true;
  }

  // Boost nearest approaching train slightly and reset arrival countdown
  p.nextArrivalCountdown = 0;
  state.lastNotice = `فراخوان فوری برای ${p.name} ثبت شد`;
  return true;
}

export function upgradeFacilityInState(state: GameSnapshot, facilityId: FacilityId): boolean {
  const fac = state.facilities.find((f) => f.id === facilityId);
  if (!fac) return false;
  if (fac.level >= fac.maxLevel) return false;
  if (state.coins < fac.upgradeCost) return false;
  state.coins -= fac.upgradeCost;
  fac.level += 1;
  fac.revenuePerVisit = Math.round(fac.revenuePerVisit * 1.35);
  fac.upgradeCost = Math.round(fac.upgradeCost * 1.65);
  if (facilityId === 'lounge') {
    for (const p of state.platforms) {
      p.maxQueue += 6;
    }
  }
  state.satisfaction = Math.min(100, state.satisfaction + 4);
  state.selectedFacilityId = facilityId;
  state.incomePerSec = computeIdleIncomePerSec(state.facilities);
  state.lastNotice = `${fac.name} به سطح ${fac.level} ارتقا یافت!`;
  return true;
}

export function upgradePlatformInState(state: GameSnapshot, platformId: PlatformId): boolean {
  const p = state.platforms.find((pl) => pl.id === platformId);
  if (!p || p.level >= 4) return false;
  const cost = 110 * p.level;
  if (state.coins < cost) return false;
  state.coins -= cost;
  p.level += 1;
  p.maxQueue += 6;
  state.satisfaction = Math.min(100, state.satisfaction + 3);
  state.lastNotice = `${p.name} به سطح ${p.level} ارتقا یافت!`;
  return true;
}

export function unlockOrDeployTrainInState(state: GameSnapshot, trainId: string): boolean {
  const train = state.trains.find((t) => t.id === trainId);
  if (!train) return false;
  if (!train.unlocked) {
    if (state.coins < train.unlockCost) return false;
    state.coins -= train.unlockCost;
    train.unlocked = true;
  }
  if (!train.activeOnTrack) {
    train.activeOnTrack = true;
    train.segmentId = 'west_approach';
    train.t = 0.05;
    train.haltedByPlayer = false;
    train.boardingPlatform = null;
    train.recoveryTimer = 2.0; // safe grace period at spawn
    state.selectedTrainId = train.id;
    state.lastNotice = `${train.name} وارد خطوط ریل شد!`;
    return true;
  }
  return false;
}

export interface StepEvent {
  type: 'boarded' | 'alighted' | 'departed' | 'collision' | 'warning' | 'victory' | 'defeat';
  platformId?: PlatformId;
  trainId?: string;
  coinsEarned?: number;
  position?: Vec3;
}

export function stepSimulation(state: GameSnapshot, rawDt: number): StepEvent[] {
  const events: StepEvent[] = [];
  if (state.phase !== 'playing') return events;
  const dt = Math.min(Math.max(rawDt, 0), 0.05);
  state.elapsedSeconds += dt;

  // 0. Idle cash generation over time from upgradable station facilities
  state.incomePerSec = computeIdleIncomePerSec(state.facilities);
  state.coins += state.incomePerSec * dt;

  const ticketingLevel = state.facilities.find((f) => f.id === 'ticketing')?.level ?? 1;
  const cafeLevel = state.facilities.find((f) => f.id === 'cafe')?.level ?? 1;
  const bookLevel = state.facilities.find((f) => f.id === 'bookshop')?.level ?? 1;

  // 1. Update platform passenger arrivals & queue generation
  const spawnRateMultiplier = 1 + (ticketingLevel - 1) * 0.25;
  for (const p of state.platforms) {
    p.nextArrivalCountdown -= dt * spawnRateMultiplier;
    if (p.nextArrivalCountdown <= 0) {
      p.nextArrivalCountdown = p.arrivalIntervalSec;
      const incomingBatch = 3 + p.level + Math.floor(ticketingLevel * 0.8);
      p.queueCount = Math.min(p.maxQueue, p.queueCount + incomingBatch);
    }
    if (p.queueCount >= p.maxQueue && p.boardingPhase === 'idle') {
      state.satisfaction = Math.max(20, state.satisfaction - dt * 0.6);
    }
  }

  // 2. Step each active train along the track graph
  for (const train of state.trains) {
    if (!train.activeOnTrack) continue;

    if (train.recoveryTimer > 0) {
      train.recoveryTimer = Math.max(0, train.recoveryTimer - dt);
    }

    const seg = TRACK_SEGMENTS[train.segmentId];
    if (!seg) continue;

    // Handle active boarding/alighting at a platform
    if (train.boardingPlatform) {
      const p = state.platforms.find((pl) => pl.id === train.boardingPlatform);
      if (!p) {
        train.boardingPlatform = null;
        continue;
      }
      train.currentSpeed = 0;
      p.currentTrainId = train.id;

      if (p.boardingPaused) {
        p.boardingPhase = 'held';
        continue;
      }

      if (p.dwellTimer > 0) {
        p.dwellTimer = Math.max(0, p.dwellTimer - dt);
        const progress = 1 - p.dwellTimer / Math.max(1, p.dwellDurationSec);

        if (progress < 0.4) {
          p.boardingPhase = 'alighting';
          if (train.passengersOnBoard > 0 && Math.random() < dt * 3.5) {
            const drop = Math.min(train.passengersOnBoard, 2 + p.level);
            train.passengersOnBoard -= drop;
            p.passengersAlightedThisStop += drop;
            p.servedTotal += drop;
            state.passengersServed += drop;
            const bonus = drop * (4 + cafeLevel + bookLevel);
            state.coins += bonus;
            state.satisfaction = Math.min(100, state.satisfaction + 0.35 * drop);
            events.push({
              type: 'alighted',
              platformId: p.id,
              trainId: train.id,
              coinsEarned: bonus,
              position: getTrainWorldTransform(train).pos,
            });
          }
        } else {
          p.boardingPhase = 'boarding';
          const seatsFree = train.capacity - train.passengersOnBoard;
          if (seatsFree > 0 && p.queueCount > 0 && Math.random() < dt * (3.5 + ticketingLevel * 0.8)) {
            const take = Math.min(seatsFree, p.queueCount, p.priorityMode === 'express' ? 4 : 3);
            p.queueCount -= take;
            train.passengersOnBoard += take;
            p.passengersBoardedThisStop += take;
            p.servedTotal += take;
            state.passengersServed += take;
            const ticketCoins = take * (6 + p.level * 2);
            state.coins += ticketCoins;
            state.satisfaction = Math.min(100, state.satisfaction + 0.25 * take);
            events.push({
              type: 'boarded',
              platformId: p.id,
              trainId: train.id,
              coinsEarned: ticketCoins,
              position: getTrainWorldTransform(train).pos,
            });
          }
        }
        continue;
      }

      // Dwell complete: check platform hold & exit signal
      const exitSigId: SignalId = p.id === 'p1' ? 'R2' : p.id === 'p2' ? 'R3' : 'R4';
      const exitSig = state.signals.find((s) => s.id === exitSigId);
      if (p.holdDeparture || (exitSig && exitSig.aspect === 'red')) {
        p.boardingPhase = p.holdDeparture ? 'held' : 'ready';
        train.haltedBySignal = exitSig?.aspect === 'red' ? exitSigId : null;
        continue;
      }

      // Depart!
      train.haltedBySignal = null;
      train.boardingPlatform = null;
      train.t = Math.max(train.t, (seg.platformStopT ?? 0.48) + 0.03);
      train.tripsCompleted += 1;
      p.currentTrainId = null;
      p.boardingPhase = 'idle';
      events.push({
        type: 'departed',
        platformId: p.id,
        trainId: train.id,
        position: getTrainWorldTransform(train).pos,
      });
    }

    // Check player manual stop
    if (train.haltedByPlayer) {
      train.currentSpeed = 0;
      continue;
    }

    // Check signal stop ahead on current segment
    let blockedBySignal: SignalId | null = null;
    if (seg.signalId && seg.signalT !== undefined) {
      const sig = state.signals.find((s) => s.id === seg.signalId);
      if (sig && sig.aspect === 'red') {
        if (train.t >= seg.signalT - 0.08 && train.t <= seg.signalT + 0.02) {
          blockedBySignal = sig.id;
        }
      }
    }
    train.haltedBySignal = blockedBySignal;
    if (blockedBySignal) {
      train.currentSpeed = 0;
      continue;
    }

    // Move along spline
    const targetSpeed = train.baseSpeed * train.speedMultiplier;
    train.currentSpeed = targetSpeed;
    const deltaT = (targetSpeed * dt) / Math.max(1, seg.length);
    const prevT = train.t;
    const nextT = prevT + deltaT;

    // Check platform arrival stop trigger
    if (seg.platformId && seg.platformStopT !== undefined) {
      const p = state.platforms.find((pl) => pl.id === seg.platformId);
      if (
        p &&
        !p.boardingPaused &&
        !p.currentTrainId &&
        prevT < seg.platformStopT &&
        nextT >= seg.platformStopT
      ) {
        train.t = seg.platformStopT;
        train.currentSpeed = 0;
        train.boardingPlatform = p.id;
        p.currentTrainId = train.id;
        p.dwellTimer = p.dwellDurationSec;
        p.passengersBoardedThisStop = 0;
        p.passengersAlightedThisStop = 0;
        p.boardingPhase = train.passengersOnBoard > 0 ? 'alighting' : 'boarding';
        continue;
      }
    }

    if (nextT >= 1) {
      const overflowDist = (nextT - 1) * seg.length;
      const nextSegId = getNextSegmentForSegment(seg.id, state.switches);
      const nextSeg = TRACK_SEGMENTS[nextSegId];
      train.segmentId = nextSegId;
      train.t = Math.min(0.95, overflowDist / Math.max(1, nextSeg.length));
    } else {
      train.t = nextT;
    }
  }

  // 3. Collision & Proximity Detection between active trains
  for (const train of state.trains) {
    train.collisionWarning = false;
  }

  const activeTrains = state.trains.filter((t) => t.activeOnTrack);
  for (let i = 0; i < activeTrains.length; i++) {
    for (let j = i + 1; j < activeTrains.length; j++) {
      const a = activeTrains[i];
      const b = activeTrains[j];
      const posA = getTrainWorldTransform(a).pos;
      const posB = getTrainWorldTransform(b).pos;
      const dx = posA.x - posB.x;
      const dz = posA.z - posB.z;
      const dist = Math.hypot(dx, dz);

      // Parallel platforms are 6.5m apart in Z, so 7.0 warn / 3.4 crash prevents false positives across adjacent platforms
      if (dist < 7.2 && Math.abs(dz) < 3.4) {
        a.collisionWarning = true;
        b.collisionWarning = true;
      }

      if (
        dist < 3.4 &&
        Math.abs(dz) < 2.1 &&
        a.recoveryTimer <= 0 &&
        b.recoveryTimer <= 0
      ) {
        state.safetyHearts = Math.max(0, state.safetyHearts - 1);
        state.satisfaction = Math.max(15, state.satisfaction - 12);
        a.recoveryTimer = 4.5;
        b.recoveryTimer = 4.5;
        // Separate colliding trains safely onto opposite sections
        b.haltedByPlayer = true;
        b.currentSpeed = 0;
        state.lastNotice = 'برخورد قطارها! یکی از قطارها متوقف شد — مراقب سیگنال‌ها باشید';
        events.push({
          type: 'collision',
          position: {
            x: (posA.x + posB.x) * 0.5,
            y: 0.8,
            z: (posA.z + posB.z) * 0.5,
          },
        });

        if (state.safetyHearts <= 0) {
          state.phase = 'gameover';
          state.outcome = 'defeat';
          events.push({ type: 'defeat' });
          return events;
        }
      }
    }
  }

  // 4. Victory check for current shift
  if (state.passengersServed >= state.shiftGoalPassengers) {
    state.phase = 'gameover';
    state.outcome = 'victory';
    events.push({ type: 'victory' });
  }

  return events;
}

export function advanceToNextShift(state: GameSnapshot): void {
  state.shift += 1;
  state.shiftGoalPassengers = state.passengersServed + 45 + (state.shift - 1) * 30;
  state.safetyHearts = state.maxSafetyHearts;
  state.phase = 'playing';
  state.outcome = null;
  state.lastNotice = `شیفت ${state.shift} آغاز شد!`;
}
