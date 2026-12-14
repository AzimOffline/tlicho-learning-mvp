import assert from "node:assert/strict";
import test from "node:test";

import {
  BARRIER_PENALTY,
  BIT_POINTS,
  COMMIT_DEPTH,
  GATE_POINTS,
  MAX_MULTIPLIER,
  MAX_SHIELDS,
  boost,
  createRun,
  gateSeconds,
  gateTextLength,
  isGateCard,
  isWipedOut,
  laneLetter,
  layoutGate,
  multiplierFor,
  recordPitStop,
  resolveGate,
  startGate,
  steer,
  stepRun,
} from "../lib/trail-dash";
import {
  DEFAULT_TRAIL_DASH_SETTINGS,
  TRAIL_DASH_AVAILABLE,
  TRAIL_DASH_STORAGE_KEY,
  parseTrailDashSettings,
} from "../lib/trail-dash-store";
import {
  buildPracticeActivity,
  type PracticeActivity,
} from "../lib/practice-activities";

const card = (
  options: number,
  focusLanguage: PracticeActivity["focusLanguage"] = "Tłı̨chǫ"
) =>
  ({
    focusLanguage,
    options: Array.from({ length: options }, (_, index) => ({
      id: `o${index}`,
      text: `Option ${index}`,
      correct: index === 0,
    })),
  }) as Pick<PracticeActivity, "options" | "focusLanguage">;

const gate = (lanes = 3, id = "card") => {
  const run = createRun();
  startGate(run, { id, lanes, textLength: 60 });
  // Clear the road so a test only meets what it places itself.
  run.gate!.bits = [];
  run.gate!.barriers = [];
  return run;
};

const drive = (run: ReturnType<typeof createRun>, ms: number) => {
  const events: string[] = [];
  for (let elapsed = 0; elapsed < ms; elapsed += 16)
    events.push(...stepRun(run, 16));
  return events;
};

test("only cards with two to four plain options are gates", () => {
  assert.equal(isGateCard(card(2)), true);
  assert.equal(isGateCard(card(4)), true);
  assert.equal(isGateCard(card(4, "English")), true);
  assert.equal(isGateCard(card(1)), false);
  assert.equal(isGateCard(card(5)), false);
  // A card heard before it can be answered is a pit stop, like evidence.
  assert.equal(isGateCard(card(3, "Audio")), false);
});

test("a gate's road is fixed by its card and always leaves a way through", () => {
  for (const lanes of [2, 3, 4])
    for (let index = 0; index < 50; index += 1) {
      const id = `card-${index}`;
      const layout = layoutGate(id, lanes);
      assert.deepEqual(layout, layoutGate(id, lanes));
      for (const item of [...layout.bits, ...layout.barriers])
        assert.ok(item.lane >= 0 && item.lane < lanes);
      // One barrier per row can never close every lane.
      const rows = new Set(layout.barriers.map((barrier) => barrier.at));
      assert.equal(rows.size, layout.barriers.length);
    }
});

test("longer cards approach more slowly and a streak tightens the pace", () => {
  assert.ok(gateSeconds(200, 0) > gateSeconds(40, 0));
  assert.ok(gateSeconds(80, 3) < gateSeconds(80, 0));
  assert.equal(gateSeconds(80, 4), gateSeconds(80, 9));
  assert.ok(gateSeconds(0, 9) >= 2.6);
  assert.ok(gateSeconds(5000, 0) <= 9);
});

test("the multiplier grows with the streak and stops at its cap", () => {
  assert.equal(multiplierFor(0), 1);
  assert.equal(multiplierFor(2), 3);
  assert.equal(multiplierFor(40), MAX_MULTIPLIER);
});

test("a correct gate pays by the multiplier and a boost pays half again", () => {
  const run = gate();
  assert.deepEqual(resolveGate(run, true), {
    correct: true,
    gain: GATE_POINTS,
    boosted: false,
  });
  assert.equal(run.streak, 1);
  startGate(run, { id: "next", lanes: 2, textLength: 10 });
  assert.equal(boost(run), true);
  assert.equal(boost(run), false);
  assert.equal(resolveGate(run, true)?.gain, GATE_POINTS * 2 * 1.5);
  assert.equal(run.score, GATE_POINTS + GATE_POINTS * 3);
  assert.equal(run.cleared, 2);
});

