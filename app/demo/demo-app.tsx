"use client";

import { useEffect, useMemo, useState } from "react";

import {
  ArrowLeft,
  BarChart3,
  BookOpen,
  Library,
  Check,
  Clock3,
  Crown,
  Dumbbell,
  Flame,
  Heart,
  Home,
  LockKeyhole,
  RotateCcw,
  Sparkles,
  Star,
  Trophy,
  UserRound,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useAudio } from "react-use";
import { toast } from "sonner";

import { ContinueLearning } from "@/components/continue-learning";
import { CollapsibleUnit } from "@/components/collapsible-unit";
import { WordLibrary } from "@/components/word-library";
import { AboutSupportCard } from "@/components/about-support-card";
import {
  TrailDashSession,
  TrailDashSummary,
  TrailDashToggle,
  type TrailDashGrader,
} from "@/app/(main)/practice/trail-dash";
import { seededRandom } from "@/lib/answer-choices";
import {
  buildPracticeActivity,
  type PracticeActivity,
  type PracticeQuestion,
} from "@/lib/practice-activities";
import { ActivityPrompt } from "@/components/activity-prompt";
import { Button } from "@/components/ui/button";
import { MAX_HEARTS } from "@/constants";
import { createFsrsCard, reviewFsrsCard, type FsrsCard } from "@/lib/fsrs";
import {
  DEMO_PROGRESS_STORAGE_KEY,
  initialDemoProgressState,
  parseStoredDemoProgress,
  resumeLessonSession,
  type DemoProgressState,
  type StoredCard,
} from "@/lib/demo-progress";
import { applyPracticeReviewPolicy } from "@/lib/practice-review-policy";
import { applyPracticeHeartReward } from "@/lib/practice-rewards";
import { getStreakUpdate } from "@/lib/streak";
import { type LaneStats } from "@/lib/trail-dash";
import {
  TRAIL_DASH_AVAILABLE,
  recordTrailDashBest,
  useTrailDashSettings,
} from "@/lib/trail-dash-store";
import {
  buildBalancedLessonGroups,
  classifyTlichoUnit,
  tlichoUnitDefinitions,
} from "@/lib/tlicho-course-structure";
import { cn } from "@/lib/utils";

export type DemoVocabularyItem = {
  id: string;
  tlicho: string;
  english: string;
  audioSrc: string | null;
  category: string | null;
  partOfSpeech: string | null;
  exampleTlicho: string | null;
  exampleEnglish: string | null;
  sourceUrl?: string | null;
};

type Tab = "learn" | "practice" | "words" | "progress" | "profile";

type Activity = PracticeActivity;

type PracticeQueueItem = {
  itemId: string;
  sequence: number;
};

type Lesson = {
  id: string;
  title: string;
  items: DemoVocabularyItem[];
};

type Unit = {
  title: string;
  description: string;
  companionSrc: string;
  lessons: Lesson[];
};

/** The demo's card in the shape Trail Dash draws: no answer flags. */
const toLaneQuestion = ({
  options,
  translationAfterAnswer,
  ...card
}: PracticeActivity): PracticeQuestion => ({
  ...card,
  promptAudioSrc: card.revealAudioAfterAnswer ? null : card.promptAudioSrc,
  showTranslationAfterAnswer: translationAfterAnswer !== null,
  options: options.map(({ id, text }) => ({ id, text })),
});

/** Keys the demo's Trail Dash personal best. */
const DEMO_TRAIL_DASH_COURSE = "demo";

const serializeCard = (card: FsrsCard): StoredCard => ({
  ...card,
  due: card.due.toISOString(),
  lastReview: card.lastReview?.toISOString(),
});

const deserializeCard = (card: StoredCard): FsrsCard => ({
  ...card,
  due: new Date(card.due),
  lastReview: card.lastReview ? new Date(card.lastReview) : undefined,
});

const updateStreak = (state: DemoProgressState, activityAt: Date) => {
  const update = getStreakUpdate(
    state.streak,
    state.lastActivityAt ? new Date(state.lastActivityAt) : null,
    activityAt
  );

  return {
    streak: update.currentStreak,
    lastActivityAt: update.lastActivityAt.toISOString(),
  };
};

const buildUnits = (items: DemoVocabularyItem[]): Unit[] => {
  const grouped = tlichoUnitDefinitions.map(() => [] as DemoVocabularyItem[]);
  items.forEach((item) => {
    const unitIndex = classifyTlichoUnit(item.category);
    if (unitIndex !== null) grouped[unitIndex].push(item);
  });

  return tlichoUnitDefinitions.flatMap((definition, unitIndex) => {
    const entries = grouped[unitIndex];
    if (!entries.length) return [];

    const lessons = buildBalancedLessonGroups(
      entries,
      definition.lessonTitles
    ).map((group, lessonIndex) => ({
      id: `${unitIndex}-${lessonIndex}`,
      title: group.title,
      items: group.items,
    }));

    return [{ ...definition, lessons }];
  });
};

const AnswerGrid = ({
  activity,
  selectedId,
  result,
  revealCorrectOnIncorrect = false,
  onSelect,
}: {
  activity: Activity;
  selectedId?: string;
  result?: "correct" | "incorrect";
  revealCorrectOnIncorrect?: boolean;
  onSelect: (id: string) => void;
}) => (
  <div className="mt-4 grid grid-cols-2 gap-2.5 sm:mt-8 sm:gap-3">
    {activity.options.map((option, optionIndex) => {
      const selected = option.id === selectedId;
      return (
        <button
          type="button"
          key={`${option.id}-${optionIndex}`}
          disabled={!!result}
          onClick={() => onSelect(option.id)}
          aria-pressed={selected}
          className={cn(
            "flex min-h-16 items-center justify-between rounded-2xl border-2 border-b-4 p-3 text-left text-sm font-bold text-neutral-700 transition hover:bg-neutral-50 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-sky-200 active:border-b-2 sm:min-h-20 sm:p-4 sm:text-base",
            selected && "border-sky-400 bg-sky-50 text-sky-700",
            result &&
              selected &&
              option.correct &&
              "border-emerald-500 bg-emerald-50 text-emerald-700",
            result &&
              selected &&
              !option.correct &&
              "border-rose-500 bg-rose-50 text-rose-700",
            result === "incorrect" &&
              revealCorrectOnIncorrect &&
              option.correct &&
              "border-emerald-500 bg-emerald-50 text-emerald-700"
          )}
        >
          <span lang={activity.answerLanguage === "Tłı̨chǫ" ? "dgr" : "en"}>
            {option.text}
          </span>
          <span className="ml-3 rounded-lg border-2 px-2 py-1 text-xs text-neutral-400">
            {optionIndex + 1}
          </span>
        </button>
      );
    })}
  </div>
);

