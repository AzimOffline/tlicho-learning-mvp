import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { getAnswerSigningSecret } from "@/lib/env";
import { toLessonChallenges } from "@/lib/lesson-challenges";
import { buildPracticeActivity } from "@/lib/practice-activities";
import {
  correctPracticeOptionId,
  createPracticeSessionToken,
  earnsHeartAt,
  isCorrectPracticeOption,
  PRACTICE_SESSION_MAX_AGE_MS,
  readPracticeSessionToken,
  startPracticeRound,
  toPracticeQuestion,
} from "@/lib/practice-answers";
import { getPracticeHeartReward } from "@/lib/practice-rewards";

const SECRET = "test-secret-that-is-long-enough-for-signing";
const words = ["a", "b", "c", "d", "e"].map((id) => ({
  id: `tlicho-${id}`,
  tlicho: `tlicho word ${id}`,
  english: `english meaning ${id}`,
  audioSrc: `https://example.test/${id}.mp3`,
}));

describe("Practice answers are checked on the server", () => {
  it("sends cards without an answer flag or a matching option id", async () => {
    for (let sequence = 0; sequence < 4; sequence += 1) {
      const activity = buildPracticeActivity(words[0], words, sequence);
      const question = await toPracticeQuestion(SECRET, "user_1", activity);
      const sent = JSON.stringify(question);

      assert.ok(!sent.includes('"correct"'));
      assert.equal(question.options.length, activity.options.length);
      for (const option of question.options) {
        assert.deepEqual(Object.keys(option).sort(), ["id", "text"]);
        assert.notEqual(option.id, activity.itemId);
        assert.ok(!words.some((word) => word.id === option.id));
      }
      assert.ok(!("translationAfterAnswer" in question));
      assert.equal(
        question.showTranslationAfterAnswer,
        activity.translationAfterAnswer !== null
      );
      if (activity.revealAudioAfterAnswer)
        assert.equal(question.promptAudioSrc, null);
    }
  });

  it("accepts only the right option, for the learner it was issued to", async () => {
    const activity = buildPracticeActivity(words[0], words, 0);
    const question = await toPracticeQuestion(SECRET, "user_1", activity);
    const verdicts = await Promise.all(
      question.options.map((option) =>
        isCorrectPracticeOption(SECRET, "user_1", activity.itemId, option.id)
      )
    );
    assert.equal(verdicts.filter(Boolean).length, 1);
    const right = question.options[verdicts.indexOf(true)];
    assert.equal(
      right.text,
      activity.options.find((option) => option.correct)!.text
    );
    assert.equal(
      right.id,
      await correctPracticeOptionId(SECRET, "user_1", activity.itemId)
    );

    // Not for someone else, not with another secret, not with the raw word id.
    assert.equal(
      await isCorrectPracticeOption(
        SECRET,
        "user_2",
        activity.itemId,
        right.id
      ),
      false
    );
    assert.equal(
      await isCorrectPracticeOption(
        `${SECRET}-other`,
        "user_1",
        activity.itemId,
        right.id
      ),
      false
    );
    assert.equal(
      await isCorrectPracticeOption(
        SECRET,
        "user_1",
        activity.itemId,
        activity.itemId
      ),
      false
    );
  });

  it("only accepts round tokens it issued, to their owner, while fresh", async () => {
    const now = 1_800_000_000_000;
    const session = {
      userId: "user_1",
      startedAt: now,
      heartsAtStart: 2,
      itemIds: ["tlicho-a", "tlicho-b"],
    };
    const token = await createPracticeSessionToken(SECRET, session);

    assert.deepEqual(
      await readPracticeSessionToken(SECRET, token, "user_1", now + 1000),
      session
    );
    assert.equal(
      await readPracticeSessionToken(SECRET, token, "user_2", now),
      null
    );
    assert.equal(
      await readPracticeSessionToken(`${SECRET}-other`, token, "user_1", now),
      null
    );
    assert.equal(
      await readPracticeSessionToken(
        SECRET,
        token,
        "user_1",
        now + PRACTICE_SESSION_MAX_AGE_MS + 1
      ),
      null
    );

    // Changing the round (say, adding a card) breaks the signature.
    const [payload, signature] = token.split(".");
    const forged = Buffer.from(
      JSON.stringify({ v: 1, u: "user_1", t: now, h: 2, i: ["tlicho-c"] })
    ).toString("base64url");
    assert.notEqual(forged, payload);
    for (const bad of [`${forged}.${signature}`, payload, `${token}.x`, ""])
      assert.equal(
        await readPracticeSessionToken(SECRET, bad, "user_1", now),
        null
      );
  });

  it("builds a round whose token names exactly its cards", async () => {
    const activities = words
      .slice(0, 3)
      .map((word, sequence) => buildPracticeActivity(word, words, sequence));
    const { questions, sessionToken } = await startPracticeRound(
      SECRET,
      "user_1",
      0,
      activities,
      1_800_000_000_000
    );
    assert.equal(questions.length, 3);
    const session = await readPracticeSessionToken(
      SECRET,
      sessionToken,
      "user_1",
      1_800_000_000_000
    );
    assert.deepEqual(
      session?.itemIds,
      activities.map((activity) => activity.itemId)
    );
    assert.equal(session?.heartsAtStart, 0);
  });

  it("pays hearts as answers come in, totalling the same as before", () => {
    for (let correct = 0; correct <= 12; correct += 1) {
      let earned = 0;
      for (let count = 1; count <= correct; count += 1)
        if (earnsHeartAt(count)) earned += 1;
      assert.equal(earned, getPracticeHeartReward(correct), `${correct}`);
    }
  });
});

