import { notFound } from "next/navigation";

import { seededRandom } from "@/lib/answer-choices";
import { buildPracticeActivity } from "@/lib/practice-activities";
import { vocabulary } from "@/lib/vocabulary";

import { TrailDashPreview } from "./preview";

export const metadata = { robots: { index: false, follow: false } };

/**
 * A development-only Trail Dash round with real vocabulary and a local grader,
 * so the game can be tried without signing in. Nothing here is saved.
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

  return <TrailDashPreview activities={activities} />;
};

export default TrailDashPreviewPage;
