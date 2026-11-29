export type GamePhase = 'title' | 'playing' | 'paused' | 'gameover';

export type PlatformId = 'p1' | 'p2' | 'p3';

export type SwitchId = 'S1' | 'S2' | 'S3' | 'S4';

export type SignalId = 'R1' | 'R2' | 'R3' | 'R4';

export type FacilityId = 'ticketing' | 'cafe' | 'bookshop' | 'lounge';

export type BoardingPhase = 'idle' | 'alighting' | 'boarding' | 'ready' | 'held';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface TrackSegmentDef {
  id: string;
  label: string;
  points: Vec3[];
  length: number;
  nextSegmentId: string | null;
  switchId?: SwitchId;
  signalId?: SignalId;
  signalT?: number;
  platformId?: PlatformId;
  platformStopT?: number;
}

export interface SwitchState {
  id: SwitchId;
  label: string;
  shortCode: string;
  branch: 'main' | 'alt';
  mainTargetId: string;
  altTargetId: string;
  mainLabel: string;
  altLabel: string;
  position: Vec3;
}

export interface SignalState {
  id: SignalId;
  label: string;
  shortCode: string;
  aspect: 'green' | 'red';
  segmentId: string;
  stopT: number;
  position: Vec3;
  autoReleaseOnBoardComplete: boolean;
}

export interface PlatformScheduleState {
  id: PlatformId;
  name: string;
  colorHex: string;
  colorNum: number;
  level: number;
  queueCount: number;
  maxQueue: number;
  arrivalIntervalSec: number;
  nextArrivalCountdown: number;
  dwellDurationSec: number;
  dwellTimer: number;
  holdDeparture: boolean;
  boardingPaused: boolean;
  priorityMode: 'standard' | 'express';
  boardingPhase: BoardingPhase;
  currentTrainId: string | null;
  passengersBoardedThisStop: number;
  passengersAlightedThisStop: number;
  servedTotal: number;
}

export interface FacilityState {
  id: FacilityId;
  name: string;
  subtitle: string;
  level: number;
  maxLevel: number;
  upgradeCost: number;
  revenuePerVisit: number;
}

export interface TrainBlueprint {
  id: string;
  name: string;
  type: 'bullet' | 'metro' | 'diesel' | 'imperial';
  primaryHex: string;
  primaryNum: number;
  accentNum: number;
  baseSpeed: number;
  capacity: number;
  carCount: number;
  unlockCost: number;
}

export interface TrainRuntimeState {
  id: string;
  name: string;
  type: 'bullet' | 'metro' | 'diesel' | 'imperial';
  primaryHex: string;
  primaryNum: number;
  accentNum: number;
  unlocked: boolean;
  unlockCost: number;
  activeOnTrack: boolean;
  segmentId: string;
  t: number;
  baseSpeed: number;
  speedMultiplier: number; // 0.65 (slow), 1 (normal), 1.35 (fast)
  currentSpeed: number;
  capacity: number;
  passengersOnBoard: number;
  carCount: number;
  haltedByPlayer: boolean;
  haltedBySignal: SignalId | null;
  boardingPlatform: PlatformId | null;
  collisionWarning: boolean;
  recoveryTimer: number;
  tripsCompleted: number;
}

export interface GameSnapshot {
  phase: GamePhase;
  outcome: 'victory' | 'defeat' | null;
  shift: number;
  shiftGoalPassengers: number;
  passengersServed: number;
  coins: number;
  incomePerSec: number;
  satisfaction: number; // 0..100
  safetyHearts: number;
  maxSafetyHearts: number;
  elapsedSeconds: number;
  selectedPlatformId: PlatformId;
  selectedTrainId: string | null;
  selectedSwitchId: SwitchId | null;
  selectedSignalId: SignalId | null;
  selectedFacilityId: FacilityId | null;
  lastNotice: string | null;
  muted: boolean;
  platforms: PlatformScheduleState[];
  switches: SwitchState[];
  signals: SignalState[];
  facilities: FacilityState[];
  trains: TrainRuntimeState[];
}
