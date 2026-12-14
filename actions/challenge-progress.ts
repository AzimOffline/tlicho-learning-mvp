"use server";

import { auth } from "@clerk/nextjs/server";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { MAX_HEARTS } from "@/constants";
import db from "@/db/drizzle";
import { getUserProgress, getUserSubscription } from "@/db/queries";
import {
  challengeOptions,
  challengeProgress,
  challenges,
  userProgress,
} from "@/db/schema";
import { ensureFsrsCard } from "@/lib/fsrs-drizzle";
import { getStreakUpdate } from "@/lib/streak";

type AnswerError = "hearts" | "practice" | "subscription";

/**
 * Checks and records one lesson answer. The browser sends the option it
 * chose; the server looks up whether it is right, so the browser never needs
 * the answer.
 */
export const submitChallengeAnswer = async (
  challengeId: number,
  optionId: number
): Promise<{ correct: boolean; error?: AnswerError }> => {
  const { userId } = await auth();

  if (!userId) throw new Error("Unauthorized.");
  if (!Number.isInteger(challengeId) || !Number.isInteger(optionId))
    throw new Error("Invalid answer.");

  const option = await db.query.challengeOptions.findFirst({
    where: and(
      eq(challengeOptions.id, optionId),
      eq(challengeOptions.challengeId, challengeId)
    ),
  });

  if (!option) throw new Error("Option not found.");

  const response = option.correct
    ? await recordCorrectAnswer(userId, challengeId)
    : await recordWrongAnswer(userId, challengeId);

  return { correct: option.correct, error: response?.error };
};

// Not exported: a server action file exposes every export to the browser, and
// these trust that the answer was already checked.
const recordCorrectAnswer = async (
  userId: string,
  challengeId: number
): Promise<{ error: AnswerError } | undefined> => {
  const currentUserProgress = await getUserProgress();
  const userSubscription = await getUserSubscription();

  if (!currentUserProgress) throw new Error("User progress not found.");

  const challenge = await db.query.challenges.findFirst({
    where: eq(challenges.id, challengeId),
  });

  if (!challenge) throw new Error("Challenge not found.");

  const lessonId = challenge.lessonId;
  const streak = getStreakUpdate(
    currentUserProgress.currentStreak,
    currentUserProgress.lastActivityAt
  );

  const existingChallengeProgress = await db.query.challengeProgress.findFirst({
    where: and(
      eq(challengeProgress.userId, userId),
      eq(challengeProgress.challengeId, challengeId)
    ),
  });

  const isPractice = !!existingChallengeProgress;

  if (
    currentUserProgress.hearts === 0 &&
    !isPractice &&
    !userSubscription?.isActive
  )
    return { error: "hearts" };

  if (isPractice) {
    await db
      .update(challengeProgress)
      .set({
        completed: true,
      })
      .where(eq(challengeProgress.id, existingChallengeProgress.id));

    await db
      .update(userProgress)
      .set({
        hearts: Math.min(currentUserProgress.hearts + 1, MAX_HEARTS),
        points: currentUserProgress.points + 10,
        ...streak,
      })
      .where(eq(userProgress.userId, userId));

    revalidatePath("/learn");
    revalidatePath("/lesson");
    revalidatePath("/quests");
    revalidatePath("/leaderboard");
    revalidatePath("/practice");
    revalidatePath("/progress");
    revalidatePath(`/lesson/${lessonId}`);
    if (challenge.vocabularyItemId)
      await ensureFsrsCard(userId, challenge.vocabularyItemId);

    return;
  }

  await db.insert(challengeProgress).values({
    challengeId,
    userId,
    completed: true,
  });

  await db
    .update(userProgress)
    .set({
      points: currentUserProgress.points + 10,
      ...streak,
    })
    .where(eq(userProgress.userId, userId));

  if (challenge.vocabularyItemId)
    await ensureFsrsCard(userId, challenge.vocabularyItemId);

  revalidatePath("/learn");
  revalidatePath("/lesson");
  revalidatePath("/quests");
  revalidatePath("/leaderboard");
  revalidatePath("/practice");
  revalidatePath("/progress");
  revalidatePath(`/lesson/${lessonId}`);
};

const recordWrongAnswer = async (
  userId: string,
  challengeId: number
): Promise<{ error: AnswerError } | undefined> => {
  const currentUserProgress = await getUserProgress();
  const userSubscription = await getUserSubscription();

  const challenge = await db.query.challenges.findFirst({
    where: eq(challenges.id, challengeId),
  });

  if (!challenge) throw new Error("Challenge not found.");

  const lessonId = challenge.lessonId;

  const existingChallengeProgress = await db.query.challengeProgress.findFirst({
    where: and(
      eq(challengeProgress.userId, userId),
      eq(challengeProgress.challengeId, challengeId)
    ),
  });

  const isPractice = !!existingChallengeProgress;

  if (isPractice) return { error: "practice" };

  if (!currentUserProgress) throw new Error("User progress not found.");

  if (userSubscription?.isActive) return { error: "subscription" };

  if (currentUserProgress.hearts === 0) return { error: "hearts" };

  await db
    .update(userProgress)
    .set({
      hearts: Math.max(currentUserProgress.hearts - 1, 0),
    })
    .where(eq(userProgress.userId, userId));

  if (challenge.vocabularyItemId) {
    await ensureFsrsCard(userId, challenge.vocabularyItemId);
  }

  revalidatePath("/shop");
  revalidatePath("/learn");
  revalidatePath("/quests");
  revalidatePath("/leaderboard");
  revalidatePath(`/lesson/${lessonId}`);
};
