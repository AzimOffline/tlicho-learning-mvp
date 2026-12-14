import { useSyncExternalStore } from "react";

/** Trail Dash preferences and personal bests. They stay on this device. */
export type TrailDashSettings = {
  enabled: boolean;
  sound: boolean;
  bestByCourse: Record<string, number>;
};

/**
 * Whether Practice offers the Trail Dash toggle at all. Each learner's own
 * setting still starts off. Set this to false to hide the toggle and never
 * start a run, whatever a device has saved.
 */
export const TRAIL_DASH_AVAILABLE: boolean = true;

export const TRAIL_DASH_STORAGE_KEY = "tlicho-trail-dash";

export const DEFAULT_TRAIL_DASH_SETTINGS: TrailDashSettings = {
  enabled: false,
  sound: true,
  bestByCourse: {},
};

export const parseTrailDashSettings = (
  raw: string | null
): TrailDashSettings => {
  try {
    const value = JSON.parse(raw ?? "") as Partial<TrailDashSettings> | null;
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
    return { ...DEFAULT_TRAIL_DASH_SETTINGS, bestByCourse: {} };
  }
};

// One shared copy so the toggle, the session and the summary agree.
let settings: TrailDashSettings | null = null;
const listeners = new Set<() => void>();

/** The settings as they are now, for code that reads them once. */
export const readTrailDashSettings = (): TrailDashSettings => {
  if (settings) return settings;
  try {
    settings = parseTrailDashSettings(
      window.localStorage.getItem(TRAIL_DASH_STORAGE_KEY)
    );
  } catch {
    settings = { ...DEFAULT_TRAIL_DASH_SETTINGS, bestByCourse: {} };
  }
  return settings;
};

export const updateTrailDashSettings = (patch: Partial<TrailDashSettings>) => {
  settings = { ...readTrailDashSettings(), ...patch };
  try {
    window.localStorage.setItem(
      TRAIL_DASH_STORAGE_KEY,
      JSON.stringify(settings)
    );
  } catch {
    // Storage can be unavailable; the choice still applies until restart.
  }
  for (const listener of listeners) listener();
};

/** Keeps the higher score. Returns true when this score is a new best. */
export const recordTrailDashBest = (courseId: string, score: number) => {
  const current = readTrailDashSettings();
  if (score <= (current.bestByCourse[courseId] ?? 0)) return false;
  updateTrailDashSettings({
    bestByCourse: { ...current.bestByCourse, [courseId]: score },
  });
  return true;
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const useTrailDashSettings = () =>
  useSyncExternalStore(
    subscribe,
    readTrailDashSettings,
    () => DEFAULT_TRAIL_DASH_SETTINGS
  );
