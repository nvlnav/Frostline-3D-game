import type { SaveData, UpgradeLevels } from './types';

const STORAGE_KEY = 'frostline_save_v1';

export const DEFAULT_UPGRADES: UpgradeLevels = {
  blade: 1,
  engine: 1,
  tires: 1,
  salt: 1,
  boost: 1,
  magnet: 1,
};

export const DEFAULT_SAVE: SaveData = {
  coins: 0,
  bestScore: 0,
  highestShift: 1,
  upgrades: { ...DEFAULT_UPGRADES },
  selectedPaint: 'amber',
  unlockedPaints: ['amber'],
  muted: false,
};

export function loadSave(): SaveData {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SAVE, upgrades: { ...DEFAULT_UPGRADES }, unlockedPaints: ['amber'] };
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    const upgrades: UpgradeLevels = {
      blade: clampLevel(parsed.upgrades?.blade),
      engine: clampLevel(parsed.upgrades?.engine),
      tires: clampLevel(parsed.upgrades?.tires),
      salt: clampLevel(parsed.upgrades?.salt),
      boost: clampLevel(parsed.upgrades?.boost),
      magnet: clampLevel(parsed.upgrades?.magnet),
    };
    const unlockedPaints = Array.isArray(parsed.unlockedPaints) && parsed.unlockedPaints.length > 0
      ? Array.from(new Set(['amber', ...parsed.unlockedPaints.filter((p) => typeof p === 'string')]))
      : ['amber'];
    const selectedPaint = typeof parsed.selectedPaint === 'string' && unlockedPaints.includes(parsed.selectedPaint)
      ? parsed.selectedPaint
      : 'amber';

    return {
      coins: typeof parsed.coins === 'number' && Number.isFinite(parsed.coins) ? Math.max(0, Math.floor(parsed.coins)) : 0,
      bestScore: typeof parsed.bestScore === 'number' && Number.isFinite(parsed.bestScore) ? Math.max(0, Math.floor(parsed.bestScore)) : 0,
      highestShift: typeof parsed.highestShift === 'number' && Number.isFinite(parsed.highestShift) ? Math.max(1, Math.floor(parsed.highestShift)) : 1,
      upgrades,
      selectedPaint,
      unlockedPaints,
      muted: Boolean(parsed.muted),
    };
  } catch {
    return { ...DEFAULT_SAVE, upgrades: { ...DEFAULT_UPGRADES }, unlockedPaints: ['amber'] };
  }
}

export function persistSave(data: SaveData): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

function clampLevel(val: unknown): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return 1;
  return Math.max(1, Math.min(5, Math.floor(val)));
}
