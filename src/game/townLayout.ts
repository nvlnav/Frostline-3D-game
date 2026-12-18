import type { DrivewayZone } from './types';

export const WORLD_SIZE = 62; // playable village core [-31, 31]
export const HALF_WORLD = WORLD_SIZE / 2;
export const SNOW_GRID = 64; // 64x64 grid over playable core

export interface RoadRect {
  x: number;
  z: number;
  w: number;
  d: number;
  isPlaza?: boolean;
}

export interface IcePatchDef {
  x: number;
  z: number;
  rx: number;
  rz: number;
  rot: number;
}

export type BuildingKind = 'bakery' | 'lodge' | 'clocktower' | 'post' | 'cabin';

export interface BuildingDef {
  id: string;
  kind: BuildingKind;
  x: number;
  z: number;
  rot: number; // radians around Y
  scale?: number;
  wallColor: number;
  roofColor: number;
  collisionRadius: number;
  halfW: number;
  halfD: number;
  chimneyOffset?: [number, number, number];
}

export interface PropDef {
  x: number;
  z: number;
  rot?: number;
  scale?: number;
  radius: number;
}

// Cozy alpine loop: outer scenic ring road + cross streets + central town square roundabout
export const ROAD_RECTS: RoadRect[] = [
  // Central Town Square (wide rounded drift playground!)
  { x: 0, z: 0, w: 14, d: 14, isPlaza: true },

  // North & South boulevards
  { x: 0, z: -18, w: 38, d: 6.2 },
  { x: 0, z: 18, w: 38, d: 6.2 },

  // West & East avenues
  { x: -18, z: 0, w: 6.2, d: 38 },
  { x: 18, z: 0, w: 6.2, d: 38 },

  // Cross-links into central square
  { x: 0, z: -10.5, w: 5.8, d: 9 },
  { x: 0, z: 10.5, w: 5.8, d: 9 },
  { x: -10.5, z: 0, w: 9, d: 5.8 },
  { x: 10.5, z: 0, w: 9, d: 5.8 },
];

// 5 Named priority driveways (clearing >= 85% awards a celebratory bonus payout!)
export const DRIVEWAY_ZONES: DrivewayZone[] = [
  { id: 'bakery', name: 'Hearth Bakery', x: -10.2, z: -23.4, w: 6.4, d: 5.4, reward: 140 },
  { id: 'lodge', name: 'Pinecrest Lodge', x: 10.2, z: -23.4, w: 7.0, d: 5.4, reward: 160 },
  { id: 'post', name: 'Alpine Post', x: -23.4, z: 9.8, w: 5.4, d: 6.2, reward: 130 },
  { id: 'cabin', name: 'Maple Cottage', x: 23.4, z: -9.8, w: 5.4, d: 6.2, reward: 130 },
  { id: 'chalet', name: 'Summit Chalet', x: 10.2, z: 23.4, w: 6.8, d: 5.4, reward: 150 },
];

// Natural slick blue-ice patches unlocked in Shift 2+ (and one small decorative rink edge in Shift 1)
export const ICE_PATCHES: IcePatchDef[] = [
  { x: -10.2, z: 18, rx: 3.4, rz: 2.1, rot: 0.1 },
  { x: 18, z: 9.5, rx: 2.2, rz: 3.6, rot: -0.08 },
  { x: 9.5, z: -18, rx: 3.2, rz: 2.0, rot: 0.15 },
];

