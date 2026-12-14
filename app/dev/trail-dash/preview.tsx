"use client";

import { useState } from "react";

import {
  TrailDashSession,
  TrailDashSummary,
  TrailDashToggle,
  type TrailDashGrader,
} from "@/app/(main)/practice/trail-dash";
import { Button } from "@/components/ui/button";
import type { LaneStats } from "@/lib/trail-dash";
import type { PracticeQuestion } from "@/lib/practice-activities";

export const TrailDashPreview = ({
  activities,
  answerKey,
}: {
  activities: PracticeQuestion[];
  /** Card id to its right option id. Preview only. */
  answerKey: Record<string, string>;
}) => {
  const grade: TrailDashGrader = async (activity, optionId) => {
    await new Promise((resolve) => setTimeout(resolve, 250));
    const correctId = answerKey[activity.itemId];
    return { correct: optionId === correctId, correctId };
  };
  const [round, setRound] = useState(0);
  const [index, setIndex] = useState(0);
  const [result, setResult] = useState<boolean>();
  const [selectedId, setSelectedId] = useState<string>();
  const [stats, setStats] = useState<LaneStats>();
  const activity = activities[index];
  const next = () => {
    setIndex((current) => current + 1);
    setResult(undefined);
    setSelectedId(undefined);
  };

  if (!activity)
    return (
      <main className="mx-auto flex min-h-full max-w-xl flex-col items-center gap-4 bg-[#f7fbfe] p-6 text-center">
        <h1 className="text-2xl font-extrabold text-neutral-800">
          Trail Dash preview complete
        </h1>
        {stats && <TrailDashSummary stats={stats} newBest={false} />}
        <TrailDashToggle />
        <Button
          variant="primary"
          onClick={() => {
            setRound((current) => current + 1);
            setIndex(0);
            setStats(undefined);
          }}
        >
          Play again
        </Button>
      </main>
    );

  return (
    <TrailDashSession
      key={round}
      activity={activity}
      cardKey={`${round}:${index}`}
      index={index}
      total={activities.length}
      label="Steer into the right answer"
      pitCorrect={result}
      grade={grade}
      onGraded={(_, graded) => setResult(graded.correct)}
      onNext={next}
      onWipeout={next}
      onExit={() => setIndex(activities.length)}
      onStats={setStats}
    >
      <div className="rounded-3xl border-2 border-neutral-100 bg-white p-4">
        <p className="font-extrabold text-neutral-700">
          {activity.instruction}
        </p>
        <div className="mt-3 grid grid-cols-2 gap-2">
          {activity.options.map((option) => (
            <Button
              key={option.id}
              disabled={result !== undefined}
              variant={selectedId === option.id ? "sidebarOutline" : "default"}
              onClick={() => {
                setSelectedId(option.id);
                setResult(option.id === answerKey[activity.itemId]);
              }}
            >
              {option.text}
            </Button>
          ))}
        </div>
        {result !== undefined && (
          <Button variant="primary" className="mt-3 w-full" onClick={next}>
            Continue
          </Button>
        )}
      </div>
    </TrailDashSession>
  );
};
