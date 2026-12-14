# Fast Lane

Fast Lane is an optional way to play a Practice round. It is **off by default**:
each learner turns it on with **Play as Fast Lane** on the Practice start card,
and the choice is read once, when the round starts.

The round becomes a sled run. Each card with two to four options is a gate: the
options are lettered A–D, and the learner steers into the lane for their
answer. Cards that have to be heard before they can be answered (the "Listen,
then choose…" cards) are rest stops: they pause the run and show the normal
Practice card.

## Rules

The rules are ported unchanged from NextHop's Fast Lane (MIT, same author):

- The lane locks just before the gate (`COMMIT_DEPTH`) and that option is
  graded.
- A correct gate scores 100 × the multiplier (up to ×5, rising with the
  streak). A boost rushes the gate and pays half again.
- Stars score 10. Logs cost 50 points and end a boost. They never cost a
  shield, and a row of logs always leaves a way through.
- A wrong gate costs one of three shields and resets the streak. Losing all
  three ends the run, and the rest of the cards continue as normal Practice.
- A rest stop keeps the streak when answered correctly and never costs a shield.
- Longer cards approach more slowly; a streak tightens the pace.

Only `isGateCard` and `gateTextLength` differ, because they read this app's
`PracticeActivity` instead of NextHop's card type.

## Progress is saved exactly as before

Fast Lane changes only how an answer is chosen. A locked lane is checked
against the option's `correct` flag and saved with the same
`submitPracticeAnswer(itemId, correct)` call as **Check answer**. The gate
resolves only after that save succeeds; if it fails, the learner can retry or
exit. The end of the round calls `rewardPracticeHearts` as usual, so FSRS
scheduling, points, streaks and hearts are unchanged.

Unlike NextHop, this app grades in the browser: Practice options already
arrive with their `correct` flag. Fast Lane does not change that.

Score, shields, multiplier and personal bests are cosmetic. The setting, the
sound switch and the best score per course stay on the device in
`localStorage` (`tlicho-fast-lane`). Because Fast Lane shows every choice at
once, it practises recognition.

## Code

- Rules: `lib/fast-lane.ts` (tests in `tests/fast-lane.test.ts`).
- Device settings: `lib/fast-lane-store.ts`. Set `FAST_LANE_AVAILABLE` to
  `false` to hide the toggle for everyone.
- Sounds and vibration: `lib/fast-lane-sounds.ts`.
- The session, toggle and summary: `app/(main)/practice/fast-lane.tsx`, wired
  into `app/(main)/practice/practice-session.tsx`.
- Development preview with real vocabulary and nothing saved:
  `/dev/fast-lane` (404 in production builds).

The look follows the site: the Practice banner's sky-to-teal gradient, a
snowy trail through spruce, wooden sign gates, emerald/rose feedback, and the
site's raised buttons and rounded cards.
