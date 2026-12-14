import {
  decodeBase64Url,
  encodeBase64Url,
  safeEqual,
  signAnswerData,
} from "@/lib/answer-signing";
import type {
  PracticeActivity,
  PracticeQuestion,
} from "@/lib/practice-activities";

/**
 * Server-side answer checking for Practice. Pure apart from the secret passed
 * in, so it can be tested without a database. Server-only.
 */

/** How long a Practice round's answers are accepted after the page loads. */
export const PRACTICE_SESSION_MAX_AGE_MS = 12 * 60 * 60 * 1000;

export type PracticeSession = {
  userId: string;
  /** When the round was issued, in milliseconds since the epoch. */
  startedAt: number;
  /** Hearts when the round was issued, to report how many were restored. */
  heartsAtStart: number;
  itemIds: string[];
};

/** The id an option is sent with: signed, so the browser cannot tell which is right. */
export const practiceOptionId = (
  secret: string,
  userId: string,
  itemId: string,
  optionItemId: string
) => signAnswerData(secret, `option|${userId}|${itemId}|${optionItemId}`);

/** The id of the right option for a card: the card's own word. */
export const correctPracticeOptionId = (
  secret: string,
  userId: string,
  itemId: string
) => practiceOptionId(secret, userId, itemId, itemId);

export const isCorrectPracticeOption = async (
  secret: string,
  userId: string,
  itemId: string,
  optionId: string
) => safeEqual(optionId, await correctPracticeOptionId(secret, userId, itemId));

/** Strips the answer from a card before it is sent to the browser. */
export const toPracticeQuestion = async (
  secret: string,
  userId: string,
  activity: PracticeActivity
): Promise<PracticeQuestion> => {
  const { options, translationAfterAnswer, ...card } = activity;
  return {
    ...card,
    // Audio that is revealed after answering would name the word in advance.
    promptAudioSrc: card.revealAudioAfterAnswer ? null : card.promptAudioSrc,
    showTranslationAfterAnswer: translationAfterAnswer !== null,
    options: await Promise.all(
      options.map(async (option) => ({
        id: await practiceOptionId(secret, userId, card.itemId, option.id),
        text: option.text,
      }))
    ),
  };
};

export const createPracticeSessionToken = async (
  secret: string,
  session: PracticeSession
) => {
  const payload = encodeBase64Url(
    JSON.stringify({
      v: 1,
      u: session.userId,
      t: session.startedAt,
      h: session.heartsAtStart,
      i: session.itemIds,
    })
  );
  return `${payload}.${await signAnswerData(secret, `session|${payload}`)}`;
};

/**
 * Reads a round's token. Returns null when it was not issued by this server,
 * belongs to someone else, or is too old.
 */
export const readPracticeSessionToken = async (
  secret: string,
  token: string,
  userId: string,
  now: number = Date.now()
): Promise<PracticeSession | null> => {
  const [payload, signature, extra] = token.split(".");
  if (!payload || !signature || extra !== undefined) return null;
  if (!safeEqual(signature, await signAnswerData(secret, `session|${payload}`)))
    return null;
  try {
    const value = JSON.parse(decodeBase64Url(payload));
    if (
      value?.v !== 1 ||
      value.u !== userId ||
      typeof value.t !== "number" ||
      typeof value.h !== "number" ||
      !Array.isArray(value.i) ||
      !value.i.every((id: unknown) => typeof id === "string")
    )
      return null;
    if (value.t > now + 60_000 || now - value.t > PRACTICE_SESSION_MAX_AGE_MS)
      return null;
    return {
      userId: value.u,
      startedAt: value.t,
      heartsAtStart: value.h,
      itemIds: value.i,
    };
  } catch {
    return null;
  }
};

/**
 * Hearts are earned as correct answers come in: one on the 1st, 4th, 7th…
 * correct answer of a round, which totals ceil(correct / 3) as before.
 */
export const earnsHeartAt = (correctSoFar: number) =>
  correctSoFar > 0 && (correctSoFar - 1) % 3 === 0;

/**
 * Prepares a Practice round for the browser: the cards without their answers,
 * and a signed token naming the round so its answers and reward can be checked.
 */
export const startPracticeRound = async (
  secret: string,
  userId: string,
  heartsAtStart: number,
  activities: PracticeActivity[],
  startedAt: number = Date.now()
) => {
  const [questions, sessionToken] = await Promise.all([
    Promise.all(
      activities.map((activity) => toPracticeQuestion(secret, userId, activity))
    ),
    createPracticeSessionToken(secret, {
      userId,
      startedAt,
      heartsAtStart,
      itemIds: activities.map((activity) => activity.itemId),
    }),
  ]);
  return { questions, sessionToken };
};
