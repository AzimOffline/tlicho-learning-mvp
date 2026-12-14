import type {
  challengeOptions,
  challenges,
  vocabularyItems,
} from "@/db/schema";

/** A lesson option as the browser sees it: no `correct` flag. */
export type LessonOption = Omit<
  typeof challengeOptions.$inferSelect,
  "correct"
>;

/**
 * A lesson challenge as it is sent to the browser. The server checks answers,
 * so the options carry no answer flag and the word being taught is reduced to
 * its id and audio (its Tłı̨chǫ and English text would name the answer).
 */
export type LessonChallenge = typeof challenges.$inferSelect & {
  completed: boolean;
  challengeOptions: LessonOption[];
  vocabularyItem: Pick<
    typeof vocabularyItems.$inferSelect,
    "id" | "audioSrc"
  > | null;
};

type ServerLessonChallenge = typeof challenges.$inferSelect & {
  completed: boolean;
  challengeOptions: (typeof challengeOptions.$inferSelect)[];
  vocabularyItem: typeof vocabularyItems.$inferSelect | null;
};

/** Strips the answer from a lesson's challenges before they reach the browser. */
export const toLessonChallenges = (
  lessonChallenges: ServerLessonChallenge[],
  shuffle: <T>(items: T[]) => T[] = (items) => items
): LessonChallenge[] =>
  lessonChallenges.map(
    ({ challengeOptions, vocabularyItem, ...challenge }) => ({
      ...challenge,
      challengeOptions: shuffle(
        // An allowlist, so a column added later is not sent by accident.
        challengeOptions.map(
          ({ id, challengeId, text, imageSrc, audioSrc }): LessonOption => ({
            id,
            challengeId,
            text,
            imageSrc,
            audioSrc,
          })
        )
      ),
      vocabularyItem: vocabularyItem
        ? { id: vocabularyItem.id, audioSrc: vocabularyItem.audioSrc }
        : null,
    })
  );