// Cozy village architecture framing the snowy roads
export const BUILDINGS: BuildingDef[] = [
  // North side (behind driveways)
  {
    id: 'b_bakery',
    kind: 'bakery',
    x: -10.2,
    z: -28.6,
    rot: 0,
    wallColor: 0xe6cdb2,
    roofColor: 0x7e4238,
    collisionRadius: 3.2,
    halfW: 3.0,
    halfD: 2.4,
    chimneyOffset: [1.6, 4.9, -0.5],
  },
  {
    id: 'b_lodge',
    kind: 'lodge',
    x: 10.2,
    z: -28.8,
    rot: 0,
    wallColor: 0xa6744c,
    roofColor: 0x47525e,
    collisionRadius: 3.6,
    halfW: 3.6,
    halfD: 2.6,
    chimneyOffset: [-1.8, 5.4, -0.6],
  },
  // West side
  {
    id: 'b_post',
    kind: 'post',
    x: -28.5,
    z: 9.8,
    rot: Math.PI / 2,
    wallColor: 0x8ea9b8,
    roofColor: 0x4f3e38,
    collisionRadius: 3.0,
    halfW: 2.6,
    halfD: 2.4,
    chimneyOffset: [1.2, 4.6, -0.5],
  },
  {
    id: 'b_cabin_nw',
    kind: 'cabin',
    x: -28.2,
    z: -9.8,
    rot: Math.PI / 2,
    wallColor: 0xb5865d,
    roofColor: 0x5c3e35,
    collisionRadius: 2.7,
    halfW: 2.4,
    halfD: 2.1,
    chimneyOffset: [1.0, 4.1, -0.4],
  },
  // East side
  {
    id: 'b_cabin_ne',
    kind: 'cabin',
    x: 28.5,
    z: -9.8,
    rot: -Math.PI / 2,
    wallColor: 0xd9c2a3,
    roofColor: 0x3b5954,
    collisionRadius: 2.8,
    halfW: 2.5,
    halfD: 2.2,
    chimneyOffset: [-1.0, 4.2, -0.4],
  },
  {
    id: 'b_cabin_se',
    kind: 'cabin',
    x: 28.4,
    z: 9.8,
    rot: -Math.PI / 2,
    wallColor: 0xa1624f,
    roofColor: 0x494442,
    collisionRadius: 2.7,
    halfW: 2.4,
    halfD: 2.2,
    chimneyOffset: [1.0, 4.1, -0.4],
  },
  // South side
  {
    id: 'b_chalet',
    kind: 'lodge',
    x: 10.2,
    z: 28.6,
    rot: Math.PI,
    wallColor: 0xb88b64,
    roofColor: 0x6b3b34,
    collisionRadius: 3.4,
    halfW: 3.2,
    halfD: 2.4,
    chimneyOffset: [1.5, 5.1, -0.5],
  },
  {
    id: 'b_cabin_sw',
    kind: 'cabin',
    x: -10.2,
    z: 28.4,
    rot: Math.PI,
    wallColor: 0xc2d1d6,
    roofColor: 0x475261,
    collisionRadius: 2.7,
    halfW: 2.4,
    halfD: 2.2,
    chimneyOffset: [-1.1, 4.2, -0.4],
  },
  // Inner courtyard landmark cottages (in the 4 grassy corners around the plaza!)
  {
    id: 'b_clocktower',
    kind: 'clocktower',
    x: -10.6,
    z: -10.6,
    rot: Math.PI / 4,
    wallColor: 0xefe5d8,
    roofColor: 0x2f4f5c,
    collisionRadius: 2.5,
    halfW: 2.1,
    halfD: 2.1,
  },
  {
    id: 'b_kiosk_ne',
    kind: 'cabin',
    x: 10.8,
    z: -10.8,
    rot: -Math.PI * 0.75,
    scale: 0.78,
    wallColor: 0x9c6d4d,
    roofColor: 0x733a33,
    collisionRadius: 2.0,
    halfW: 1.9,
    halfD: 1.7,
    chimneyOffset: [0.8, 3.3, -0.2],
  },
  {
    id: 'b_kiosk_sw',
    kind: 'cabin',
    x: -10.8,
    z: 10.8,
    rot: Math.PI * 0.25,
    scale: 0.78,
    wallColor: 0xd9c2a3,
    roofColor: 0x3b5954,
    collisionRadius: 2.0,
    halfW: 1.9,
    halfD: 1.7,
    chimneyOffset: [-0.8, 3.3, -0.2],
  },
  {
    id: 'b_kiosk_se',
    kind: 'bakery',
    x: 10.8,
    z: 10.8,
    rot: -Math.PI * 0.25,
    scale: 0.76,
    wallColor: 0xe6d2bd,
    roofColor: 0x5c3e35,
    collisionRadius: 2.1,
    halfW: 2.0,
    halfD: 1.8,
    chimneyOffset: [0.8, 3.5, -0.3],
  },
];