const HeaderGameStats = ({ state }: { state: DemoProgressState }) => {
  const level = Math.floor(state.xp / 100) + 1;
  const levelXp = state.xp % 100;

  return (
    <div className="flex min-w-0 flex-1 items-center justify-center gap-1.5 sm:gap-3">
      <div className="flex shrink-0 items-center gap-1.5 rounded-xl bg-orange-50 px-2 py-1.5 text-orange-600 sm:px-3 sm:py-2">
        <Flame
          className={cn(
            "h-5 w-5 fill-current sm:h-6 sm:w-6",
            state.streak > 0 && "animate-streak-flame"
          )}
        />
        <div className="leading-none">
          <strong className="text-sm sm:text-base">{state.streak}</strong>
          <span className="ml-1 hidden text-[9px] font-extrabold uppercase tracking-wider text-orange-800/70 md:inline">
            Day streak
          </span>
        </div>
      </div>

      <div className="min-w-0 rounded-xl bg-sky-50 px-2 py-1.5 sm:w-48 sm:px-3 sm:py-2 md:w-64">
        <div className="flex items-center justify-between text-[10px] font-extrabold text-sky-800 sm:text-xs">
          <span className="flex items-center gap-1.5">
            <Sparkles className="h-4 w-4 fill-sky-400 text-sky-500" /> Level{" "}
            {level}
          </span>
          <span key={state.xp} className="animate-score-pop hidden sm:inline">
            {levelXp}/100 XP
          </span>
        </div>
        <div className="mt-1 hidden h-2 overflow-hidden rounded-full bg-sky-100 sm:block">
          <div
            className="h-full rounded-full bg-gradient-to-r from-sky-400 to-cyan-400 transition-[width] duration-700 ease-out"
            style={{ width: `${levelXp}%` }}
          />
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1.5 rounded-xl bg-rose-50 px-2 py-1.5 text-rose-500 sm:px-3 sm:py-2">
        <Heart className="animate-heartbeat h-5 w-5 fill-current sm:h-6 sm:w-6" />
        <div className="leading-none">
          <strong className="text-sm sm:text-base">
            {state.hearts}/{MAX_HEARTS}
          </strong>
          <span className="ml-1 hidden text-[9px] font-extrabold uppercase tracking-wider text-rose-800/60 md:inline">
            Hearts
          </span>
        </div>
      </div>
    </div>
  );
};

const RewardBurst = ({ title, detail }: { title: string; detail: string }) => (
  <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-sky-950/10 backdrop-blur-[2px]">
    <div className="animate-reward-burst relative rounded-3xl border-4 border-amber-200 bg-white px-10 py-8 text-center shadow-2xl">
      <Sparkles className="animate-reward-spark absolute -left-7 -top-7 h-12 w-12 fill-amber-300 text-amber-400" />
      <Star className="animate-reward-spark absolute -right-8 -top-4 h-11 w-11 fill-sky-300 text-sky-400 [animation-delay:120ms]" />
      <Star className="animate-reward-spark absolute -bottom-6 -left-5 h-9 w-9 fill-emerald-300 text-emerald-400 [animation-delay:240ms]" />
      <Trophy className="mx-auto h-14 w-14 fill-amber-300 text-amber-500" />
      <strong className="mt-3 block text-2xl font-extrabold text-neutral-800">
        {title}
      </strong>
      <span className="mt-1 block font-bold text-sky-600">{detail}</span>
    </div>
  </div>
);

const pathOffsets = [50, 34, 28, 40, 62, 70, 58, 38];

const unitStyles = [
  {
    banner: "from-sky-500 to-sky-600",
    node: "border-sky-700 bg-sky-500",
    current: "ring-sky-200",
    path: "#bae6fd",
  },
  {
    banner: "from-teal-500 to-emerald-600",
    node: "border-teal-700 bg-teal-500",
    current: "ring-teal-200",
    path: "#99f6e4",
  },
  {
    banner: "from-indigo-500 to-blue-600",
    node: "border-indigo-700 bg-indigo-500",
    current: "ring-indigo-200",
    path: "#c7d2fe",
  },
  {
    banner: "from-rose-500 to-orange-500",
    node: "border-rose-700 bg-rose-500",
    current: "ring-rose-200",
    path: "#fecdd3",
  },
  {
    banner: "from-amber-400 to-orange-500",
    node: "border-amber-600 bg-amber-400",
    current: "ring-amber-200",
    path: "#fde68a",
  },
  {
    banner: "from-violet-500 to-fuchsia-600",
    node: "border-violet-700 bg-violet-500",
    current: "ring-violet-200",
    path: "#ddd6fe",
  },
];

