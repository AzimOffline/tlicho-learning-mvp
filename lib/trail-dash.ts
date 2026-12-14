import type { PracticeActivity } from "@/lib/practice-activities";

/**
 * Trail Dash: an optional lane-runner way to answer Practice cards, ported from
 * NextHop's Fast Lane (MIT) with its rules unchanged. This module is the game's rules only.
 * It never decides which option is right; the session grades the lane the
 * learner committed to, saves it like a normal Practice answer, and feeds the
 * result back in with resolveGate. Functions mutate the run they are given
 * because the session steps it once per animation frame.
 */

export const MAX_SHIELDS = 3;
export const MAX_MULTIPLIER = 5;
export const GATE_POINTS = 100;
export const BIT_POINTS = 10;
export const BARRIER_PENALTY = 50;
export const BOOST_SPEED = 2.6;
export const BOOST_BONUS = 1.5;
/** Depth at which the lane locks and the answer is sent for grading. */
export const COMMIT_DEPTH = 0.08;
/** How long a barrier hit shakes the view, in milliseconds. */
export const BUMP_MS = 500;

const MIN_GATE_SECONDS = 2.6;
const MAX_GATE_SECONDS = 9;

export type LaneItem = { lane: number; at: number; used: boolean };

export type GateResult = { correct: boolean; gain: number; boosted: boolean };

export type Gate = {
  id: string;
  lanes: number;
  /** 1 at the horizon, 0 at the craft. */
  depth: number;
  seconds: number;
  boost: boolean;
  committed: boolean;
  phase: "approach" | "verifying" | "resolved";
  bits: LaneItem[];
  barriers: LaneItem[];
  bump: number;
  result?: GateResult;
};

export type LaneRun = {
  lane: number;
  score: number;
  streak: number;
  bestStreak: number;
  shields: number;
  bits: number;
  gates: number;
  cleared: number;
  gate?: Gate;
};

export type LaneEvent = "bit" | "barrier" | "commit" | "arrive";

export type LaneStats = Pick<
  LaneRun,
  "score" | "bestStreak" | "shields" | "bits" | "gates" | "cleared"
>;

/**
 * A card can be a gate when it is one choice among two to four plain options.
 * Every Practice card is single-answer; a card that has to be heard before it
 * can be answered is extra material, like NextHop's evidence, so it is a pit stop.
 */
export const isGateCard = (
  activity: Pick<PracticeActivity, "options" | "focusLanguage">
) =>
  activity.options.length >= 2 &&
  activity.options.length <= 4 &&
  activity.focusLanguage !== "Audio";

/** The characters a learner has to read before choosing a lane. */
export const gateTextLength = (
  activity: Pick<PracticeActivity, "instruction" | "focusText" | "options">
) =>
  activity.instruction.length +
  (activity.focusText?.length ?? 0) +
  activity.options.reduce((total, option) => total + option.text.length, 0);

export const multiplierFor = (streak: number) =>
  1 + Math.min(MAX_MULTIPLIER - 1, Math.max(0, streak));

/** Longer cards approach more slowly; a streak tightens the pace. */
export const gateSeconds = (textLength: number, streak: number) =>
  Math.min(
    MAX_GATE_SECONDS,
    Math.max(
      MIN_GATE_SECONDS,
      3.2 + textLength / 28 - 0.25 * Math.min(4, Math.max(0, streak))
    )
  );

const hash = (text: string) => {
  let value = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    value ^= text.charCodeAt(index);
    value = Math.imul(value, 16777619);
  }
  return value >>> 0;
};

/**
 * Bits and barriers for one gate, fixed by the card so a reload shows the same
 * road. Each barrier row blocks one lane, so there is always a way through.
 */
export const layoutGate = (id: string, lanes: number) => {
  const pick = (salt: string) => hash(`${id}#${salt}`) % lanes;
  return {
    bits: [0.2, 0.5, 0.8].map((at, index) => ({
      lane: pick(`bit${index}`),
      at,
      used: false,
    })),
    barriers: [0.35, 0.65].map((at, index) => ({
      lane: pick(`barrier${index}`),
      at,
      used: false,
    })),
  };
};

export const createRun = (): LaneRun => ({
  lane: 0,
  score: 0,
  streak: 0,
  bestStreak: 0,
  shields: MAX_SHIELDS,
  bits: 0,
  gates: 0,
  cleared: 0,
});

export const isWipedOut = (run: LaneRun) => run.shields === 0;