test("a wrong gate costs a shield and the streak, and three end the run", () => {
  const run = gate();
  run.streak = 3;
  resolveGate(run, false);
  assert.equal(run.shields, MAX_SHIELDS - 1);
  assert.equal(run.streak, 0);
  assert.equal(run.score, 0);
  for (const id of ["b", "c"]) {
    startGate(run, { id, lanes: 2, textLength: 10 });
    resolveGate(run, false);
  }
  assert.equal(isWipedOut(run), true);
  assert.equal(run.gates, 3);
});

test("a gate resolves once, however often the verdict arrives", () => {
  const run = gate();
  resolveGate(run, true);
  resolveGate(run, true);
  resolveGate(run, false);
  assert.equal(run.score, GATE_POINTS);
  assert.equal(run.gates, 1);
  assert.equal(run.shields, MAX_SHIELDS);
});

test("bits score and barriers cost points only", () => {
  const run = gate();
  run.streak = 2;
  run.score = 200;
  run.gate!.bits = [{ lane: run.lane, at: 0.9, used: false }];
  run.gate!.barriers = [
    { lane: run.lane, at: 0.8, used: false },
    { lane: run.lane + 1, at: 0.7, used: false },
  ];
  boost(run);
  const events = drive(run, 20000);
  assert.deepEqual(events, ["bit", "barrier", "commit", "arrive"]);
  assert.equal(run.bits, 1);
  assert.equal(run.score, 200 + BIT_POINTS - BARRIER_PENALTY);
  assert.equal(run.streak, 2);
  assert.equal(run.shields, MAX_SHIELDS);
  assert.equal(run.gate!.boost, false);
});

test("the lane locks at the commit line and the gate waits for its verdict", () => {
  const run = gate(3);
  assert.equal(run.lane, 1);
  assert.equal(steer(run, 2), "moved");
  assert.equal(steer(run, 9), "boost");
  assert.equal(run.lane, 2);
  while (!run.gate!.committed) stepRun(run, 16);
  assert.ok(run.gate!.depth <= COMMIT_DEPTH);
  assert.equal(steer(run, 0), null);
  assert.equal(run.lane, 2);
  drive(run, 20000);
  assert.equal(run.gate!.phase, "verifying");
  // A slow or failed check moves nothing until the verdict is applied.
  assert.deepEqual(drive(run, 5000), []);
  assert.equal(run.gates, 0);
  assert.equal(resolveGate(run, true)?.correct, true);
  assert.equal(run.gate!.phase, "resolved");
});

test("a pit stop keeps the streak when right and never costs a shield", () => {
  const run = createRun();
  recordPitStop(run, true);
  assert.equal(run.streak, 1);
  recordPitStop(run, false);
  assert.equal(run.streak, 0);
  assert.equal(run.shields, MAX_SHIELDS);
  assert.equal(run.gates, 0);
});

test("lanes are lettered from A", () => {
  assert.deepEqual([0, 1, 2, 3].map(laneLetter), ["A", "B", "C", "D"]);
});

test("stored settings fall back to off and drop bad scores", () => {
  assert.deepEqual(parseTrailDashSettings(null), DEFAULT_TRAIL_DASH_SETTINGS);
  assert.deepEqual(
    parseTrailDashSettings("not json"),
    DEFAULT_TRAIL_DASH_SETTINGS
  );
  assert.deepEqual(
    parseTrailDashSettings(
      JSON.stringify({
        enabled: true,
        sound: false,
        bestByCourse: { "1": 450, bad: "x", low: -1 },
      })
    ),
    { enabled: true, sound: false, bestByCourse: { "1": 450 } }
  );
});

test("practice cards built from vocabulary are gates unless they are heard", () => {
  const words = ["a", "b", "c", "d", "e"].map((id) => ({
    id,
    tlicho: `t-${id}`,
    english: `e-${id}`,
    audioSrc: `/audio/${id}.mp3`,
  }));
  for (let sequence = 0; sequence < 4; sequence += 1) {
    const activity = buildPracticeActivity(words[0], words, sequence);
    assert.equal(
      isGateCard(activity),
      activity.focusLanguage !== "Audio",
      `sequence ${sequence}`
    );
    assert.ok(gateTextLength(activity) > activity.instruction.length);
  }
});

test("Trail Dash is offered but starts off on a new device", () => {
  assert.equal(TRAIL_DASH_AVAILABLE, true);
  assert.equal(DEFAULT_TRAIL_DASH_SETTINGS.enabled, false);
  assert.equal(TRAIL_DASH_STORAGE_KEY, "tlicho-trail-dash");
});
