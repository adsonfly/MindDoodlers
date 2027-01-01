/**
 * Chapter progress and hearts Progress Storage (`src/game/progressStorage.ts`).
 *
 * Pure, unit-testable state transitions backed by localStorage:
 *  - Remembers the player's furthest chapter across sessions & game overs
 *    until the user explicitly clears app localStorage.
 *  - Enforces strict 3-heart chance lifecycle:
 *      - Every obstacle collision / defeat consumes 1 heart (chance over).
 *      - When hearts reach 0, player enters out-of-hearts revive state.
 *      - Claiming a Google AdMob rewarded ad grants +3 hearts and resumes right where player got out.
 *      - Declining the ad restarts the SAME level from the beginning with 3 hearts (never drops back a level).
 */
import type { ActiveLevel, HudSnapshot } from "./types";

export const PLAYER_PROGRESS_KEY = "minddoodlers_player_progress_v1";
export const MAX_CHANCE_HEARTS = 3;
export const AD_REWARD_HEARTS = 3;

export interface PlayerProgressData {
  currentLevel: ActiveLevel;
  level1Completed: boolean;
  level2Completed?: boolean;
  level3Completed?: boolean;
  level4Completed?: boolean;
  level5Completed?: boolean;
  level6Completed?: boolean;
  level8Completed?: boolean;
  level7Completed?: boolean;
  level2Hearts: number;
  chapterHearts?: Partial<Record<ActiveLevel, number>>;
  totalAdsClaimed: number;
}

export const DEFAULT_PLAYER_PROGRESS: PlayerProgressData = {
  currentLevel: 1,
  level1Completed: false,
  level2Completed: false,
  level2Hearts: MAX_CHANCE_HEARTS,
  totalAdsClaimed: 0,
};

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?(key: string): void;
}

function resolveStorage(storage?: StorageLike): StorageLike | undefined {
  if (storage) return storage;
  if (typeof window !== "undefined" && window.localStorage) {
    return window.localStorage;
  }
  return undefined;
}

function normalizeActiveLevel(val: unknown): ActiveLevel {
  if (val === 6) return 6;
  if (val === 8) return 8;
  if (val === 7) return 7;
  if (val === 5) return 5;
  if (val === 4) return 4;
  if (val === 3) return 3;
  if (val === 2) return 2;
  return 1;
}

function normalizeHearts(value: unknown) {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.max(0, Math.min(MAX_CHANCE_HEARTS, Math.floor(value))) : MAX_CHANCE_HEARTS;
}

// Level 2 retains its original save key. Changing chapters never refills a spent run.
export function heartsFor(level: ActiveLevel, progress = loadPlayerProgress()) {
  return normalizeHearts(level === 2 ? progress.level2Hearts : progress.chapterHearts?.[level]);
}

export function outOfHearts(hud: HudSnapshot | null) {
  return !!hud && (hud.hearts === 0 || hud.level6?.hearts === 0 ||
    !!(hud.level2?.outOfHearts || hud.level3?.outOfHearts || hud.level4?.outOfHearts));
}

function withHearts(progress: PlayerProgressData, level: ActiveLevel, value: number) {
  return level === 2 ? { ...progress, level2Hearts: value } :
    { ...progress, chapterHearts: { ...progress.chapterHearts, [level]: value } };
}

export function loadPlayerProgress(storage?: StorageLike): PlayerProgressData {
  try {
    const store = resolveStorage(storage);
    if (!store) return { ...DEFAULT_PLAYER_PROGRESS };
    const raw = store.getItem(PLAYER_PROGRESS_KEY);
    if (!raw) return { ...DEFAULT_PLAYER_PROGRESS };
    const parsed = JSON.parse(raw) as Partial<PlayerProgressData>;
    const lvl: ActiveLevel = normalizeActiveLevel(parsed.currentLevel);
    const hearts = normalizeHearts(parsed.level2Hearts);
    // Old builds stored 2–4 in one field. Preserve the active chapter on migration.
    const chapterHearts = parsed.chapterHearts ?? (lvl === 3 || lvl === 4 ? { [lvl]: hearts } : {});
    return {
      currentLevel: lvl,
      level1Completed: Boolean(parsed.level1Completed),
      level2Completed: Boolean(parsed.level2Completed),
      level3Completed: Boolean(parsed.level3Completed),
      level4Completed: parsed.level4Completed === true,
      level5Completed: parsed.level5Completed === true,
      level6Completed: parsed.level6Completed === true,
      level8Completed: parsed.level8Completed === true,
      level7Completed: parsed.level7Completed === true,
      level2Hearts: hearts,
      chapterHearts,
      totalAdsClaimed: typeof parsed.totalAdsClaimed === "number" ? Math.max(0, parsed.totalAdsClaimed) : 0,
    };
  } catch {
    return { ...DEFAULT_PLAYER_PROGRESS };
  }
}