export const laneStats = (run: LaneRun): LaneStats => ({
  score: run.score,
  bestStreak: run.bestStreak,
  shields: run.shields,
  bits: run.bits,
  gates: run.gates,
  cleared: run.cleared,
});

export const startGate = (
  run: LaneRun,
  card: { id: string; lanes: number; textLength: number }
) => {
  run.lane = Math.min(card.lanes - 1, Math.floor((card.lanes - 1) / 2));
  run.gate = {
    id: card.id,
    lanes: card.lanes,
    depth: 1,
    seconds: gateSeconds(card.textLength, run.streak),
    boost: false,
    committed: false,
    phase: "approach",
    bump: 0,
    ...layoutGate(card.id, card.lanes),
  };
  return run.gate;
};

/** Boost rushes the gate and raises its reward; it ends at the gate or a barrier. */
export const boost = (run: LaneRun) => {
  const gate = run.gate;
  if (!gate || gate.phase !== "approach" || gate.boost) return false;
  gate.boost = true;
  return true;
};

/** Moves to a lane until the gate locks. Steering into the current lane boosts. */
export const steer = (run: LaneRun, lane: number): "moved" | "boost" | null => {
  const gate = run.gate;
  if (!gate || gate.committed || gate.phase !== "approach") return null;
  const next = Math.min(gate.lanes - 1, Math.max(0, lane));
  if (next === run.lane) return boost(run) ? "boost" : null;
  run.lane = next;
  return "moved";
};

/** Advances the approach and reports what the craft ran into on the way. */
export const stepRun = (run: LaneRun, elapsedMs: number): LaneEvent[] => {
  const gate = run.gate;
  if (!gate) return [];
  gate.bump = Math.max(0, gate.bump - elapsedMs);
  if (gate.phase !== "approach") return [];
  const events: LaneEvent[] = [];
  const before = gate.depth;
  gate.depth = Math.max(
    0,
    before -
      (elapsedMs / (gate.seconds * 1000)) * (gate.boost ? BOOST_SPEED : 1)
  );
  const reached = (item: LaneItem) =>
    !item.used &&
    before > item.at &&
    gate.depth <= item.at &&
    item.lane === run.lane;
  for (const bit of gate.bits)
    if (reached(bit)) {
      bit.used = true;
      run.bits += 1;
      run.score += BIT_POINTS;
      events.push("bit");
    }
  for (const barrier of gate.barriers)
    if (reached(barrier)) {
      barrier.used = true;
      run.score = Math.max(0, run.score - BARRIER_PENALTY);
      gate.boost = false;
      gate.bump = BUMP_MS;
      events.push("barrier");
    }
  if (!gate.committed && gate.depth <= COMMIT_DEPTH) {
    gate.committed = true;
    events.push("commit");
  }
  if (gate.depth === 0) {
    gate.phase = "verifying";
    events.push("arrive");
  }
  return events;
};

/** Applies the server's verdict on the committed lane. A gate resolves once. */
export const resolveGate = (run: LaneRun, correct: boolean) => {
  const gate = run.gate;
  if (!gate || gate.phase === "resolved") return gate?.result;
  const gain = correct
    ? Math.round(
        GATE_POINTS * multiplierFor(run.streak) * (gate.boost ? BOOST_BONUS : 1)
      )
    : 0;
  gate.result = { correct, gain, boosted: correct && gate.boost };
  gate.phase = "resolved";
  gate.committed = true;
  gate.boost = false;
  run.gates += 1;
  if (correct) {
    run.score += gain;
    run.streak += 1;
    run.bestStreak = Math.max(run.bestStreak, run.streak);
    run.cleared += 1;
  } else {
    run.shields = Math.max(0, run.shields - 1);
    run.streak = 0;
  }
  return gate.result;
};

/** A card answered outside a gate keeps the streak when right and never costs a shield. */
export const recordPitStop = (run: LaneRun, correct: boolean) => {
  run.gate = undefined;
  if (correct) {
    run.streak += 1;
    run.bestStreak = Math.max(run.bestStreak, run.streak);
  } else run.streak = 0;
};

/**
 * Perspective for the road: scale is 1 at the craft and 0.2 at the horizon, and
 * `rise` is how far down the road an item sits, from 0 (horizon) to 1 (craft).
 */
export const projectDepth = (depth: number) => {
  const scale = 1 / (1 + 4 * Math.max(depth, -0.12));
  return { scale, rise: (scale - 0.2) / 0.8 };
};

/** "A", "B", "C", "D" for a lane. */
export const laneLetter = (lane: number) => String.fromCharCode(65 + lane);
