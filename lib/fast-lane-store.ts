import { useSyncExternalStore } from "react";

/** Fast Lane preferences and personal bests. They stay on this device. */
export type FastLaneSettings = {
  enabled: boolean;
  sound: boolean;
  bestByCourse: Record<string, number>;
};

/**
 * Whether Practice offers the Fast Lane toggle at all. Each learner's own
 * setting still starts off. Set this to false to hide the toggle and never
 * start a run, whatever a device has saved.
 */
export const FAST_LANE_AVAILABLE: boolean = true;

export const FAST_LANE_STORAGE_KEY = "tlicho-fast-lane";

export const DEFAULT_FAST_LANE_SETTINGS: FastLaneSettings = {
  enabled: false,
  sound: true,
  bestByCourse: {},
};

export const parseFastLaneSettings = (raw: string | null): FastLaneSettings => {
  try {
    const value = JSON.parse(raw ?? "") as Partial<FastLaneSettings> | null;
    if (!value || typeof value !== "object") throw new Error();
    const best =
      value.bestByCourse && typeof value.bestByCourse === "object"
        ? value.bestByCourse
        : {};
    return {
      enabled: value.enabled === true,
      sound: value.sound !== false,
      bestByCourse: Object.fromEntries(
        Object.entries(best).filter(
          ([, score]) => typeof score === "number" && score >= 0
        )
      ),
    };
  } catch {
    return { ...DEFAULT_FAST_LANE_SETTINGS, bestByCourse: {} };
  }
};

// One shared copy so the toggle, the session and the summary agree.
let settings: FastLaneSettings | null = null;
const listeners = new Set<() => void>();

/** The settings as they are now, for code that reads them once. */
export const readFastLaneSettings = (): FastLaneSettings => {
  if (settings) return settings;
  try {
    settings = parseFastLaneSettings(
      window.localStorage.getItem(FAST_LANE_STORAGE_KEY)
    );
  } catch {
    settings = { ...DEFAULT_FAST_LANE_SETTINGS, bestByCourse: {} };
  }
  return settings;
};

export const updateFastLaneSettings = (patch: Partial<FastLaneSettings>) => {
  settings = { ...readFastLaneSettings(), ...patch };
  try {
    window.localStorage.setItem(
      FAST_LANE_STORAGE_KEY,
      JSON.stringify(settings)
    );
  } catch {
    // Storage can be unavailable; the choice still applies until restart.
  }
  for (const listener of listeners) listener();
};

/** Keeps the higher score. Returns true when this score is a new best. */
export const recordFastLaneBest = (courseId: string, score: number) => {
  const current = readFastLaneSettings();
  if (score <= (current.bestByCourse[courseId] ?? 0)) return false;
  updateFastLaneSettings({
    bestByCourse: { ...current.bestByCourse, [courseId]: score },
  });
  return true;
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const useFastLaneSettings = () =>
  useSyncExternalStore(
    subscribe,
    readFastLaneSettings,
    () => DEFAULT_FAST_LANE_SETTINGS
  );