const LessonPath = ({
  unit,
  unitIndex,
  completedLessons,
  currentLessonId,
  heartsDepleted,
  onBegin,
}: {
  unit: Unit;
  unitIndex: number;
  completedLessons: string[];
  currentLessonId: string | undefined;
  heartsDepleted: boolean;
  onBegin: (lesson: Lesson) => void;
}) => {
  const style = unitStyles[unitIndex % unitStyles.length];
  const rowHeight = 150;
  const pathHeight = unit.lessons.length * rowHeight + 110;
  const points = unit.lessons.map((_, index) => ({
    x: pathOffsets[index % pathOffsets.length],
    y: 94 + index * rowHeight,
  }));
  const path = points
    .map((point, index) => {
      if (index === 0) return `M ${point.x} ${point.y}`;
      const previous = points[index - 1];
      const midpoint = (previous.y + point.y) / 2;
      return `C ${previous.x} ${midpoint}, ${point.x} ${midpoint}, ${point.x} ${point.y}`;
    })
    .join(" ");
  const completedCount = unit.lessons.filter((lesson) =>
    completedLessons.includes(lesson.id)
  ).length;

  return (
    <CollapsibleUnit
      title={unit.title}
      description={unit.description}
      number={unitIndex + 1}
      completed={completedCount}
      total={unit.lessons.length}
      current={unit.lessons.some((lesson) => lesson.id === currentLessonId)}
    >
      <div
        className="relative mx-auto w-full max-w-xl"
        style={{ height: pathHeight }}
      >
        <svg
          aria-hidden="true"
          className="absolute inset-0 h-full w-full"
          viewBox={`0 0 100 ${pathHeight}`}
          preserveAspectRatio="none"
        >
          <path
            d={path}
            fill="none"
            stroke={style.path}
            strokeDasharray="2 13"
            strokeLinecap="round"
            strokeWidth="7"
            vectorEffect="non-scaling-stroke"
          />
        </svg>

        <div
          className={cn(
            "absolute z-0 hidden h-28 w-28 items-center justify-center overflow-hidden rounded-[2rem] border border-white bg-gradient-to-br from-sky-100 to-teal-50 shadow-sm sm:flex",
            unitIndex % 2 && unitIndex !== 1 ? "left-3" : "right-3"
          )}
          style={{ top: Math.max(76, pathHeight / 2 - 48) }}
        >
          <Image
            src={unit.companionSrc}
            alt="Friendly course character"
            width={112}
            height={112}
            className="h-auto w-28 object-contain drop-shadow-sm"
          />
        </div>

        {unit.lessons.map((lesson, lessonIndex) => {
          const point = points[lessonIndex];
          const complete = completedLessons.includes(lesson.id);
          const current = lesson.id === currentLessonId;
          const locked = heartsDepleted || (!complete && !current);
          const isMilestone = lessonIndex === unit.lessons.length - 1;
          const Icon = complete
            ? Check
            : locked
              ? LockKeyhole
              : isMilestone
                ? Crown
                : Star;

          return (
            <div
              key={lesson.id}
              className="absolute z-10 flex w-[176px] -translate-x-1/2 flex-col items-center"
              style={{ left: `${point.x}%`, top: point.y - 44 }}
            >
              {current && !heartsDepleted && (
                <span className="absolute -top-10 animate-bounce rounded-xl border-2 border-sky-100 bg-white px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-sky-600 shadow-sm">
                  Start
                </span>
              )}
              <button
                type="button"
                disabled={locked}
                onClick={() => onBegin(lesson)}
                aria-label={`${lesson.title}, ${lesson.items.length} activities${locked ? ", locked" : ""}`}
                className={cn(
                  "flex h-[82px] w-[82px] items-center justify-center rounded-full border-b-[9px] text-white shadow-md transition hover:-translate-y-1 active:translate-y-1 active:border-b-4",
                  style.node,
                  current && `ring-8 ${style.current}`,
                  complete &&
                    "animate-node-complete border-emerald-700 bg-emerald-500",
                  locked &&
                    "cursor-not-allowed border-neutral-400 bg-neutral-300 text-neutral-500 shadow-none hover:translate-y-0"
                )}
              >
                <Icon
                  className={cn(
                    "h-9 w-9 fill-current stroke-[3]",
                    complete && "fill-none"
                  )}
                />
              </button>
              <div className="mt-3 rounded-xl border-2 bg-white px-3 py-2 text-center shadow-sm">
                <strong className="block text-sm text-neutral-800">
                  {lesson.title}
                </strong>
                <span className="text-xs font-semibold text-neutral-500">
                  {lesson.items.length} activities
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </CollapsibleUnit>
  );
};

export const DemoApp = ({
  vocabulary,
}: {
  vocabulary: DemoVocabularyItem[];
}) => {
  const courseVocabulary = useMemo(
    () =>
      vocabulary.filter((item) => classifyTlichoUnit(item.category) !== null),
    [vocabulary]
  );
  const courseVocabularyIds = useMemo(
    () => new Set(courseVocabulary.map(({ id }) => id)),
    [courseVocabulary]
  );
  const units = useMemo(() => buildUnits(courseVocabulary), [courseVocabulary]);
  const [ready, setReady] = useState(false);
  const [state, setState] = useState<DemoProgressState>(
    initialDemoProgressState
  );
  const [tab, setTab] = useState<Tab>("learn");
  const [nowMs, setNowMs] = useState(0);
  const [activeLesson, setActiveLesson] = useState<Lesson>();
  const quizIndex = state.lessonSession?.index ?? 0;
  const [storageFailed, setStorageFailed] = useState(false);
  const [practiceSeed, setPracticeSeed] = useState("");
  const [selectedId, setSelectedId] = useState<string>();
  const [result, setResult] = useState<"correct" | "incorrect">();
  const [practiceQueue, setPracticeQueue] = useState<PracticeQueueItem[]>([]);
  const [practiceStarted, setPracticeStarted] = useState(false);
  const [practiceCorrectAnswers, setPracticeCorrectAnswers] = useState(0);
  const trailDashSettings = useTrailDashSettings();
  // Chosen once, when the round starts; it only changes how answers are picked.
  const [trailDash, setTrailDash] = useState(false);
  const [laneEnded, setLaneEnded] = useState(false);
  const [practiceTotal, setPracticeTotal] = useState(0);
  const [laneStats, setLaneStats] = useState<LaneStats>();
  const [lastLaneRun, setLastLaneRun] = useState<{
    stats: LaneStats;
    newBest: boolean;
  }>();
  const [reward, setReward] = useState<{
    title: string;
    detail: string;
  }>();
  const [correctAudio, , correctControls] = useAudio({ src: "/correct.wav" });
  const [incorrectAudio, , incorrectControls] = useAudio({
    src: "/incorrect.wav",
  });
  const [finishAudio, , finishControls] = useAudio({ src: "/finish.mp3" });

  useEffect(() => {
    try {
      const stored = localStorage.getItem(DEMO_PROGRESS_STORAGE_KEY);
      if (stored) {
        const restored = parseStoredDemoProgress(stored);
        restored.lessonSession = resumeLessonSession(
          restored.lessonSession,
          units.flatMap((unit) => unit.lessons)
        );
        // Restore browser-owned state after hydration.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setState(restored);
        if (restored.lessonSession) {
          setActiveLesson(
            units
              .flatMap((unit) => unit.lessons)
              .find((lesson) => lesson.id === restored.lessonSession?.lessonId)
          );
          setSelectedId(restored.lessonSession.selectedId);
          setResult(restored.lessonSession.result);
        }
      }
    } catch {
      setStorageFailed(true);
    }
    setReady(true);
    setNowMs(Date.now());
  }, [units]);

  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(DEMO_PROGRESS_STORAGE_KEY, JSON.stringify(state));
      // Report the outcome of the external storage write.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setStorageFailed(false);
    } catch {
      setStorageFailed(true);
    }
  }, [ready, state]);

  const dueCards = Object.values(state.cards)
    .map(deserializeCard)
    .filter((card) => courseVocabularyIds.has(card.itemId))
    .filter((card) => card.due.getTime() <= nowMs)
    .sort((a, b) => a.due.getTime() - b.due.getTime());
  const recoveryCards =
    state.hearts === 0 && dueCards.length === 0
      ? Object.values(state.cards)
          .filter((card) => courseVocabularyIds.has(card.itemId))
          .sort((a, b) => new Date(a.due).getTime() - new Date(b.due).getTime())
          .slice(0, 5)
      : [];
  const reviewsLeftToday =
    dueCards.length > 0 ? dueCards.length : recoveryCards.length;
  const currentLessonId = units
    .flatMap((unit) => unit.lessons)
    .find((lesson) => !state.completedLessons.includes(lesson.id))?.id;

  const openTab = (nextTab: Tab) => {
    window.scrollTo({ top: 0, behavior: "auto" });
    setActiveLesson(undefined);
    setSelectedId(undefined);
    setResult(undefined);
    setTab(nextTab);

    if (nextTab === "practice") {
      setPracticeStarted(false);
      setPracticeQueue([]);
      // Captured only when the learner opens Practice, not during render.
      // eslint-disable-next-line react-hooks/purity
      setNowMs(Date.now());
    }
  };

  const startPractice = () => {
    const currentTime = Date.now();
    const sortedCards = Object.values(state.cards)
      .filter((card) => courseVocabularyIds.has(card.itemId))
      .sort((a, b) => new Date(a.due).getTime() - new Date(b.due).getTime());
    const duePracticeCards = sortedCards.filter(
      (card) => new Date(card.due).getTime() <= currentTime
    );
    const sessionCards =
      duePracticeCards.length > 0
        ? duePracticeCards
        : state.hearts === 0
          ? sortedCards.slice(0, 5)
          : [];

    if (!sessionCards.length) return;

    setNowMs(currentTime);
    setPracticeSeed(crypto.randomUUID());
    setPracticeQueue(
      sessionCards.map((card, sessionIndex) => ({
        itemId: card.itemId,
        sequence: state.reviewsCompleted + sessionIndex,
      }))
    );
    setPracticeCorrectAnswers(0);
    setTrailDash(TRAIL_DASH_AVAILABLE && trailDashSettings.enabled);
    setLaneEnded(false);
    setPracticeTotal(sessionCards.length);
    setLaneStats(undefined);
    setLastLaneRun(undefined);
    setPracticeStarted(true);
  };

  const beginLesson = (lesson: Lesson) => {
    if (state.hearts === 0) {
      toast.error("Restore your hearts in Practice before starting a lesson.");
      return;
    }
    setActiveLesson(lesson);
    const saved = resumeLessonSession(state.lessonSession, [lesson]);
    const session = saved ?? {
      lessonId: lesson.id,
      itemIds: lesson.items.map((item) => item.id),
      index: 0,
      seed: crypto.randomUUID(),
    };
    setState((current) => ({ ...current, lessonSession: session }));
    setSelectedId(saved?.selectedId);
    setResult(saved?.result);
  };

  const resetProgress = () => {
    if (!window.confirm("Reset all learning progress on this browser?")) {
      return;
    }

    try {
      localStorage.removeItem(DEMO_PROGRESS_STORAGE_KEY);
    } catch {
      // In-memory reset still works if browser storage is unavailable.
    }
    setState(initialDemoProgressState);
    setPracticeQueue([]);
    openTab("learn");
    toast.success("Learning progress reset.");
  };

  const showReward = (title: string, detail: string) => {
    setReward({ title, detail });
    window.setTimeout(() => setReward(undefined), 1800);
  };

  const activity = activeLesson
    ? buildPracticeActivity(
        activeLesson.items[quizIndex],
        courseVocabulary,
        quizIndex,
        seededRandom(
          `${state.lessonSession?.seed}:${activeLesson.items[quizIndex].id}:${quizIndex}`
        )
      )
    : undefined;

  const checkLessonAnswer = () => {
    if (!activity || !selectedId || result) return;
    const correct = activity.options.find(
      ({ id }) => id === selectedId
    )?.correct;
    void (correct ? correctControls : incorrectControls).play();
    setResult(correct ? "correct" : "incorrect");

    if (!correct) {
      setState((current) => ({
        ...current,
        hearts: Math.max(0, current.hearts - 1),
        lessonSession: current.lessonSession
          ? { ...current.lessonSession, selectedId, result: "incorrect" }
          : undefined,
        encountered: current.encountered.includes(activity.itemId)
          ? current.encountered
          : [...current.encountered, activity.itemId],
        cards: current.cards[activity.itemId]
          ? current.cards
          : {
              ...current.cards,
              [activity.itemId]: serializeCard(
                createFsrsCard(activity.itemId, new Date())
              ),
            },
      }));
      return;
    }

    const reviewedAt = new Date();
    setNowMs(reviewedAt.getTime());
    setState((current) => ({
      ...current,
      xp: current.xp + 10,
      lessonSession: current.lessonSession
        ? { ...current.lessonSession, selectedId, result: "correct" }
        : undefined,
      encountered: current.encountered.includes(activity.itemId)
        ? current.encountered
        : [...current.encountered, activity.itemId],
      cards: current.cards[activity.itemId]
        ? current.cards
        : {
            ...current.cards,
            [activity.itemId]: serializeCard(
              createFsrsCard(activity.itemId, reviewedAt)
            ),
          },
    }));
  };

  const continueLesson = () => {
    if (!activeLesson || !result) return;
    if (result === "incorrect") {
      setState((current) => ({
        ...current,
        lessonSession: current.lessonSession
          ? {
              ...current.lessonSession,
              selectedId: undefined,
              result: undefined,
            }
          : undefined,
      }));
      setSelectedId(undefined);
      setResult(undefined);
      return;
    }

    if (quizIndex < activeLesson.items.length - 1) {
      setState((current) => ({
        ...current,
        lessonSession: current.lessonSession
          ? {
              ...current.lessonSession,
              index: current.lessonSession.index + 1,
              selectedId: undefined,
              result: undefined,
            }
          : undefined,
      }));
      setSelectedId(undefined);
      setResult(undefined);
      return;
    }

    const completedAt = new Date();
    setState((current) => ({
      ...current,
      ...updateStreak(current, completedAt),
      xp: current.xp + 20,
      lessonSession: undefined,
      completedLessons: current.completedLessons.includes(activeLesson.id)
        ? current.completedLessons
        : [...current.completedLessons, activeLesson.id],
    }));
    void finishControls.play();
    showReward("Lesson complete!", "+20 XP · streak updated");
    toast.success("Lesson complete — new words are ready for Practice.");
    setActiveLesson(undefined);
    setSelectedId(undefined);
    setResult(undefined);
  };

  const practiceQueueItem = practiceQueue[0];
  const practiceItemId = practiceQueueItem?.itemId;
  const practiceCard = practiceItemId
    ? deserializeCard(state.cards[practiceItemId])
    : undefined;
  const practiceItem = courseVocabulary.find(({ id }) => id === practiceItemId);
  const hasPracticeCard = !!practiceCard;
  // Memoized so the card keeps its identity between renders: Trail Dash starts
  // a new gate whenever it is handed a different card.
  const practiceActivity = useMemo(
    () =>
      hasPracticeCard && practiceItem && practiceQueueItem
        ? buildPracticeActivity(
            practiceItem,
            courseVocabulary,
            practiceQueueItem.sequence,
            seededRandom(
              `${practiceSeed}:${practiceItem.id}:${practiceQueueItem.sequence}`
            )
          )
        : undefined,
    [
      hasPracticeCard,
      practiceItem,
      practiceQueueItem,
      courseVocabulary,
      practiceSeed,
    ]
  );
  const laneQuestion = useMemo(
    () => (practiceActivity ? toLaneQuestion(practiceActivity) : undefined),
    [practiceActivity]
  );

  // Grades and saves one answer; shared by "Check answer" and Trail Dash gates.
  const answerPractice = (optionId: string) => {
    if (!practiceActivity || !practiceCard || result) return;
    const correct = !!practiceActivity.options.find(({ id }) => id === optionId)
      ?.correct;
    setSelectedId(optionId);
    const reviewedAt = new Date();
    const outcome = correct ? "correct" : "incorrect";
    const review = applyPracticeReviewPolicy(
      reviewFsrsCard(practiceCard, outcome, reviewedAt),
      outcome,
      reviewedAt
    );
    setResult(correct ? "correct" : "incorrect");
    if (correct) setPracticeCorrectAnswers((current) => current + 1);
    setNowMs(reviewedAt.getTime());
    setState((current) => ({
      ...current,
      ...updateStreak(current, reviewedAt),
      xp: correct ? current.xp + 10 : current.xp,
      reviewsCompleted: current.reviewsCompleted + 1,
      cards: {
        ...current.cards,
        [practiceCard.itemId]: serializeCard(review.card),
      },
    }));
    return correct;
  };

  const checkPracticeAnswer = () => {
    if (!selectedId) return;
    const correct = answerPractice(selectedId);
    if (correct === undefined) return;
    void (correct ? correctControls : incorrectControls).play();
  };

  const gradeLane: TrailDashGrader = async (_question, optionId) => {
    const correct = answerPractice(optionId) ?? false;
    return {
      correct,
      correctId: practiceActivity?.options.find((option) => option.correct)?.id,
    };
  };

  const continuePractice = () => {
    if (practiceQueue.length === 1) {
      const reward = applyPracticeHeartReward(
        state.hearts,
        practiceCorrectAnswers,
        MAX_HEARTS
      );
      setState((current) => ({ ...current, hearts: reward.nextHearts }));
      showReward(
        "Practice complete!",
        reward.heartsEarned === 0
          ? "No heart earned · get at least 1 answer correct"
          : reward.heartsRestored > 0
            ? `+${reward.heartsRestored} ${
                reward.heartsRestored === 1 ? "heart" : "hearts"
              } · ${reward.nextHearts}/${MAX_HEARTS} hearts`
            : "Hearts full · correct answers still earned XP"
      );
      if (trailDash && laneStats)
        setLastLaneRun({
          stats: laneStats,
          newBest: recordTrailDashBest(DEMO_TRAIL_DASH_COURSE, laneStats.score),
        });
      setPracticeStarted(false);
    }
    setPracticeQueue((current) => current.slice(1));
    setSelectedId(undefined);
    setResult(undefined);
  };

  const practiceCardBody =
    practiceActivity && practiceCard ? (
      <>
        <div className="mt-3 rounded-3xl border-2 bg-white p-4 shadow-sm sm:mt-5 sm:p-6 lg:p-10">
          <ActivityPrompt
            key={`practice:${practiceActivity.itemId}:${practiceQueueItem?.sequence}`}
            fallbackText={practiceActivity.fallbackText}
            fallbackLanguage={practiceActivity.fallbackLanguage}
            eyebrow="Scheduled practice"
            instruction={practiceActivity.instruction}
            focusText={practiceActivity.focusText}
            focusLanguage={practiceActivity.focusLanguage}
            promptAudioSrc={practiceActivity.promptAudioSrc}
            revealAudioAfterAnswer={practiceActivity.revealAudioAfterAnswer}
            translationAfterAnswer={practiceActivity.translationAfterAnswer}
            answered={!!result}
            companion={practiceActivity.companion}
          />
          <AnswerGrid
            activity={practiceActivity}
            selectedId={selectedId}
            result={result}
            revealCorrectOnIncorrect
            onSelect={setSelectedId}
          />
        </div>
        {result && (
          <div
            role="status"
            aria-live="polite"
            className={cn(
              "mt-3 flex items-center gap-3 rounded-2xl p-3 text-sm font-bold sm:mt-5 sm:p-4 sm:text-base",
              result === "correct"
                ? "animate-answer-pop bg-emerald-100 text-emerald-800"
                : "animate-answer-shake bg-rose-100 text-rose-800"
            )}
          >
            {result === "correct" ? (
              <Check className="animate-score-pop" />
            ) : (
              <RotateCcw />
            )}
            <span>
              {result === "correct"
                ? "Correct — the next review is scheduled."
                : `Not quite — the correct answer is “${
                    practiceActivity.options.find((option) => option.correct)
                      ?.text ?? "shown in green"
                  }”.`}
            </span>
            {result === "correct" && (
              <span className="animate-xp-float ml-auto text-sm">+10 XP</span>
            )}
          </div>
        )}
        <Button
          size="lg"
          className="mt-3 w-full sm:mt-5"
          variant={result === "incorrect" ? "danger" : "primary"}
          disabled={!selectedId}
          onClick={result ? continuePractice : checkPracticeAnswer}
        >
          {result ? "Continue" : "Check answer"}
        </Button>
      </>
    ) : null;

  if (!ready) {
    return (
      <>
        {correctAudio}
        {incorrectAudio}
        {finishAudio}
        <div className="flex min-h-screen items-center justify-center font-bold text-sky-700">
          Loading your learning trail…
        </div>
      </>
    );
  }

  const navItems = [
    { id: "learn" as const, label: "Learn", icon: BookOpen },
    { id: "practice" as const, label: "Practice", icon: Dumbbell },
    { id: "words" as const, label: "Words", icon: Library },
    { id: "progress" as const, label: "Progress", icon: BarChart3 },
    { id: "profile" as const, label: "Profile", icon: UserRound },
  ];
  const lessonInProgress = tab === "learn" && !!activeLesson;
  const practiceInProgress =
    tab === "practice" &&
    practiceStarted &&
    !!practiceActivity &&
    !!practiceCard;
  const focusedSession = lessonInProgress || practiceInProgress;
  const nextLesson = units
    .flatMap((unit) => unit.lessons)
    .find(
      (lesson) =>
        lesson.id === (state.lessonSession?.lessonId ?? currentLessonId)
    );
  const remaining = nextLesson
    ? nextLesson.items.length -
      (state.lessonSession?.index ?? 0) -
      (state.lessonSession?.result === "correct" ? 1 : 0)
    : 0;

  return (
    <div
      className={cn(
        "min-h-screen bg-[#f7fbfe]",
        focusedSession ? "pb-0 lg:pl-0" : "pb-20 sm:pb-24 lg:pb-0 lg:pl-64"
      )}
    >
      {correctAudio}
      {incorrectAudio}
      {finishAudio}
      {reward && <RewardBurst title={reward.title} detail={reward.detail} />}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 hidden w-64 flex-col border-r border-sky-100 bg-white/90 p-4 backdrop-blur-xl",
          focusedSession ? "lg:hidden" : "lg:flex"
        )}
      >
        <Link href="/" className="flex items-center gap-3 px-3 py-5">
          <Image src="/tlicho-mark.svg" alt="" width={42} height={42} />
          <span className="text-xl font-black tracking-tight text-sky-950">
            Tłı̨chǫ Learning
          </span>
        </Link>
        <div className="mt-4 flex flex-col gap-2">
          {navItems.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => openTab(id)}
              aria-current={tab === id ? "page" : undefined}
              className={cn(
                "flex h-[52px] items-center gap-4 rounded-xl px-4 font-bold text-neutral-500 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-sky-200",
                tab === id && "bg-sky-100 text-sky-800"
              )}
            >
              <Icon className="h-6 w-6" /> {label}
              {id === "practice" && dueCards.length > 0 && (
                <span className="ml-auto rounded-full bg-sky-600 px-2 py-0.5 text-xs text-white">
                  {dueCards.length}
                </span>
              )}
            </button>
          ))}
        </div>
        <div className="relative mt-auto overflow-hidden rounded-3xl bg-gradient-to-br from-sky-100 to-teal-50 p-4 pr-20 text-sm text-sky-950">
          <strong>Your learning trail</strong>
          <p className="mt-1">Progress stays in this browser.</p>
          <Image
            src="/characters/tactile/moose-peek.png"
            alt="Course mascot"
            width={72}
            height={72}
            className="absolute -bottom-4 -right-2 h-auto w-24 object-contain"
          />
        </div>
      </aside>

      <header
        className={cn(
          "sticky top-0 z-20 h-16 items-center gap-2 border-b border-sky-100 bg-white/95 px-3 shadow-sm backdrop-blur-xl sm:h-20 sm:gap-4 sm:px-5",
          focusedSession ? "hidden" : "flex"
        )}
      >
        <Link
          href="/"
          className="flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-2 font-extrabold text-sky-800 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-sky-200 sm:justify-start lg:hidden"
        >
          <Image src="/tlicho-mark.svg" alt="" width={34} height={34} />
          <span className="hidden sm:inline">Tłı̨chǫ Learning</span>
        </Link>
        <HeaderGameStats state={state} />
      </header>

      <main
        className={cn(
          "mx-auto",
          focusedSession
            ? "max-w-5xl px-4 py-4 sm:px-5 sm:py-8"
            : "max-w-4xl px-5 py-3 sm:py-8"
        )}
      >
        {storageFailed && (
          <div
            role="alert"
            className="mb-4 rounded-2xl border-2 border-amber-300 bg-amber-50 p-4 text-amber-950"
          >
            <p>
              Your progress could not be saved in this browser. Keep this page
              open to avoid losing this session.
            </p>
            <Button
              variant="primaryOutline"
              className="mt-2"
              onClick={() => {
                try {
                  localStorage.setItem(
                    DEMO_PROGRESS_STORAGE_KEY,
                    JSON.stringify(state)
                  );
                  setStorageFailed(false);
                } catch {
                  setStorageFailed(true);
                }
              }}
            >
              Retry saving
            </Button>
          </div>
        )}
        {tab === "learn" && activeLesson && state.hearts === 0 ? (
          <section className="mx-auto flex min-h-[calc(100svh-2rem)] max-w-xl items-center justify-center sm:min-h-[calc(100svh-4rem)]">
            <div className="w-full rounded-3xl border-2 border-rose-100 bg-white p-7 text-center shadow-sm sm:p-10">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-rose-100 text-rose-500">
                <Heart className="h-8 w-8" />
              </div>
              <h1 className="mt-5 text-2xl font-extrabold text-neutral-800 sm:text-3xl">
                You’re out of hearts
              </h1>
              <p className="mx-auto mt-3 max-w-md font-medium text-neutral-600">
                This lesson is paused. Review a short Practice session to refill
                your hearts, then come back and continue.
              </p>
              <Button
                size="lg"
                className="mt-6 w-full"
                variant="primary"
                onClick={() => openTab("practice")}
              >
                <Dumbbell className="mr-2 h-5 w-5" /> Practice to refill
              </Button>
            </div>
          </section>
        ) : tab === "learn" && activeLesson && activity ? (
          <section className="mx-auto max-w-2xl">
            <button
              type="button"
              onClick={() => setActiveLesson(undefined)}
              className="mb-6 flex min-h-11 items-center gap-2 rounded-xl px-2 font-bold text-neutral-500 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-sky-200"
            >
              <ArrowLeft className="h-5 w-5" /> Back to course
            </button>
            <div className="mb-5 flex items-center justify-between text-sm font-bold text-neutral-500">
              <span>
                {activeLesson.title} · {quizIndex + 1}/
                {activeLesson.items.length}
              </span>
              <span className="flex items-center gap-1 text-rose-500">
                <Heart className="h-5 w-5 fill-current" /> {state.hearts}
              </span>
            </div>
            <div
              className="h-3 overflow-hidden rounded-full bg-neutral-200"
              role="progressbar"
              aria-label="Lesson progress"
              aria-valuemin={0}
              aria-valuemax={activeLesson.items.length}
              aria-valuenow={quizIndex + 1}
            >
              <div
                className="h-full rounded-full bg-sky-500"
                style={{
                  width: `${((quizIndex + 1) / activeLesson.items.length) * 100}%`,
                }}
              />
            </div>
            <div className="mt-4 rounded-3xl border-2 bg-white p-4 shadow-sm sm:mt-6 sm:p-6 lg:p-10">
              <ActivityPrompt
                key={`lesson:${activity.itemId}:${quizIndex}`}
                fallbackText={activity.fallbackText}
                fallbackLanguage={activity.fallbackLanguage}
                eyebrow="Learn"
                instruction={activity.instruction}
                focusText={activity.focusText}
                focusLanguage={activity.focusLanguage}
                promptAudioSrc={activity.promptAudioSrc}
                revealAudioAfterAnswer={activity.revealAudioAfterAnswer}
                translationAfterAnswer={activity.translationAfterAnswer}
                answered={!!result}
                companion={activity.companion}
              />
              <AnswerGrid
                activity={activity}
                selectedId={selectedId}
                result={result}
                onSelect={setSelectedId}
              />
            </div>
            {result && (
              <div
                role="status"
                aria-live="polite"
                className={cn(
                  "mt-5 flex items-center gap-3 rounded-2xl p-4 font-bold",
                  result === "correct"
                    ? "animate-answer-pop bg-emerald-100 text-emerald-800"
                    : "animate-answer-shake bg-rose-100 text-rose-800"
                )}
              >
                {result === "correct" ? (
                  <Check className="animate-score-pop" />
                ) : (
                  <RotateCcw />
                )}
                <span>
                  {result === "correct"
                    ? "Correct!"
                    : "Not quite. Give it another try."}
                </span>
                {result === "correct" && (
                  <span className="animate-xp-float ml-auto text-sm">
                    +10 XP
                  </span>
                )}
              </div>
            )}
            <Button
              size="lg"
              className="mt-5 w-full"
              variant={result === "incorrect" ? "danger" : "primary"}
              disabled={!selectedId}
              onClick={result ? continueLesson : checkLessonAnswer}
            >
              {result === "incorrect"
                ? "Try again"
                : result === "correct"
                  ? "Continue"
                  : "Check answer"}
            </Button>
          </section>
        ) : tab === "learn" ? (
          <section className="mx-auto max-w-3xl">
            <ContinueLearning
              title={
                state.hearts === 0
                  ? "Ready for a little practice?"
                  : (nextLesson?.title ?? "You’ve completed the trail!")
              }
              detail={
                state.hearts === 0
                  ? "Restore your hearts, then pick up your lesson where you left off."
                  : nextLesson
                    ? state.lessonSession
                      ? "Your place is saved. Continue from question " +
                        (state.lessonSession.index + 1) +
                        " of " +
                        nextLesson.items.length +
                        "."
                      : nextLesson.items.length +
                        " short activities · build your vocabulary one word at a time."
                    : "Keep your words fresh with a review session."
              }
              minutes={
                nextLesson && state.hearts > 0
                  ? Math.max(1, Math.ceil(remaining * 0.5))
                  : undefined
              }
            >
              <Button
                size="lg"
                variant="primary"
                onClick={() =>
                  state.hearts === 0 || !nextLesson
                    ? openTab("practice")
                    : beginLesson(nextLesson)
                }
              >
                {state.hearts === 0
                  ? "Practice to refill"
                  : nextLesson
                    ? "Continue learning"
                    : "Go to Practice"}
              </Button>
            </ContinueLearning>
            <div className="relative min-h-56 overflow-hidden rounded-[2rem] bg-gradient-to-br from-[#07559a] via-[#087cae] to-[#1aa6a6] p-7 pr-28 text-white shadow-[0_24px_60px_-38px_rgba(3,105,161,0.9)] sm:min-h-64 sm:p-9 sm:pr-52">
              <div className="absolute -bottom-16 -right-12 h-52 w-52 rounded-full bg-white/10 sm:h-72 sm:w-72" />
              <p className="font-bold text-sky-100">Your learning trail</p>
              <h1 className="mt-1 text-3xl font-extrabold sm:text-4xl">
                Learn Tłı̨chǫ
              </h1>
              <p className="relative z-10 mt-3 max-w-xl text-sm font-medium text-sky-50 sm:text-base">
                Follow the path through short, playful lessons. Each new word
                joins your personalized Practice schedule.
              </p>
              <div className="relative z-10 mt-5 flex flex-wrap gap-2 text-xs font-bold">
                <span className="rounded-full bg-white/15 px-3 py-1.5">
                  {vocabulary.length} real words
                </span>
                <span className="rounded-full bg-white/15 px-3 py-1.5">
                  {state.completedLessons.length} lessons complete
                </span>
              </div>
              <Image
                src="/characters/tactile/moose-learn-guide.png"
                alt="Moose course mascot"
                width={220}
                height={220}
                priority
                className="absolute -bottom-10 right-[-1rem] h-auto w-48 object-contain drop-shadow-xl sm:right-3 sm:w-56"
              />
            </div>
            {state.hearts === 0 && (
              <div className="mt-5 flex flex-col gap-4 rounded-3xl border-2 border-rose-100 bg-rose-50 p-5 text-rose-900 shadow-sm sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3">
                  <Heart className="mt-0.5 h-6 w-6 shrink-0 text-rose-500" />
                  <div>
                    <strong className="block text-lg">Lessons paused</strong>
                    <p className="mt-1 text-sm font-medium text-rose-800/80">
                      Complete a Practice session to refill your hearts and
                      unlock Learn.
                    </p>
                  </div>
                </div>
                <Button variant="primary" onClick={() => openTab("practice")}>
                  Go to Practice
                </Button>
              </div>
            )}
            <div className="mt-6 space-y-3">
              {units.map((unit, unitIndex) => (
                <LessonPath
                  key={`${unit.title}:${currentLessonId}`}
                  unit={unit}
                  unitIndex={unitIndex}
                  completedLessons={state.completedLessons}
                  currentLessonId={currentLessonId}
                  heartsDepleted={state.hearts === 0}
                  onBegin={beginLesson}
                />
              ))}
            </div>
          </section>
        ) : tab === "practice" &&
          practiceActivity &&
          practiceCard &&
          trailDash &&
          !laneEnded ? (
          <TrailDashSession
            activity={laneQuestion ?? toLaneQuestion(practiceActivity)}
            cardKey={`${practiceActivity.itemId}:${practiceQueueItem?.sequence}`}
            index={practiceTotal - practiceQueue.length}
            total={practiceTotal}
            label="Steer into the right answer"
            pitCorrect={result ? result === "correct" : undefined}
            revealedAudioSrc={result ? practiceActivity.promptAudioSrc : null}
            grade={gradeLane}
            onGraded={(optionId) => setSelectedId(optionId)}
            onNext={continuePractice}
            onWipeout={() => {
              setLaneEnded(true);
              continuePractice();
            }}
            onExit={() => openTab("learn")}
            onStats={setLaneStats}
          >
            {practiceCardBody}
          </TrailDashSession>
        ) : tab === "practice" && practiceActivity && practiceCard ? (
          <section className="mx-auto max-w-2xl">
            <div className="flex items-center justify-between gap-3 text-sm font-bold text-neutral-500">
              <button
                type="button"
                onClick={() => openTab("learn")}
                className="flex min-h-11 items-center gap-1.5 rounded-xl px-2 py-1 hover:text-sky-700 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-sky-200"
              >
                <ArrowLeft className="h-5 w-5" /> Exit
              </button>
              <span>{practiceQueue.length} in this session</span>
              <span className="text-xs font-extrabold uppercase tracking-wider text-sky-600">
                {state.hearts === 0 ? "Heart recovery" : "Review"}
              </span>
            </div>
            {practiceCardBody}
          </section>
        ) : tab === "practice" ? (
          <section className="mx-auto max-w-2xl overflow-hidden rounded-[2rem] border-2 border-sky-100 bg-white shadow-[0_24px_60px_-38px_rgba(3,105,161,0.9)]">
            <div className="relative min-h-[205px] overflow-hidden bg-gradient-to-br from-sky-700 via-sky-600 to-teal-500 p-5 pr-28 text-white sm:min-h-72 sm:p-9 sm:pr-64">
              <div className="absolute -bottom-20 -right-12 h-64 w-64 rounded-full bg-white/10" />
              <p className="text-xs font-extrabold uppercase tracking-[0.22em] text-sky-100">
                Targeted practice
              </p>
              <h1 className="mt-2 text-2xl font-black leading-tight sm:mt-3 sm:text-4xl">
                Strengthen the words that need attention
              </h1>
              <p className="relative z-10 mt-3 hidden max-w-md font-medium text-sky-50 sm:block">
                Short, focused activities bring back recent words—including
                anything you missed in Learn.
              </p>
              <Image
                src="/characters/tactile/moose-reading.png"
                alt="Moose practice companion"
                width={250}
                height={250}
                className="absolute bottom-0 right-2 h-auto w-32 object-contain drop-shadow-xl sm:right-3 sm:w-56"
              />
            </div>

            <div className="border-t-2 border-sky-100 bg-white p-4 text-center sm:p-8">
              <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-sky-100 text-sky-700 sm:h-14 sm:w-14 sm:rounded-2xl">
                <Clock3 className="h-5 w-5 sm:h-7 sm:w-7" />
              </div>
              <p className="mt-2 text-[10px] font-extrabold uppercase tracking-[0.16em] text-sky-600 sm:mt-4 sm:text-sm">
                Reviews left today
              </p>
              <strong className="mt-1 block text-3xl font-black text-neutral-800 sm:text-5xl">
                {reviewsLeftToday}
              </strong>
              <p className="mx-auto mt-1 max-w-md text-xs font-medium text-neutral-600 sm:mt-3 sm:text-base">
                {reviewsLeftToday > 0
                  ? `${reviewsLeftToday} focused ${
                      reviewsLeftToday === 1 ? "review is" : "reviews are"
                    } ready. Correct answers earn hearts.`
                  : state.encountered.length
                    ? "You’re caught up for today. Finish another Learn lesson and new reviews can appear here right away."
                    : "Complete a Learn lesson and its words will appear here for focused review."}
              </p>
              {lastLaneRun && (
                <div className="mx-auto mt-4 max-w-md">
                  <TrailDashSummary
                    stats={lastLaneRun.stats}
                    courseId={DEMO_TRAIL_DASH_COURSE}
                    newBest={lastLaneRun.newBest}
                  />
                </div>
              )}
              {reviewsLeftToday > 0 && TRAIL_DASH_AVAILABLE && (
                <TrailDashToggle />
              )}
              {reviewsLeftToday > 0 ? (
                <Button
                  size="lg"
                  className="mt-3 h-11 w-full sm:mt-6 sm:h-12"
                  variant="primary"
                  onClick={startPractice}
                >
                  <Dumbbell className="mr-2 h-5 w-5" /> Start practice
                </Button>
              ) : (
                <Button
                  size="lg"
                  className="mt-3 h-11 w-full sm:mt-6 sm:h-12"
                  variant="primaryOutline"
                  onClick={() => openTab("learn")}
                >
                  Go to Learn
                </Button>
              )}
            </div>
          </section>
        ) : tab === "words" ? (
          <WordLibrary
            vocabulary={vocabulary}
            stickyOffset="top-16 sm:top-20"
          />
        ) : tab === "progress" ? (
          <section>
            <p className="text-sm font-extrabold uppercase tracking-[0.2em] text-sky-600">
              Your progress
            </p>
            <h1 className="mt-2 text-3xl font-extrabold text-neutral-800">
              Progress
            </h1>
            <div className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {[
                ["Lessons complete", state.completedLessons.length, BookOpen],
                ["Current streak", `${state.streak} days`, Flame],
                ["Words encountered", state.encountered.length, Sparkles],
                ["Reviews due", dueCards.length, Clock3],
                ["Reviews completed", state.reviewsCompleted, Dumbbell],
                ["Total XP", state.xp, Trophy],
              ].map(([label, value, Icon]) => {
                const StatIcon = Icon as typeof BookOpen;
                return (
                  <div
                    key={String(label)}
                    className="rounded-2xl border-2 bg-white p-5"
                  >
                    <StatIcon className="mb-3 h-7 w-7 text-sky-600" />
                    <p className="text-2xl font-extrabold text-neutral-800">
                      {String(value)}
                    </p>
                    <p className="text-sm font-semibold text-neutral-500">
                      {String(label)}
                    </p>
                  </div>
                );
              })}
            </div>
          </section>
        ) : (
          <section className="mx-auto max-w-xl">
            <div className="rounded-3xl border-2 bg-white p-8 text-center shadow-sm">
              <Image
                src="/tlicho-mark.svg"
                alt=""
                width={96}
                height={96}
                className="mx-auto"
              />
              <h1 className="mt-4 text-3xl font-extrabold text-neutral-800">
                Your learning profile
              </h1>
              <p className="mt-2 text-neutral-500">
                {storageFailed
                  ? "Progress is not saved"
                  : "Progress saved in this browser"}
              </p>
            </div>
            <div className="mt-5 rounded-2xl bg-amber-50 p-5 text-amber-900">
              No sign-in is required. Progress and review schedules stay in this
              browser and are not synced to other devices.
            </div>
            <AboutSupportCard />
            <Button
              className="mt-5 w-full"
              variant="dangerOutline"
              onClick={resetProgress}
            >
              <RotateCcw className="mr-2 h-5 w-5" /> Reset local progress
            </Button>
            <Button className="mt-5 w-full" variant="primaryOutline" asChild>
              <Link href="/">
                <Home className="mr-2 h-5 w-5" /> Back to home
              </Link>
            </Button>
          </section>
        )}
      </main>

      <nav
        className={cn(
          "fixed inset-x-0 bottom-0 z-30 h-16 grid-cols-5 border-t border-sky-100 bg-white/95 px-2 backdrop-blur-xl sm:h-20 lg:hidden",
          focusedSession ? "hidden" : "grid"
        )}
      >
        {navItems.map(({ id, label, icon: Icon }) => (
          <button
            type="button"
            key={id}
            onClick={() => openTab(id)}
            aria-current={tab === id ? "page" : undefined}
            className={cn(
              "flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold text-neutral-400 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-sky-200 sm:gap-1 sm:text-xs",
              tab === id && "text-sky-800"
            )}
          >
            <Icon className="h-5 w-5 sm:h-6 sm:w-6" />
            {label}
          </button>
        ))}
      </nav>
    </div>
  );
};
