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
import { configureNativeChrome, hapticFeedback } from "@/lib/native";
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
            "group flex min-h-16 items-center justify-between rounded-2xl border border-b-[3px] border-slate-200 bg-white p-3 text-left text-[15px] font-semibold text-ink shadow-card transition-[transform,background-color,border-color] duration-150 hover:-translate-y-0.5 hover:border-sky-200 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-sky-200 active:translate-y-0 active:border-b motion-reduce:transition-none sm:min-h-20 sm:p-4 sm:text-base",
            selected &&
              "border-sky-400 bg-gradient-to-br from-sky-50 to-white text-sky-800 ring-2 ring-sky-200",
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
          <span className="ml-3 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-bold text-slate-500 group-aria-pressed:bg-sky-500 group-aria-pressed:text-white">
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
      <div className="flex shrink-0 items-center gap-1.5 rounded-full bg-gradient-to-b from-orange-50 to-amber-100/70 px-2.5 py-1.5 text-orange-600 ring-1 ring-orange-200/60 sm:px-3 sm:py-2">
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

      <div className="min-w-0 rounded-full bg-gradient-to-b from-sky-50 to-sky-100/70 px-3 py-1.5 ring-1 ring-sky-200/60 sm:w-48 sm:rounded-2xl sm:px-3 sm:py-2 md:w-64">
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
            className="h-full rounded-full bg-gradient-to-r from-sky-400 via-teal-400 to-emerald-400 transition-[width] duration-700 ease-out"
            style={{ width: `${levelXp}%` }}
          />
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1.5 rounded-full bg-gradient-to-b from-rose-50 to-pink-100/70 px-2.5 py-1.5 text-rose-500 ring-1 ring-rose-200/60 sm:px-3 sm:py-2">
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
  <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-sky-950/20 backdrop-blur-sm">
    <div className="animate-reward-burst relative rounded-[2rem] bg-white/95 px-10 py-8 text-center shadow-[0_30px_80px_-20px_rgb(6_42_77/0.55)] ring-1 ring-amber-200">
      <Sparkles className="animate-reward-spark absolute -left-7 -top-7 h-12 w-12 fill-amber-300 text-amber-400" />
      <Star className="animate-reward-spark absolute -right-8 -top-4 h-11 w-11 fill-sky-300 text-sky-400 [animation-delay:120ms]" />
      <Star className="animate-reward-spark absolute -bottom-6 -left-5 h-9 w-9 fill-emerald-300 text-emerald-400 [animation-delay:240ms]" />
      <Trophy className="mx-auto h-14 w-14 fill-amber-300 text-amber-500" />
      <strong className="mt-3 block font-display text-2xl font-extrabold text-ink">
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
    node: "border-sky-800 bg-gradient-to-b from-sky-400 to-sky-600",
    current: "ring-sky-200",
    path: "#bae6fd",
  },
  {
    banner: "from-teal-500 to-emerald-600",
    node: "border-teal-800 bg-gradient-to-b from-teal-400 to-teal-600",
    current: "ring-teal-200",
    path: "#99f6e4",
  },
  {
    banner: "from-indigo-500 to-blue-600",
    node: "border-indigo-800 bg-gradient-to-b from-indigo-400 to-indigo-600",
    current: "ring-indigo-200",
    path: "#c7d2fe",
  },
  {
    banner: "from-rose-500 to-orange-500",
    node: "border-rose-800 bg-gradient-to-b from-rose-400 to-rose-600",
    current: "ring-rose-200",
    path: "#fecdd3",
  },
  {
    banner: "from-amber-400 to-orange-500",
    node: "border-amber-700 bg-gradient-to-b from-amber-300 to-amber-500",
    current: "ring-amber-200",
    path: "#fde68a",
  },
  {
    banner: "from-violet-500 to-fuchsia-600",
    node: "border-violet-800 bg-gradient-to-b from-violet-400 to-violet-600",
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
            "absolute z-0 hidden h-28 w-28 items-center justify-center overflow-hidden rounded-[2rem] bg-gradient-to-br from-sky-100 to-teal-50 shadow-card ring-1 ring-white sm:flex",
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
                <span className="absolute -top-10 animate-bounce rounded-full bg-ink px-3.5 py-1 text-[11px] font-bold uppercase tracking-[0.16em] text-white shadow-lift motion-reduce:animate-none">
                  Start
                </span>
              )}
              <button
                type="button"
                disabled={locked}
                onClick={() => onBegin(lesson)}
                aria-label={`${lesson.title}, ${lesson.items.length} activities${locked ? ", locked" : ""}`}
                className={cn(
                  "flex h-[82px] w-[82px] items-center justify-center rounded-full border-b-[7px] text-white shadow-[0_14px_28px_-14px_rgb(6_42_77/0.6)] shadow-inner-top transition hover:-translate-y-1 active:translate-y-1 active:border-b-[3px] motion-reduce:transition-none",
                  style.node,
                  current && `ring-8 ${style.current}`,
                  complete &&
                    "animate-node-complete border-emerald-800 bg-gradient-to-b from-emerald-400 to-emerald-600",
                  locked &&
                    "cursor-not-allowed border-slate-300 bg-gradient-to-b from-slate-100 to-slate-200 text-slate-400 shadow-none hover:translate-y-0"
                )}
              >
                <Icon
                  className={cn(
                    "h-9 w-9 fill-current stroke-[3]",
                    complete && "fill-none"
                  )}
                />
              </button>
              <div className="mt-3 rounded-2xl bg-white/95 px-3.5 py-2 text-center shadow-card ring-1 ring-slate-900/5">
                <strong className="block text-sm text-ink">
                  {lesson.title}
                </strong>
                <span className="text-xs font-medium text-ink-muted">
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
    void configureNativeChrome();
  }, []);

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
    if (nextTab !== tab) void hapticFeedback("tap");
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
    void hapticFeedback(correct ? "correct" : "incorrect");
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
    void hapticFeedback("success");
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
    void hapticFeedback(correct ? "correct" : "incorrect");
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
        "px-safe min-h-screen",
        focusedSession
          ? "pb-safe pt-safe lg:pl-0"
          : "pb-[calc(6.5rem+var(--safe-bottom))] lg:pb-0 lg:pl-64"
      )}
    >
      {correctAudio}
      {incorrectAudio}
      {finishAudio}
      {reward && <RewardBurst title={reward.title} detail={reward.detail} />}
      <aside
        className={cn(
          "glass fixed inset-y-0 left-0 hidden w-64 flex-col border-r p-4",
          focusedSession ? "lg:hidden" : "lg:flex"
        )}
      >
        <Link href="/" className="flex items-center gap-3 px-3 py-5">
          <Image src="/tlicho-mark.svg" alt="" width={42} height={42} />
          <span className="font-display text-xl font-black tracking-tight text-ink">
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
                "flex h-[52px] items-center gap-4 rounded-2xl px-4 font-semibold text-slate-500 transition-colors hover:bg-slate-900/[0.04] hover:text-slate-700 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-sky-200",
                tab === id &&
                  "bg-gradient-to-r from-sky-50 to-teal-50 font-bold text-sky-800 shadow-card ring-1 ring-sky-100"
              )}
            >
              <Icon className="h-6 w-6" /> {label}
              {id === "practice" && dueCards.length > 0 && (
                <span className="ml-auto rounded-full bg-gradient-to-r from-sky-500 to-teal-500 px-2 py-0.5 text-xs text-white">
                  {dueCards.length}
                </span>
              )}
            </button>
          ))}
        </div>
        <div className="aurora-panel relative mt-auto rounded-3xl p-4 pr-20 text-sm">
          <strong>Your learning trail</strong>
          <p className="mt-1 text-sky-100">Progress stays on this device.</p>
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
          "glass sticky top-0 z-20 h-[calc(var(--safe-top)+4rem)] items-center gap-2 border-b px-3 pt-[var(--safe-top)] sm:h-[calc(var(--safe-top)+5rem)] sm:gap-4 sm:px-5",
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
            <div className="surface w-full p-7 text-center sm:p-10">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-rose-100 text-rose-500">
                <Heart className="h-8 w-8" />
              </div>
              <h1 className="mt-5 text-2xl font-extrabold text-ink sm:text-3xl">
                You’re out of hearts
              </h1>
              <p className="mx-auto mt-3 max-w-md text-ink-soft">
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
              className="mb-4 flex min-h-11 items-center gap-2 rounded-full bg-white/80 px-4 font-semibold text-ink-soft shadow-card ring-1 ring-slate-900/5 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-sky-200"
            >
              <ArrowLeft className="h-5 w-5" /> Back to course
            </button>
            <div className="mb-3 flex items-center justify-between text-sm font-semibold text-ink-muted">
              <span>
                {activeLesson.title} · {quizIndex + 1}/
                {activeLesson.items.length}
              </span>
              <span className="flex items-center gap-1 text-rose-500">
                <Heart className="h-5 w-5 fill-current" /> {state.hearts}
              </span>
            </div>
            <div
              className="h-3 overflow-hidden rounded-full bg-slate-200/80"
              role="progressbar"
              aria-label="Lesson progress"
              aria-valuemin={0}
              aria-valuemax={activeLesson.items.length}
              aria-valuenow={quizIndex + 1}
            >
              <div
                className="h-full rounded-full bg-gradient-to-r from-sky-400 via-teal-400 to-emerald-400 shadow-[inset_0_-2px_0_rgb(0_0_0/0.08)] transition-[width] duration-500 ease-out"
                style={{
                  width: `${((quizIndex + 1) / activeLesson.items.length) * 100}%`,
                }}
              />
            </div>
            <div className="surface mt-4 p-4 sm:mt-6 sm:p-6 lg:p-10">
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
                  "mt-5 flex items-center gap-3 rounded-2xl p-4 font-bold ring-1",
                  result === "correct"
                    ? "animate-answer-pop bg-gradient-to-r from-emerald-50 to-teal-50 text-emerald-800 ring-emerald-200"
                    : "animate-answer-shake bg-gradient-to-r from-rose-50 to-pink-50 text-rose-800 ring-rose-200"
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
            <div className="aurora-panel min-h-60 animate-fade-up rounded-[2rem] p-6 pr-28 shadow-glow sm:min-h-64 sm:p-9 sm:pr-52">
              <div className="absolute -bottom-20 -right-14 -z-10 h-56 w-56 rounded-full bg-white/10 ring-1 ring-white/10 sm:h-72 sm:w-72" />
              <p className="eyebrow text-teal-100/90">Your learning trail</p>
              <h1 className="mt-2 text-[2rem] font-black leading-none sm:text-5xl">
                Learn Tłı̨chǫ
              </h1>
              <p className="relative z-10 mt-3 max-w-xl text-sm leading-relaxed text-sky-50/90 sm:text-base">
                Follow the path through short, playful lessons. Each new word
                joins your personalized Practice schedule.
              </p>
              <div className="relative z-10 mt-5 flex flex-wrap gap-2 text-xs font-bold">
                <span className="chip bg-white/15 ring-1 ring-white/20 backdrop-blur">
                  {vocabulary.length} real words
                </span>
                <span className="chip bg-white/15 ring-1 ring-white/20 backdrop-blur">
                  {state.completedLessons.length} lessons complete
                </span>
              </div>
              <Image
                src="/characters/tactile/moose-learn-guide.png"
                alt="Moose course mascot"
                width={220}
                height={220}
                priority
                className="absolute -bottom-8 right-[-1.25rem] h-auto w-44 object-contain drop-shadow-2xl sm:right-3 sm:w-56"
              />
            </div>
            {state.hearts === 0 && (
              <div className="mt-5 flex flex-col gap-4 rounded-[1.75rem] bg-gradient-to-br from-rose-50 to-pink-50 p-5 text-rose-900 shadow-card ring-1 ring-rose-200/70 sm:flex-row sm:items-center sm:justify-between">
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
            <div className="mt-6 space-y-4">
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
            <div className="flex items-center justify-between gap-3 text-sm font-semibold text-ink-muted">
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
          <section className="surface mx-auto max-w-2xl animate-fade-up overflow-hidden">
            <div className="aurora-panel min-h-[205px] p-5 pr-28 sm:min-h-72 sm:p-9 sm:pr-64">
              <div className="absolute -bottom-20 -right-12 -z-10 h-64 w-64 rounded-full bg-white/10 ring-1 ring-white/10" />
              <p className="eyebrow text-teal-100/90">Targeted practice</p>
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

            <div className="p-5 text-center sm:p-8">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-100 to-teal-100 text-sky-700 shadow-inner-top sm:h-14 sm:w-14">
                <Clock3 className="h-5 w-5 sm:h-7 sm:w-7" />
              </div>
              <p className="eyebrow mt-3 text-sky-600 sm:mt-4">
                Reviews left today
              </p>
              <strong className="text-gradient-aurora mt-1 block font-display text-5xl font-black sm:text-6xl">
                {reviewsLeftToday}
              </strong>
              <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-ink-soft sm:mt-3 sm:text-base">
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
                  className="mt-5 w-full sm:mt-6"
                  variant="primary"
                  onClick={startPractice}
                >
                  <Dumbbell className="mr-2 h-5 w-5" /> Start practice
                </Button>
              ) : (
                <Button
                  size="lg"
                  className="mt-5 w-full sm:mt-6"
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
            stickyOffset="top-[calc(var(--safe-top)+4.5rem)] sm:top-[calc(var(--safe-top)+5.5rem)]"
          />
        ) : tab === "progress" ? (
          <section>
            <p className="eyebrow text-sky-600">Your progress</p>
            <h1 className="mt-1 text-3xl font-extrabold text-ink sm:text-4xl">
              Progress
            </h1>
            <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
              {[
                [
                  "Lessons complete",
                  state.completedLessons.length,
                  BookOpen,
                  "from-sky-400 to-sky-600",
                ],
                [
                  "Current streak",
                  `${state.streak} days`,
                  Flame,
                  "from-orange-400 to-rose-500",
                ],
                [
                  "Words encountered",
                  state.encountered.length,
                  Sparkles,
                  "from-teal-400 to-emerald-500",
                ],
                [
                  "Reviews due",
                  dueCards.length,
                  Clock3,
                  "from-indigo-400 to-violet-500",
                ],
                [
                  "Reviews completed",
                  state.reviewsCompleted,
                  Dumbbell,
                  "from-cyan-400 to-sky-500",
                ],
                ["Total XP", state.xp, Trophy, "from-amber-300 to-orange-500"],
              ].map(([label, value, Icon, tint], statIndex) => {
                const StatIcon = Icon as typeof BookOpen;
                return (
                  <div
                    key={String(label)}
                    className="surface animate-fade-up p-4 sm:p-5"
                    style={{ animationDelay: `${statIndex * 50}ms` }}
                  >
                    <span
                      className={cn(
                        "mb-4 flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br text-white shadow-inner-top",
                        String(tint)
                      )}
                    >
                      <StatIcon className="h-5 w-5" />
                    </span>
                    <p className="font-display text-3xl font-black tracking-tight text-ink">
                      {String(value)}
                    </p>
                    <p className="mt-0.5 text-sm font-medium text-ink-muted">
                      {String(label)}
                    </p>
                  </div>
                );
              })}
            </div>
          </section>
        ) : (
          <section className="mx-auto max-w-xl">
            <div className="surface overflow-hidden pb-7 text-center">
              <div className="aurora-panel h-28" />
              <Image
                src="/tlicho-mark.svg"
                alt=""
                width={96}
                height={96}
                className="relative mx-auto -mt-12 rounded-[1.75rem] shadow-lift ring-4 ring-white"
              />
              <h1 className="mt-4 px-6 text-3xl font-extrabold text-ink">
                Your learning profile
              </h1>
              <p className="mt-1 text-ink-muted">
                {storageFailed
                  ? "Progress is not saved"
                  : "Progress saved in this browser"}
              </p>
            </div>
            <div className="mt-4 flex items-start gap-3 rounded-[1.75rem] bg-gradient-to-br from-amber-50 to-orange-50 p-5 text-sm leading-relaxed text-amber-900 ring-1 ring-amber-200/70">
              <Sparkles className="mt-0.5 h-5 w-5 shrink-0 text-amber-500" />
              No sign-in is required. Progress and review schedules stay in this
              browser and are not synced to other devices.
            </div>
            <AboutSupportCard />
            <Button
              className="mt-4 w-full"
              variant="dangerOutline"
              onClick={resetProgress}
            >
              <RotateCcw className="mr-2 h-5 w-5" /> Reset local progress
            </Button>
            <Button className="mt-3 w-full" variant="primaryOutline" asChild>
              <Link href="/">
                <Home className="mr-2 h-5 w-5" /> Back to home
              </Link>
            </Button>
          </section>
        )}
      </main>

      <nav
        className={cn(
          "glass bottom-safe fixed inset-x-3 z-30 mx-auto h-[4.25rem] max-w-md grid-cols-5 rounded-[1.75rem] border !bg-white/90 p-1.5 shadow-[0_18px_40px_-16px_rgb(6_42_77/0.35)] sm:h-[4.75rem] lg:hidden",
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
              "relative flex flex-col items-center justify-center gap-0.5 rounded-[1.25rem] text-[10px] font-semibold text-slate-400 transition-colors duration-200 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-sky-200 sm:gap-1 sm:text-xs",
              tab === id &&
                "bg-gradient-to-b from-sky-50 to-teal-50 font-bold text-sky-700 shadow-inner-top ring-1 ring-sky-100"
            )}
          >
            <Icon
              className={cn(
                "h-5 w-5 sm:h-6 sm:w-6",
                tab === id && "stroke-[2.5]"
              )}
            />
            {label}
            {id === "practice" && dueCards.length > 0 && (
              <span
                aria-hidden="true"
                className="absolute right-[22%] top-1.5 h-2 w-2 rounded-full bg-rose-500 ring-2 ring-white"
              />
            )}
          </button>
        ))}
      </nav>
    </div>
  );
};
