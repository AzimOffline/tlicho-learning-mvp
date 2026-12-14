# Trail Dash

Trail Dash is an optional way to play a Practice round. It is **off by default**:
each learner turns it on with **Play as Trail Dash** on the Practice start card,
and the choice is read once, when the round starts.

The round becomes a sled run. Each card with two to four options is a gate: the
options are lettered A–D, and the learner steers into the lane for their
answer. Cards that have to be heard before they can be answered (the "Listen,
then choose…" cards) are rest stops: they pause the run and show the normal
Practice card.

## Rules

The rules are ported unchanged from NextHop's Fast Lane game (MIT, same author):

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
`PracticeQuestion` instead of NextHop's card type.

## Answers are checked by the server

Trail Dash changes only how an answer is chosen. When the lane locks, the
chosen option id is sent to the same `submitPracticeAnswer` server action as
**Check answer**, which decides whether it is right and saves it. The gate
resolves only once the server answers; if that fails, the learner can retry or
exit. FSRS scheduling, points, streaks and hearts work exactly as in normal
Practice. See [answer checking](answer-checking.md).

### In the local demo

The browser-only demo (`/demo`) has the same toggle on its Practice tab. There is
no server there, so a gate is graded and saved in the browser, exactly like the
demo's **Check answer**: the same FSRS review, XP, streak and heart reward. The
demo's personal best is kept under the course key `demo`.

Score, shields, multiplier and personal bests are cosmetic. The setting, the
sound switch and the best score per course stay on the device in
`localStorage` (`tlicho-trail-dash`). Because Trail Dash shows every choice at
once, it practises recognition.

## Code

- Rules: `lib/trail-dash.ts` (tests in `tests/trail-dash.test.ts`).
- Device settings: `lib/trail-dash-store.ts`. Set `TRAIL_DASH_AVAILABLE` to
  `false` to hide the toggle for everyone.
- Sounds and vibration: `lib/trail-dash-sounds.ts`.
- The session, toggle and summary: `app/(main)/practice/trail-dash.tsx`, wired
  into `app/(main)/practice/practice-session.tsx` and the demo's Practice tab in
  `app/demo/demo-app.tsx`.
- Development preview with real vocabulary and nothing saved:
  `/dev/trail-dash` (404 in production builds).

The look follows the site: the Practice banner's sky-to-teal gradient, a
snowy trail through spruce, wooden sign gates, emerald/rose feedback, and the
site's raised buttons and rounded cards.