// Cozy cast-iron streetlamps lining the town square & avenues
export const LAMP_POSITIONS: [number, number][] = [
  [-6.9, -6.9],
  [6.9, -6.9],
  [-6.9, 6.9],
  [6.9, 6.9],
  [-14.6, -14.6],
  [14.6, -14.6],
  [-14.6, 14.6],
  [14.6, 14.6],
  [0, -21.6],
  [0, 21.6],
  [-21.6, 0],
  [21.6, 0],
  [-14.2, -22.2],
  [14.2, -22.2],
  [-22.2, 13.8],
  [22.2, -13.8],
  [14.2, 22.2],
];

// Cheerful snowmen placed where players can playfully bonk them!
export const SNOWMAN_POSITIONS: PropDef[] = [
  { x: -7.8, z: -13.6, rot: 0.6, radius: 0.68 },
  { x: 7.8, z: 13.6, rot: -1.1, radius: 0.68 },
  { x: 14.0, z: -6.8, rot: -0.5, radius: 0.68 },
  { x: -14.0, z: 6.8, rot: 1.3, radius: 0.68 },
  { x: -5.2, z: -22.6, rot: 0.2, radius: 0.68 },
  { x: 5.2, z: 22.6, rot: 2.8, radius: 0.68 },
  { x: 22.6, z: 4.5, rot: -1.6, radius: 0.68 },
];

// Check whether a world (x, z) lies on a plowable road or driveway
export function isRoadAt(x: number, z: number): boolean {
  for (let i = 0; i < ROAD_RECTS.length; i++) {
    const r = ROAD_RECTS[i];
    if (r.isPlaza) {
      // Rounded cozy town square plaza
      const dx = Math.abs(x - r.x);
      const dz = Math.abs(z - r.z);
      const hw = r.w * 0.5;
      const hd = r.d * 0.5;
      const corner = 2.6;
      if (dx <= hw && dz <= hd) {
        if (dx > hw - corner && dz > hd - corner) {
          const cx = dx - (hw - corner);
          const cz = dz - (hd - corner);
          if (cx * cx + cz * cz <= corner * corner) return true;
        } else {
          return true;
        }
      }
    } else if (Math.abs(x - r.x) <= r.w * 0.5 && Math.abs(z - r.z) <= r.d * 0.5) {
      return true;
    }
  }
  for (let i = 0; i < DRIVEWAY_ZONES.length; i++) {
    const d = DRIVEWAY_ZONES[i];
    if (Math.abs(x - d.x) <= d.w * 0.5 && Math.abs(z - d.z) <= d.d * 0.5) {
      return true;
    }
  }
  return false;
}

export function isInDriveway(x: number, z: number, zone: DrivewayZone): boolean {
  return Math.abs(x - zone.x) <= zone.w * 0.5 && Math.abs(z - zone.z) <= zone.d * 0.5;
}

export function isIceAt(x: number, z: number): boolean {
  for (let i = 0; i < ICE_PATCHES.length; i++) {
    const p = ICE_PATCHES[i];
    const dx = x - p.x;
    const dz = z - p.z;
    const c = Math.cos(-p.rot);
    const s = Math.sin(-p.rot);
    const lx = dx * c - dz * s;
    const lz = dx * s + dz * c;
    if ((lx * lx) / (p.rx * p.rx) + (lz * lz) / (p.rz * p.rz) <= 1) {
      return true;
    }
  }
  return false;
}

// Smooth alpine valley height outside the flat village bowl
export function terrainHeightAt(x: number, z: number): number {
  const dist = Math.max(Math.abs(x), Math.abs(z));
  const radial = Math.hypot(x, z);
  const edge = Math.max(dist - 31, radial - 36);
  if (edge <= 0) return 0;

  const rise = Math.pow(edge * 0.145, 1.52);
  const wave =
    Math.sin(x * 0.085) * Math.cos(z * 0.075) * 1.45 +
    Math.sin(x * 0.19 + z * 0.14) * 0.6;
  const blend = Math.min(1, edge / 10);
  return Math.max(0, rise + wave * blend);
}

// Deterministic pseudo-random helper so town looks handcrafted and consistent
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
