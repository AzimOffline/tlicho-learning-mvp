"use server";

import { auth } from "@clerk/nextjs/server";
import { and, eq, gte, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { MAX_HEARTS } from "@/constants";
import db from "@/db/drizzle";
import { fsrsReviewHistory, userProgress, vocabularyItems } from "@/db/schema";
import { getAnswerSigningSecret } from "@/lib/env";
import { outcomeToRating } from "@/lib/fsrs";
import { applyFsrsReview } from "@/lib/fsrs-drizzle";
import type { PracticeAnswerResult } from "@/lib/practice-activities";
import {
  correctPracticeOptionId,
  earnsHeartAt,
  isCorrectPracticeOption,
  readPracticeSessionToken,
} from "@/lib/practice-answers";
import {
  getPracticeHeartReward,
  type PracticeHeartReward,
} from "@/lib/practice-rewards";
import { getStreakUpdate } from "@/lib/streak";

const GOOD_RATING = outcomeToRating("correct").value;

type PracticeAnswerOutcome = PracticeAnswerResult & {
  /** Hearts after this answer, so the round can show them without a reload. */
  hearts: number;
};

const loadSession = async (sessionToken: string) => {
  const { userId } = await auth();
  if (!userId) throw new Error("Unauthorized.");
  const secret = getAnswerSigningSecret();
  const session = await readPracticeSessionToken(secret, sessionToken, userId);
  if (!session)
    throw new Error("This Practice round has expired. Reload to continue.");
  return { userId, secret, session };
};

/** Reviews of this round's cards recorded since the round began. */
const roundReviews = (userId: string, itemIds: string[], startedAt: number) =>
  db.query.fsrsReviewHistory.findMany({
    where: and(
      eq(fsrsReviewHistory.userId, userId),
      inArray(fsrsReviewHistory.itemId, itemIds),
      gte(fsrsReviewHistory.reviewedAt, new Date(startedAt))
    ),
  });

/**
 * Checks and records one Practice answer. The browser sends the option it
 * chose; the server decides whether it is right. Each card is answered once
 * per round: asking again returns the recorded verdict and changes nothing.
 */
export const submitPracticeAnswer = async (
  sessionToken: string,
  itemId: string,
  optionId: string
): Promise<PracticeAnswerOutcome> => {
  const { userId, secret, session } = await loadSession(sessionToken);
  if (!session.itemIds.includes(itemId))
    throw new Error("This card is not part of the current Practice round.");

  const [item, progress, earlier] = await Promise.all([
    db.query.vocabularyItems.findFirst({
      where: eq(vocabularyItems.id, itemId),
    }),
    db.query.userProgress.findFirst({
      where: eq(userProgress.userId, userId),
    }),
    roundReviews(userId, [itemId], session.startedAt),
  ]);

  if (!item || !progress) throw new Error("Practice item not found.");

  const reveal = {
    correctOptionId: await correctPracticeOptionId(secret, userId, itemId),
    revealAudioSrc: item.audioSrc,
    translation: item.english,
  };

  if (earlier.length > 0)
    return {
      ...reveal,
      correct: earlier[0].rating === GOOD_RATING,
      hearts: progress.hearts,
    };

  const correct = await isCorrectPracticeOption(
    secret,
    userId,
    itemId,
    optionId
  );

  await applyFsrsReview(userId, itemId, correct ? "correct" : "incorrect");
  const streak = getStreakUpdate(
    progress.currentStreak,
    progress.lastActivityAt
  );

  let hearts = progress.hearts;
  if (correct) {
    const correctSoFar = (
      await roundReviews(userId, session.itemIds, session.startedAt)
    ).filter((review) => review.rating === GOOD_RATING).length;
    if (earnsHeartAt(correctSoFar)) hearts = Math.min(MAX_HEARTS, hearts + 1);
  }

  await db
    .update(userProgress)
    .set({
      points: correct ? progress.points + 10 : progress.points,
      hearts,
      ...streak,
    })
    .where(eq(userProgress.userId, userId));

  revalidatePath("/practice");
  revalidatePath("/progress");
  revalidatePath("/learn");
  revalidatePath("/leaderboard");

  return { ...reveal, correct, hearts };
};

export const restoreHearts = async () => {
  const { userId } = await auth();
  if (!userId) throw new Error("Unauthorized.");

  await db
    .update(userProgress)
    .set({ hearts: MAX_HEARTS })
    .where(eq(userProgress.userId, userId));

  revalidatePath("/practice");
  revalidatePath("/learn");
  return { hearts: MAX_HEARTS };
};

/**
 * The round's heart summary, worked out on the server from the answers it
 * recorded. Hearts themselves are added as correct answers come in, so this
 * only reads.
 */
export const getPracticeSummary = async (
  sessionToken: string
): Promise<PracticeHeartReward> => {
  const { userId, session } = await loadSession(sessionToken);
  const [progress, reviews] = await Promise.all([
    db.query.userProgress.findFirst({
      where: eq(userProgress.userId, userId),
    }),
    roundReviews(userId, session.itemIds, session.startedAt),
  ]);
  if (!progress) throw new Error("User progress not found.");

  const heartsEarned = getPracticeHeartReward(
    reviews.filter((review) => review.rating === GOOD_RATING).length
  );
  return {
    heartsEarned,
    heartsRestored: Math.min(
      heartsEarned,
      Math.max(0, progress.hearts - session.heartsAtStart)
    ),
    nextHearts: progress.hearts,
  };
};