describe("lesson answers are checked on the server", () => {
  it("sends options without their flag and the word without its text", () => {
    const [challenge] = toLessonChallenges([
      {
        id: 1,
        lessonId: 1,
        type: "SELECT",
        question: "Listen and choose the Tłı̨chǫ word",
        order: 1,
        vocabularyItemId: "tlicho-a",
        activityType: "AUDIO_TO_TLICHO",
        completed: false,
        challengeOptions: [
          {
            id: 10,
            challengeId: 1,
            text: "ts'edǫ",
            correct: true,
            imageSrc: null,
            audioSrc: "https://example.test/a.mp3",
          },
          {
            id: 11,
            challengeId: 1,
            text: "ts'eɂà",
            correct: false,
            imageSrc: null,
            audioSrc: "https://example.test/b.mp3",
          },
        ],
        vocabularyItem: {
          id: "tlicho-a",
          tlicho: "ts'edǫ",
          english: "drink",
          audioSrc: "https://example.test/a.mp3",
          alternateAudioSrcs: null,
          category: "verbs",
          partOfSpeech: null,
          exampleTlicho: "secret example",
          exampleEnglish: "secret example",
          notes: null,
          imageSrc: null,
          sourceUrl: null,
          verificationStatus: "source-checked",
        },
      },
    ]);
    const sent = JSON.stringify(challenge);
    assert.ok(!sent.includes('"correct"'));
    assert.ok(!sent.includes("drink"));
    assert.ok(!sent.includes("secret example"));
    assert.deepEqual(challenge.vocabularyItem, {
      id: "tlicho-a",
      audioSrc: "https://example.test/a.mp3",
    });
    assert.deepEqual(
      challenge.challengeOptions.map((option) => Object.keys(option).sort()),
      [
        ["audioSrc", "challengeId", "id", "imageSrc", "text"],
        ["audioSrc", "challengeId", "id", "imageSrc", "text"],
      ]
    );
  });
});

describe("answer signing secret", () => {
  it("prefers a dedicated secret and falls back to the Clerk key", () => {
    const dedicated = "d".repeat(32);
    assert.equal(
      getAnswerSigningSecret({
        ANSWER_SIGNING_SECRET: dedicated,
        CLERK_SECRET_KEY: "sk_test_x",
      }),
      dedicated
    );
    assert.equal(
      getAnswerSigningSecret({ CLERK_SECRET_KEY: "sk_test_x" }),
      "sk_test_x"
    );
    assert.throws(
      () => getAnswerSigningSecret({ ANSWER_SIGNING_SECRET: "short" }),
      /at least 32/
    );
    assert.throws(() => getAnswerSigningSecret({}), /CLERK_SECRET_KEY/);
  });
});
