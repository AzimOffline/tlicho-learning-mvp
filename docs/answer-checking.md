# Answer checking

Signed-in Practice and Learn answers are checked on the server. The browser
sends the option the learner chose; the server decides whether it is right,
saves the result and replies with the verdict. No answer key is sent to the
browser.

The local demo (`/demo`) is the exception: it has no server and keeps progress
in the browser, so it still checks answers there.

## Learn (lesson challenges)

- `app/lesson/page.tsx` and `app/lesson/[lessonId]/page.tsx` pass challenges
  through `toLessonChallenges` (`lib/lesson-challenges.ts`). It sends each
  option's id, text, image and audio only, using an allowlist, and reduces the
  word being taught to its id and audio, because its text would name the
  answer.
- The quiz calls `submitChallengeAnswer(challengeId, optionId)`
  (`actions/challenge-progress.ts`). The server checks that the option belongs
  to the challenge, then records a completion or takes a heart, with the same
  rules as before.
- The old actions that took the browser's word (`upsertChallengeProgress` and
  `reduceHearts`) are no longer exported, so they cannot be called from the
  browser.

## Practice

Practice cards are built on the server and their options are vocabulary items.
Before a round is sent:

- Each option id is replaced with a signed token
  (`HMAC(secret, user + card + option)`). The browser cannot tell which token is
  right, and a token only works for the learner it was issued to.
- Anything shown only after answering (the revealed pronunciation, the English
  meaning) is withheld and returned with the verdict.
- The round gets a signed token naming the learner, the time, the starting
  hearts and its cards (`startPracticeRound` in `lib/practice-answers.ts`).
  Rounds expire after 12 hours.

`submitPracticeAnswer(roundToken, itemId, optionId)` (`actions/practice.ts`):

- rejects cards outside the round and tokens that are forged, expired or
  someone else's;
- accepts one answer per card per round. Asking again returns the first verdict
  and records nothing new, so retrying after a network error is safe;
- records the FSRS review, adds 10 points for a right answer and updates the
  streak as before.

Hearts are counted on the server from the review log rather than from a number
the browser reports. A heart is added on the 1st, 4th, 7th… right answer of a
round. That totals ceil(right ÷ 3), the same as before, but a heart now arrives
when it is earned rather than at the end of the round. `getPracticeSummary`
reports the round's hearts for the completion screen and changes nothing.

No database migration is needed: the review log already records who answered
which card, when, and whether they were right.

## Signing secret

Tokens are signed with `ANSWER_SIGNING_SECRET` (32+ characters) when it is set.
Otherwise a key derived from `CLERK_SECRET_KEY` is used, so existing
deployments keep working without new configuration. Changing either one only
invalidates Practice rounds that are already open; those learners reload the
page.

## Not covered

- A learner can still look up any word on the public word list. Server checking
  stops the browser from claiming answers it did not get right; it does not
  hide the vocabulary.
- Replaying a right answer on an already completed lesson challenge still earns
  points and a heart each time, as before this change.
- `restoreHearts` still refills hearts when there is nothing to review, as
  before.