export function savePlayerProgress(data: PlayerProgressData, storage?: StorageLike): PlayerProgressData {
  const normalized: PlayerProgressData = {
    currentLevel: normalizeActiveLevel(data.currentLevel),
    level1Completed: Boolean(data.level1Completed),
    level2Completed: Boolean(data.level2Completed),
    level3Completed: Boolean(data.level3Completed),
    level4Completed: data.level4Completed === true,
    level5Completed: data.level5Completed === true,
    level6Completed: data.level6Completed === true,
    level8Completed: data.level8Completed === true,
    level7Completed: data.level7Completed === true,
    level2Hearts: normalizeHearts(data.level2Hearts),
    chapterHearts: data.chapterHearts ?? {},
    totalAdsClaimed: Math.max(0, Math.floor(data.totalAdsClaimed)),
  };
  try {
    const store = resolveStorage(storage);
    store?.setItem(PLAYER_PROGRESS_KEY, JSON.stringify(normalized));
  } catch {
    // Ignore storage quota or sandbox errors
  }
  return normalized;
}

export function setPersistedCurrentLevel(
  level: ActiveLevel,
  opts?: { level1Completed?: boolean; level2Completed?: boolean; level3Completed?: boolean },
  storage?: StorageLike,
): PlayerProgressData {
  const prev = loadPlayerProgress(storage);
  // Once a higher level is reached, never downgrade currentLevel unless localStorage is cleared
  const nextLevel = Math.max(prev.currentLevel, level) as ActiveLevel;
  return savePlayerProgress(
    {
      ...prev,
      currentLevel: nextLevel,
      level1Completed: prev.level1Completed || Boolean(opts?.level1Completed),
      level2Completed: Boolean(prev.level2Completed) || Boolean(opts?.level2Completed),
      level3Completed: Boolean(prev.level3Completed) || Boolean(opts?.level3Completed),
    },
    storage,
  );
}

/** Only an actual ending earns a seal. Selecting a later map pin is not a win. */
export function completeChapter(level: ActiveLevel, storage?: StorageLike): PlayerProgressData {
  const previous = loadPlayerProgress(storage);
  return savePlayerProgress({
    ...previous,
    currentLevel: Math.max(previous.currentLevel, Math.min(8, level + 1)) as ActiveLevel,
    [`level${level}Completed`]: true,
  }, storage);
}

export function isCleared(progress: PlayerProgressData, level: ActiveLevel): boolean {
  return progress[`level${level}Completed`] === true;
}

export interface HeartCollisionResult {
  heartsRemaining: number;
  outOfHearts: boolean;
  progress: PlayerProgressData;
}

/** Deduct 1 heart on collision/defeat and persist immediately. */
export function consumeChanceHeart(currentHearts: number, storage?: StorageLike, level: ActiveLevel = 2): HeartCollisionResult {
  const prev = loadPlayerProgress(storage);
  const nextHearts = Math.max(0, Math.min(heartsFor(level, prev), normalizeHearts(currentHearts)) - 1);
  const progress = savePlayerProgress(withHearts(prev, level, nextHearts), storage);
  return {
    heartsRemaining: nextHearts,
    outOfHearts: nextHearts <= 0,
    progress,
  };
}

/** Grant +3 hearts after claiming a Google AdMob rewarded ad, keeping the player in their exact level & spot. */
export function claimRewardedAdHearts(storage?: StorageLike, level: ActiveLevel = 2): PlayerProgressData {
  const prev = loadPlayerProgress(storage);
  return savePlayerProgress(
    {
      ...withHearts(prev, level, AD_REWARD_HEARTS),
      totalAdsClaimed: prev.totalAdsClaimed + 1,
    },
    storage,
  );
}

/** Decline ad -> restart the SAME level from the beginning with 3 fresh hearts, NEVER demoting currentLevel. */
export function restartSameLevelWithoutAd(activeLevel: ActiveLevel, storage?: StorageLike): PlayerProgressData {
  const prev = loadPlayerProgress(storage);
  const lockedLevel = Math.max(prev.currentLevel, activeLevel) as ActiveLevel;
  return savePlayerProgress(
    {
      ...withHearts(prev, activeLevel, MAX_CHANCE_HEARTS),
      currentLevel: lockedLevel,
    },
    storage,
  );
}

export const GRAPHICS_QUALITY_KEY = "minddoodlers_graphics_quality_v1";

export type StoredGraphicsQuality = "low" | "medium" | "high";

/** Detect actual touch/mobile devices rather than narrow desktop preview panes. */
export function detectRealMobile(): boolean {
  if (typeof window === "undefined" || typeof navigator === "undefined") return false;
  if (/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent)) return true;
  const coarse = Boolean(window.matchMedia?.("(pointer: coarse)").matches);
  return coarse && navigator.maxTouchPoints > 0;
}

/** Start on High unless a player already chose a preset. */
export function loadGraphicsQuality(_isMobile: boolean, storage?: StorageLike): StoredGraphicsQuality {
  try {
    const store = resolveStorage(storage);
    const raw = store?.getItem(GRAPHICS_QUALITY_KEY);
    if (raw === "low" || raw === "medium" || raw === "high") return raw;
  } catch {
    // Ignore storage errors
  }
  return "high";
}

export function saveGraphicsQuality(quality: StoredGraphicsQuality, storage?: StorageLike): void {
  try {
    const store = resolveStorage(storage);
    store?.setItem(GRAPHICS_QUALITY_KEY, quality);
  } catch {
    // Ignore storage errors
  }
}

