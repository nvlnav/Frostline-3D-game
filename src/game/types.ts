export type GamePhase = 'title' | 'playing' | 'paused' | 'shop' | 'victory' | 'gameover';

export type GameMode = 'shift' | 'zen';

export type UpgradeId = 'blade' | 'engine' | 'tires' | 'salt' | 'boost' | 'magnet';

export interface UpgradeLevels {
  blade: number;
  engine: number;
  tires: number;
  salt: number;
  boost: number;
  magnet: number;
}

export interface UpgradeDef {
  id: UpgradeId;
  name: string;
  shortDesc: string;
  maxLevel: number;
  costs: number[];
  levelLabels: string[];
  effectLabel: (level: number) => string;
}

export const UPGRADE_DEFS: UpgradeDef[] = [
  {
    id: 'blade',
    name: 'Plow Blade',
    shortDesc: 'Wider sweep & heavier push',
    maxLevel: 5,
    costs: [120, 260, 480, 820],
    levelLabels: ['Standard Steel', 'Wide Curved', 'Heavy V-Plow', 'Alpine Wing', 'Golden Titan'],
    effectLabel: (lv) => `${(2.6 + (lv - 1) * 0.62).toFixed(1)}m wide`,
  },
  {
    id: 'engine',
    name: 'Turbo Engine',
    shortDesc: 'Top speed & deep-snow torque',
    maxLevel: 5,
    costs: [100, 230, 440, 760],
    levelLabels: ['Stock Inline-4', 'Tuned V6', 'Mountain V8', 'Twin-Scroll', 'Apex Diesel'],
    effectLabel: (lv) => `${13 + (lv - 1) * 2.2} m/s`,
  },
  {
    id: 'tires',
    name: 'Winter Chains',
    shortDesc: 'Crisper drifts & ice grip',
    maxLevel: 5,
    costs: [90, 210, 400, 680],
    levelLabels: ['All-Season', 'Studded Tread', 'Steel Chains', 'Rally Spikes', 'Gold Grip'],
    effectLabel: (lv) => `+${(lv - 1) * 25}% control`,
  },
  {
    id: 'salt',
    name: 'Salt Spreader',
    shortDesc: 'Melt bonus & higher coin value',
    maxLevel: 5,
    costs: [140, 300, 540, 900],
    levelLabels: ['Dry Hopper', 'Coarse Salt', 'Brine Spray', 'Heated Mix', 'Prism Melt'],
    effectLabel: (lv) => `×${(1 + (lv - 1) * 0.35).toFixed(2)} payout`,
  },
  {
    id: 'boost',
    name: 'Boost Tank',
    shortDesc: 'Faster drift charge & longer thrust',
    maxLevel: 5,
    costs: [110, 240, 450, 750],
    levelLabels: ['Small Cell', 'Dual Canister', 'Nitrous Mix', 'Overdrive', 'Jet Spool'],
    effectLabel: (lv) => `${(2.4 + (lv - 1) * 0.85).toFixed(1)}s burn`,
  },
  {
    id: 'magnet',
    name: 'Coin Beacon',
    shortDesc: 'Pulls pickups & combo bonus',
    maxLevel: 5,
    costs: [100, 220, 420, 700],
    levelLabels: ['Short Coil', 'Copper Loop', 'Roof Dipole', 'Flux Beacon', 'Aurora Pull'],
    effectLabel: (lv) => `${(2.6 + (lv - 1) * 1.4).toFixed(1)}m pull`,
  },
];

export interface TruckPaint {
  id: string;
  name: string;
  hex: string;
  accentHex: string;
  cost: number;
}

export const TRUCK_PAINTS: TruckPaint[] = [
  { id: 'amber', name: 'Rescue Amber', hex: '#e9731e', accentHex: '#f6c24a', cost: 0 },
  { id: 'cranberry', name: 'Cranberry', hex: '#c83e3b', accentHex: '#f3d9a4', cost: 150 },
  { id: 'spruce', name: 'Spruce Mint', hex: '#2f8a75', accentHex: '#e6f2ec', cost: 200 },
  { id: 'cobalt', name: 'Cobalt Frost', hex: '#2f6db8', accentHex: '#a6d8f5', cost: 250 },
  { id: 'mustard', name: 'Alpine Gold', hex: '#d9a120', accentHex: '#273440', cost: 350 },
];

export interface SaveData {
  coins: number;
  bestScore: number;
  highestShift: number;
  upgrades: UpgradeLevels;
  selectedPaint: string;
  unlockedPaints: string[];
  muted: boolean;
}

export interface FloatingPopup {
  id: number;
  text: string;
  subText?: string;
  x: number; // viewport % (0-100)
  y: number; // viewport % (0-100)
  color: 'gold' | 'cyan' | 'white' | 'amber';
}

export interface HudSnapshot {
  phase: GamePhase;
  mode: GameMode;
  shift: number;
  timeRemaining: number;
  snowClearedPct: number;
  targetPct: number;
  score: number;
  coins: number;
  shiftCoins: number;
  speedKmh: number;
  boostCharge: number; // 0..1
  isBoosting: boolean;
  isDrifting: boolean;
  driftCombo: number; // 1..8
  driftBankValue: number;
  driftGracePct: number; // 0..1
  drivewaysCleared: number;
  drivewaysTotal: number;
  maxCombo: number;
  bestScore: number;
  upgrades: UpgradeLevels;
  selectedPaint: string;
  unlockedPaints: string[];
  muted: boolean;
  squallActive: boolean;
  canQuickBuy: boolean;
  popups: FloatingPopup[];
  bonusPerfect: boolean;
}

export interface DrivewayZone {
  id: string;
  name: string;
  x: number;
  z: number;
  w: number;
  d: number;
  reward: number;
}
