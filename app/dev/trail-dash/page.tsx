import { notFound } from "next/navigation";

import { seededRandom } from "@/lib/answer-choices";
import {
  buildPracticeActivity,
  type PracticeQuestion,
} from "@/lib/practice-activities";
import { vocabulary } from "@/lib/vocabulary";

import { TrailDashPreview } from "./preview";

export const metadata = { robots: { index: false, follow: false } };

/**
 * A development-only Trail Dash round with real vocabulary and a local grader,
 * so the game can be tried without signing in. Nothing here is saved, and the
 * answer key goes to the browser, which real Practice never does.
 */
const TrailDashPreviewPage = () => {
  if (process.env.NODE_ENV === "production") notFound();

  const words = vocabulary.slice(0, 40);
  const activities = words
    .slice(0, 6)
    .map((word, sequence) =>
      buildPracticeActivity(
        word,
        words,
        sequence,
        seededRandom(`trail-dash:${word.id}`)
      )
    );

  const questions: PracticeQuestion[] = activities.map(
    ({ options, translationAfterAnswer, ...card }) => ({
      ...card,
      showTranslationAfterAnswer: translationAfterAnswer !== null,
      options: options.map(({ id, text }) => ({ id, text })),
    })
  );

  return (
    <TrailDashPreview
      activities={questions}
      answerKey={Object.fromEntries(
        activities.map((activity) => [activity.itemId, activity.itemId])
      )}
    />
  );
};

export default TrailDashPreviewPage;
