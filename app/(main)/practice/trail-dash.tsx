"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";

import {
  ArrowLeft,
  Shield,
  Snowflake,
  Volume2,
  VolumeX,
  Zap,
} from "lucide-react";
import Image from "next/image";

import { AudioButton } from "@/components/audio-button";
import { Button } from "@/components/ui/button";
import {
  BUMP_MS,
  boost,
  createRun,
  gateTextLength,
  isGateCard,
  isWipedOut,
  laneLetter,
  laneStats,
  MAX_MULTIPLIER,
  MAX_SHIELDS,
  multiplierFor,
  projectDepth,
  recordPitStop,
  resolveGate,
  startGate,
  steer,
  stepRun,
  type LaneRun,
  type LaneStats,
} from "@/lib/trail-dash";
import { playAnswerSound, playHaptic, playTone } from "@/lib/trail-dash-sounds";
import {
  updateTrailDashSettings,
  useTrailDashSettings,
} from "@/lib/trail-dash-store";
import type { PracticeQuestion } from "@/lib/practice-activities";
import { cn } from "@/lib/utils";

// The site's palette (Tailwind sky, teal, emerald, rose and amber).
const SKY_900 = "#0C4A6E";
const SKY_700 = "#0369A1";
const SKY_600 = "#0284C7";
const SKY_500 = "#0EA5E9";
const SKY_200 = "#BAE6FD";
const SKY_100 = "#E0F2FE";
const TEAL_400 = "#2DD4BF";
const TEAL_900 = "#134E4A";
const EMERALD_500 = "#10B981";
const EMERALD_600 = "#059669";
const ROSE_500 = "#F43F5E";
const AMBER_400 = "#FBBF24";
const AMBER_500 = "#F59E0B";
const BARK = "#92400E";
const BARK_LIGHT = "#D97706";
const FONT = "ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif";
/** How long a cleared gate celebrates before the next card. */
const CLEAR_MS = 850;

const prefersReducedMotion = () =>
  typeof window !== "undefined" &&
  window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/** What the grader learned about the committed option once it is saved. */
export type TrailDashGrade = { correct: boolean; correctId?: string };

/**
 * Grades and saves one option of a card. Practice sends the option to the
 * server, which checks and records it with the same action as a normal answer;
 * previews pass their own.
 */
export type TrailDashGrader = (
  activity: PracticeQuestion,
  optionId: string
) => Promise<TrailDashGrade>;

type Scene = {
  run: LaneRun;
  labels: string[];
  /** The sled's eased position, in lanes. */
  x: number;
  trail: number[];
  stripe: number;
  now: number;
  resolvedAt: number;
  correctLane: number;
  calm: boolean;
};

/** Spruce stands along the horizon: [position across, width, height]. */
const TREELINE: Array<[number, number, number]> = [
  [0.02, 22, 30],
  [0.1, 30, 52],
  [0.2, 20, 26],
  [0.29, 18, 42],
  [0.66, 18, 46],
  [0.73, 32, 58],
  [0.86, 22, 36],
  [0.95, 16, 24],
];

const spruce = (
  ctx: CanvasRenderingContext2D,
  x: number,
  base: number,
  wide: number,
  tall: number,
  colour: string
) => {
  ctx.fillStyle = colour;
  for (let tier = 0; tier < 3; tier += 1) {
    const top = base - tall + (tier * tall) / 4;
    const reach = (wide / 2) * (0.55 + tier * 0.22);
    ctx.beginPath();
    ctx.moveTo(x, top);
    ctx.lineTo(x + reach, top + tall * 0.42);
    ctx.lineTo(x - reach, top + tall * 0.42);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillRect(x - wide * 0.06, base - tall * 0.1, wide * 0.12, tall * 0.1);
};

const roundedRect = (
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  wide: number,
  tall: number,
  radius: number
) => {
  const r = Math.max(0, Math.min(radius, wide / 2, tall / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + wide, y, x + wide, y + tall, r);
  ctx.arcTo(x + wide, y + tall, x, y + tall, r);
  ctx.arcTo(x, y + tall, x, y, r);
  ctx.arcTo(x, y, x + wide, y, r);
  ctx.closePath();
};

/** Draws one frame of the trail. All positions derive from the canvas size. */
function drawScene(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  scene: Scene
) {
  const { run, now } = scene;
  const gate = run.gate;
  const lanes = gate?.lanes ?? 3;
  const centre = width / 2;
  const horizon = Math.max(48, height * 0.13);
  const craftY = height - Math.min(120, height * 0.2);
  const half = Math.min(width * 0.4, 170);
  const laneWidth = (half * 2) / lanes;
  const laneCentre = (lane: number) => (lane - (lanes - 1) / 2) * laneWidth;
  const place = (depth: number) => {
    const { scale, rise } = projectDepth(depth);
    return { scale, y: horizon + (craftY - horizon) * rise };
  };
  const bottomScale = 0.2 + (0.8 * (height - horizon)) / (craftY - horizon);
  const result = gate?.phase === "resolved" ? gate.result : undefined;
  const fade = result ? Math.max(0, 1 - (now - scene.resolvedAt) / 800) : 0;
  const bump = gate ? gate.bump / BUMP_MS : 0;
  const crashed = (result && !result.correct) || bump > 0;
  const sledColour = crashed
    ? ROSE_500
    : gate?.boost || multiplierFor(run.streak) === MAX_MULTIPLIER
      ? AMBER_500
      : SKY_600;

  ctx.save();
  ctx.clearRect(0, 0, width, height);
  if (!scene.calm && crashed) {
    const strength = result ? fade : bump;
    ctx.translate(Math.sin(now / 26) * 7 * strength, 0);
  }

  // Sky: the practice banner's sky-to-teal gradient, with a low northern sun.
  const sky = ctx.createLinearGradient(0, 0, 0, horizon);
  sky.addColorStop(0, SKY_700);
  sky.addColorStop(0.6, SKY_500);
  sky.addColorStop(1, TEAL_400);
  ctx.fillStyle = sky;
  ctx.fillRect(-20, 0, width + 40, horizon + 1);
  ctx.fillStyle = "rgba(255,251,235,0.9)";
  ctx.beginPath();
  ctx.arc(centre, horizon, 26, Math.PI, 0);
  ctx.fill();
  ctx.fillStyle = "rgba(255,251,235,0.25)";
  ctx.beginPath();
  ctx.arc(centre, horizon, 44, Math.PI, 0);
  ctx.fill();

  // A soft aurora band that drifts unless motion is reduced.
  const drift = scene.calm ? 0 : now / 1600;
  ctx.lineWidth = 7;
  [
    ["rgba(110,231,183,0.45)", 0.36],
    ["rgba(186,230,253,0.35)", 0.6],
  ].forEach(([colour, at], band) => {
    ctx.strokeStyle = colour as string;
    ctx.beginPath();
    for (let x = -20; x <= width + 20; x += 12) {
      const y =
        horizon * (at as number) +
        Math.sin(x / 46 + drift + band * 1.7) * 5 +
        Math.sin(x / 19 - drift) * 2;
      if (x === -20) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  });

  for (const [at, wide, tall] of TREELINE)
    spruce(ctx, width * at + wide / 2, horizon + 1, wide * 1.3, tall, TEAL_900);

  // Snowfield and the packed trail.
  const snow = ctx.createLinearGradient(0, horizon, 0, height);
  snow.addColorStop(0, SKY_100);
  snow.addColorStop(1, "#F8FCFF");
  ctx.fillStyle = snow;
  ctx.fillRect(-20, horizon, width + 40, height - horizon);

  const edge = (offset: number) => [
    centre + offset * 0.2,
    centre + offset * bottomScale,
  ];
  const rail = (offset: number, colour: string, wide: number, alpha = 1) => {
    const [top, bottom] = edge(offset);
    ctx.strokeStyle = colour;
    ctx.lineWidth = wide;
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.moveTo(top, horizon);
    ctx.lineTo(bottom, height);
    ctx.stroke();
    ctx.globalAlpha = 1;
  };
  const strip = (from: number, to: number) => {
    const [fromTop, fromBottom] = edge(from);
    const [toTop, toBottom] = edge(to);
    ctx.beginPath();
    ctx.moveTo(fromTop, horizon);
    ctx.lineTo(toTop, horizon);
    ctx.lineTo(toBottom, height);
    ctx.lineTo(fromBottom, height);
    ctx.closePath();
  };
  for (const reach of [1.7, 2.4, 3.2, 4.2, 5.6]) {
    rail(half * reach, SKY_200, 1.2, 0.7);
    rail(-half * reach, SKY_200, 1.2, 0.7);
  }
  ctx.fillStyle = "#FFFFFF";
  strip(-half * 1.15, half * 1.15);
  ctx.fill();
  if (gate) {
    const lit = ctx.createLinearGradient(0, horizon, 0, height);
    lit.addColorStop(0, "rgba(14,165,233,0.04)");
    lit.addColorStop(1, "rgba(14,165,233,0.26)");
    ctx.fillStyle = lit;
    strip(-half + run.lane * laneWidth, -half + (run.lane + 1) * laneWidth);
    ctx.fill();
  }
  rail(half * 1.15, SKY_200, 3);
  rail(-half * 1.15, SKY_200, 3);
  for (let line = 0; line <= lanes; line += 1) {
    const outer = line === 0 || line === lanes;
    rail(-half + line * laneWidth, SKY_500, outer ? 4 : 2, outer ? 0.9 : 0.45);
  }

  // Cross-trail ridges and spruce passing on both sides give the sense of speed.
  for (let index = 0; index < 6; index += 1) {
    const { scale, y } = place((((index / 6 - scene.stripe) % 1) + 1) % 1);
    ctx.strokeStyle = SKY_200;
    ctx.lineWidth = 1.5;
    ctx.globalAlpha = Math.min(0.8, scale * 0.9);
    ctx.beginPath();
    ctx.moveTo(centre - half * 1.15 * scale, y);
    ctx.lineTo(centre + half * 1.15 * scale, y);
    ctx.stroke();
    if (index % 2 === 0) {
      ctx.globalAlpha = Math.min(1, scale * 1.6);
      const reach = half * 1.45 * scale;
      for (const side of [-1, 1])
        spruce(
          ctx,
          centre + side * reach,
          y,
          70 * scale,
          150 * scale,
          side < 0 ? "#115E59" : "#0F766E"
        );
    }
  }
  ctx.globalAlpha = 1;

  if (!scene.calm)
    [-1.5, 1.55, -2.2, 2.15, -2.9, 2.95].forEach((reach, index) => {
      const { scale, y } = place(
        (((index / 6 - scene.stripe * 2) % 1) + 1) % 1
      );
      ctx.globalAlpha = Math.min(0.9, scale * (gate?.boost ? 1.6 : 0.8));
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(
        centre + reach * half * scale,
        y - 70 * scale,
        4 * scale,
        70 * scale
      );
    });
  ctx.globalAlpha = 1;

  if (gate) {
    const depth = result
      ? Math.max(-0.12, (-(now - scene.resolvedAt) / 1000) * 0.25)
      : gate.depth;
    const { scale, y } = place(depth);
    ctx.globalAlpha = depth < 0 ? Math.max(0, 1 + depth * 9) : 1;
    for (let lane = 0; lane < gate.lanes; lane += 1) {
      const right = result && lane === scene.correctLane;
      const hit = result && !result.correct && lane === run.lane;
      const dim = result && !right && !hit;
      const wide = laneWidth * scale;
      const tall = 150 * scale;
      const left = centre + laneCentre(lane) * scale - wide / 2;
      const post = 7 * scale;
      const sign = 42 * scale;
      const inset = 4 * scale;
      ctx.globalAlpha *= dim ? 0.45 : 1;
      // The opening between the posts.
      ctx.fillStyle = right
        ? "rgba(16,185,129,0.35)"
        : hit
          ? "rgba(244,63,94,0.3)"
          : "rgba(14,165,233,0.1)";
      ctx.fillRect(left + post, y - tall + sign, wide - post * 2, tall - sign);
      // Wooden posts.
      ctx.fillStyle = BARK;
      ctx.fillRect(left + inset, y - tall, post, tall);
      ctx.fillRect(left + wide - inset - post, y - tall, post, tall);
      // The sign, drawn like the site's raised buttons.
      const face = right ? EMERALD_500 : hit ? ROSE_500 : "#FFFFFF";
      const lip = right ? EMERALD_600 : hit ? "#E11D48" : SKY_200;
      roundedRect(ctx, left, y - tall, wide, sign, 10 * scale);
      ctx.fillStyle = lip;
      ctx.fill();
      roundedRect(ctx, left, y - tall, wide, sign - 4 * scale, 10 * scale);
      ctx.fillStyle = face;
      ctx.fill();
      ctx.lineWidth = 2 * scale;
      ctx.strokeStyle = right || hit ? face : SKY_200;
      ctx.stroke();
      if (scale > 0.3) {
        ctx.fillStyle = right || hit ? "#FFFFFF" : SKY_700;
        ctx.font = `800 ${Math.round(20 * scale)}px ${FONT}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(
          scene.labels[lane] ?? laneLetter(lane),
          left + wide / 2,
          y - tall + (sign - 4 * scale) / 2,
          wide - 18 * scale
        );
      }
      ctx.globalAlpha = depth < 0 ? Math.max(0, 1 + depth * 9) : 1;
    }
    ctx.globalAlpha = 1;
    if (!result) {
      // Fallen logs with a cap of snow.
      for (const barrier of gate.barriers) {
        const away = gate.depth - barrier.at;
        if (barrier.used || away > 1 || away < -0.08) continue;
        const at = place(away);
        const wide = laneWidth * 0.9 * at.scale;
        const tall = 30 * at.scale;
        const left = centre + laneCentre(barrier.lane) * at.scale - wide / 2;
        ctx.fillStyle = "rgba(12,74,110,0.15)";
        ctx.beginPath();
        ctx.ellipse(
          left + wide / 2,
          at.y,
          wide / 2,
          6 * at.scale,
          0,
          0,
          Math.PI * 2
        );
        ctx.fill();
        roundedRect(ctx, left, at.y - tall, wide, tall, tall / 2);
        ctx.fillStyle = BARK;
        ctx.fill();
        ctx.strokeStyle = "#78350F";
        ctx.lineWidth = 2 * at.scale;
        for (const ring of [0.3, 0.55, 0.8]) {
          ctx.beginPath();
          ctx.moveTo(left + wide * ring, at.y - tall + 4 * at.scale);
          ctx.lineTo(left + wide * ring - 5 * at.scale, at.y - 4 * at.scale);
          ctx.stroke();
        }
        ctx.fillStyle = BARK_LIGHT;
        ctx.beginPath();
        ctx.ellipse(
          left + wide - tall / 2,
          at.y - tall / 2,
          tall / 3,
          tall / 2.4,
          0,
          0,
          Math.PI * 2
        );
        ctx.fill();
        ctx.fillStyle = "#FFFFFF";
        roundedRect(
          ctx,
          left + tall * 0.3,
          at.y - tall - 5 * at.scale,
          wide - tall * 1.1,
          9 * at.scale,
          5 * at.scale
        );
        ctx.fill();
      }
      // Gold stars to collect.
      for (const bit of gate.bits) {
        const away = gate.depth - bit.at;
        if (bit.used || away > 1 || away < -0.08) continue;
        const at = place(away);
        const size = 13 * at.scale;
        const x = centre + laneCentre(bit.lane) * at.scale;
        const middle = at.y - 20 * at.scale;
        ctx.beginPath();
        for (let point = 0; point < 10; point += 1) {
          const radius = point % 2 === 0 ? size : size * 0.45;
          const angle = (point * Math.PI) / 5 - Math.PI / 2;
          const px = x + Math.cos(angle) * radius;
          const py = middle + Math.sin(angle) * radius;
          if (point) ctx.lineTo(px, py);
          else ctx.moveTo(px, py);
        }
        ctx.closePath();
        ctx.fillStyle = AMBER_400;
        ctx.strokeStyle = "#FFFFFF";
        ctx.lineWidth = 2.5 * at.scale;
        ctx.lineJoin = "round";
        ctx.stroke();
        ctx.fill();
      }
    }
  }

  // The sled: runner tracks behind it, then a rounded toboggan seen from behind.
  const pixel = (lane: number) => centre + laneCentre(lane);
  const sledX = pixel(scene.x);
  ctx.strokeStyle = sledColour;
  ctx.lineWidth = 3;
  ctx.globalAlpha = 0.35;
  for (const side of [-14, 14]) {
    ctx.beginPath();
    for (let part = 0; part < 7; part += 1) {
      const x =
        pixel(
          scene.trail[Math.max(0, scene.trail.length - 1 - part * 3)] ?? scene.x
        ) + side;
      const y = craftY - 12 + part * 18;
      if (part) ctx.lineTo(x, y);
      else ctx.moveTo(x, y);
    }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = "rgba(12,74,110,0.18)";
  ctx.beginPath();
  ctx.ellipse(sledX, craftY - 8, 40, 9, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.translate(sledX, craftY - 58);
  if (!scene.calm) ctx.rotate(((run.lane - scene.x) * 16 * Math.PI) / 180);
  // Runners.
  ctx.fillStyle = SKY_900;
  roundedRect(ctx, -34, 34, 10, 20, 4);
  ctx.fill();
  roundedRect(ctx, 24, 34, 10, 20, 4);
  ctx.fill();
  // Body with the darker lip the site's buttons have.
  roundedRect(ctx, -34, -6, 68, 50, 14);
  ctx.fillStyle = SKY_900;
  ctx.globalAlpha = 0.35;
  ctx.fill();
  ctx.globalAlpha = 1;
  roundedRect(ctx, -34, -10, 68, 48, 14);
  ctx.fillStyle = sledColour;
  ctx.fill();
  // Curled front and a white stripe.
  roundedRect(ctx, -26, -22, 52, 16, 8);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.9)";
  roundedRect(ctx, -22, 4, 44, 7, 3.5);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.35)";
  roundedRect(ctx, -26, -6, 52, 6, 3);
  ctx.fill();
  ctx.restore();

  const pop = result
    ? result.correct
      ? `+${result.gain}${result.boosted ? " BOOST" : ""}`
      : "MISSED"
    : bump > 0
      ? "-50"
      : gate?.phase === "verifying"
        ? "SAVING"
        : "";
  const popAlpha = result ? (scene.calm ? 1 : fade) : bump > 0 ? bump : 1;
  if (pop) {
    const colour = result?.correct
      ? EMERALD_600
      : pop === "SAVING"
        ? SKY_700
        : ROSE_500;
    if (result && !scene.calm) {
      const spread = (1 - fade) * 95;
      ctx.fillStyle = result.correct ? AMBER_400 : ROSE_500;
      ctx.globalAlpha = fade;
      for (let spark = 0; spark < 8; spark += 1) {
        const angle = (spark * Math.PI) / 4 + 0.4;
        ctx.beginPath();
        ctx.arc(
          sledX + Math.cos(angle) * spread,
          craftY - 50 + Math.sin(angle) * spread,
          4,
          0,
          Math.PI * 2
        );
        ctx.fill();
      }
    }
    ctx.globalAlpha = popAlpha;
    ctx.font = `900 28px ${FONT}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const popY = craftY - 150 - (result ? (1 - fade) * 60 : 0);
    ctx.lineWidth = 6;
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#FFFFFF";
    ctx.strokeText(pop, centre, popY);
    ctx.fillStyle = colour;
    ctx.fillText(pop, centre, popY);
    ctx.globalAlpha = 1;
  }
  if (result) {
    ctx.globalAlpha = fade * fade * 0.25;
    ctx.fillStyle = result.correct ? EMERALD_500 : ROSE_500;
    ctx.fillRect(-20, 0, width + 40, height);
    ctx.globalAlpha = 1;
  }
  const shade = ctx.createRadialGradient(
    centre,
    height * 0.6,
    Math.min(width, height) * 0.4,
    centre,
    height * 0.6,
    Math.max(width, height) * 0.85
  );
  shade.addColorStop(0, "rgba(12,74,110,0)");
  shade.addColorStop(1, "rgba(12,74,110,0.18)");
  ctx.fillStyle = shade;
  ctx.fillRect(-20, 0, width + 40, height);
  ctx.restore();
}

/** The switch on the Practice start card. Off unless the learner turns it on. */
export const TrailDashToggle = () => {
  const settings = useTrailDashSettings();
  return (
    <div className="mx-auto mt-4 flex w-full max-w-md items-center justify-between gap-4 rounded-2xl border-2 border-sky-100 bg-sky-50 p-3 text-left sm:mt-5 sm:p-4">
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5 text-sm font-extrabold text-neutral-800">
          <Zap className="h-4 w-4 text-amber-500" />
          Play as Trail Dash
        </p>
        <p className="mt-1 text-xs font-medium leading-5 text-neutral-600">
          {settings.enabled
            ? "Steer your sled through the sign with the right answer. Your reviews, points and hearts work as usual."
            : "Turn your practice round into a sled run."}
        </p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={settings.enabled}
        aria-label="Play as Trail Dash"
        onClick={() => updateTrailDashSettings({ enabled: !settings.enabled })}
        className="flex min-h-12 w-14 shrink-0 items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2"
      >
        <span
          aria-hidden="true"
          className={cn(
            "flex h-8 w-14 items-center rounded-full p-1 transition-colors",
            settings.enabled ? "bg-sky-600" : "bg-neutral-300"
          )}
        >
          <span
            className={cn(
              "h-6 w-6 rounded-full bg-white shadow-sm transition-transform motion-reduce:transition-none",
              settings.enabled && "translate-x-6"
            )}
          />
        </span>
      </button>
    </div>
  );
};

/** The run's result, shown on the Practice complete screen. */
export const TrailDashSummary = ({
  stats,
  courseId,
  newBest,
}: {
  stats: LaneStats;
  /** The course whose personal best to show; omitted when none is kept. */
  courseId?: string;
  newBest: boolean;
}) => {
  const settings = useTrailDashSettings();
  const best = courseId ? settings.bestByCourse[courseId] : undefined;
  return (
    <div className="relative w-full overflow-hidden rounded-2xl bg-gradient-to-br from-sky-700 via-sky-600 to-teal-500 p-4 text-left text-white">
      <div className="absolute -bottom-16 -right-10 h-40 w-40 rounded-full bg-white/10" />
      <p
        className={cn(
          "text-[11px] font-extrabold uppercase tracking-[0.2em]",
          stats.shields === 0 ? "text-amber-200" : "text-sky-100"
        )}
      >
        {stats.shields === 0
          ? "Trail Dash: wiped out"
          : stats.gates > 0 && stats.cleared === stats.gates
            ? "Trail Dash: perfect run"
            : "Trail Dash: run complete"}
      </p>
      <p className="mt-1 text-4xl font-black tabular-nums">{stats.score}</p>
      <div className="relative mt-3 grid grid-cols-3 gap-2 text-xs font-bold text-sky-50">
        <p>
          <strong className="block text-lg text-white">
            {stats.cleared}/{stats.gates}
          </strong>
          Gates cleared
        </p>
        <p>
          <strong className="block text-lg text-white">
            {stats.bestStreak}
          </strong>
          Best streak
        </p>
        <p>
          <strong className="block text-lg text-white">{stats.bits}</strong>
          Stars grabbed
        </p>
      </div>
      {(newBest || best !== undefined) && (
        <p className="relative mt-3 text-sm font-extrabold text-amber-200">
          {newBest ? "New personal best." : `Personal best: ${best}`}
        </p>
      )}
    </div>
  );
};

type Verdict = { correct: boolean; correctId?: string };

type CardProps = {
  activity: PracticeQuestion;
  label: string;
  pitCorrect?: boolean;
  revealedAudioSrc?: string | null;
  grade: TrailDashGrader;
  runRef: { current: LaneRun };
  sound: boolean;
  sync: () => void;
  onGraded: (optionId: string, grade: TrailDashGrade) => void;
  onNext: () => void;
  onWipeout: () => void;
  onExit: () => void;
  children: ReactNode;
};

/** One card of the run: a gate when it can be, otherwise a pit stop. */
function LaneCard(props: CardProps) {
  const { activity, runRef, sync } = props;
  const [mode, setMode] = useState<
    "starting" | "gate" | "pit" | "crashed" | "wiped" | "error"
  >("starting");
  const [problem, setProblem] = useState("");
  const [verdict, setVerdict] = useState<Verdict>();
  const [lane, setLane] = useState(0);
  const [boosting, setBoosting] = useState(false);
  const [locked, setLocked] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const latest = useRef(props);
  const pitRecorded = useRef(false);
  const graded = useRef<{
    grade?: TrailDashGrade;
    failure?: string;
    optionId: string;
  }>(null);
  const view = useRef({
    x: 0,
    trail: [] as number[],
    stripe: 0,
    resolvedAt: 0,
    correctId: "",
  });

  useEffect(() => {
    latest.current = props;
  });

  useEffect(() => {
    const run = runRef.current;
    if (isGateCard(activity)) {
      startGate(run, {
        id: activity.itemId,
        lanes: activity.options.length,
        textLength: gateTextLength(activity),
      });
      view.current = {
        x: run.lane,
        trail: [],
        stripe: 0,
        resolvedAt: 0,
        correctId: "",
      };
      setLane(run.lane);
      setMode("gate");
      root.current?.focus();
    } else setMode("pit");
    sync();
  }, [activity, runRef, sync]);

  const pitCorrect = props.pitCorrect;
  useEffect(() => {
    if (mode !== "pit" || pitCorrect === undefined || pitRecorded.current)
      return;
    pitRecorded.current = true;
    recordPitStop(runRef.current, pitCorrect);
    sync();
  }, [mode, pitCorrect, runRef, sync]);

  const tone = useCallback((...args: Parameters<typeof playTone>) => {
    if (latest.current.sound) playTone(...args);
  }, []);

  const submit = useCallback(() => {
    const optionId = activity.options[runRef.current.lane].id;
    const pending: NonNullable<typeof graded.current> = { optionId };
    graded.current = pending;
    setLocked(true);
    latest.current
      .grade(activity, optionId)
      .then((result) => {
        pending.grade = result;
      })
      .catch((caught) => {
        pending.failure =
          caught instanceof Error && caught.message
            ? "Could not save this review. Retry, or exit practice."
            : "Unable to save your answer.";
      });
  }, [activity, runRef]);

  const racing = mode === "gate" || mode === "crashed" || mode === "wiped";
  useEffect(() => {
    const element = canvas.current;
    const context = element?.getContext("2d");
    if (!racing || !element || !context) return;
    const calm = prefersReducedMotion();
    const labels = activity.options.map((option, index) =>
      option.text.length <= 10
        ? `${laneLetter(index)} ${option.text}`
        : laneLetter(index)
    );
    let frame = 0;
    let last = 0;
    let advance: ReturnType<typeof setTimeout> | undefined;
    const size = { width: 0, height: 0 };
    const fit = () => {
      const ratio = Math.min(2, window.devicePixelRatio || 1);
      size.width = element.clientWidth;
      size.height = element.clientHeight;
      element.width = Math.round(size.width * ratio);
      element.height = Math.round(size.height * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
    };
    fit();
    const resize = new ResizeObserver(fit);
    resize.observe(element);
    const tick = (now: number) => {
      const elapsed = last ? Math.min(50, now - last) : 16;
      last = now;
      const run = runRef.current;
      const gate = run.gate;
      const scene = view.current;
      if (gate?.phase === "approach") {
        scene.stripe =
          (scene.stripe +
            (elapsed / (gate.seconds * 1000)) * (gate.boost ? 2.6 : 1)) %
          1;
        for (const event of stepRun(run, elapsed)) {
          if (event === "bit")
            tone(1320, 0.07, { volume: 0.04, slideTo: 1760 });
          if (event === "barrier") {
            tone(180, 0.2, { type: "sawtooth", volume: 0.09, slideTo: 70 });
            playHaptic("incorrect");
            setBoosting(false);
          }
          if (event === "commit") submit();
          if (event === "bit" || event === "barrier") sync();
        }
      } else if (gate) stepRun(run, elapsed);
      const pending = graded.current;
      if (gate?.phase === "verifying" && pending?.failure) {
        setProblem(pending.failure);
        setMode("error");
      } else if (gate?.phase === "verifying" && pending?.grade) {
        const result = pending.grade;
        resolveGate(run, result.correct);
        scene.resolvedAt = now;
        scene.correctId =
          result.correctId ?? (result.correct ? pending.optionId : "");
        setVerdict({
          correct: result.correct,
          correctId:
            result.correctId ?? (result.correct ? pending.optionId : undefined),
        });
        setBoosting(false);
        latest.current.onGraded(pending.optionId, result);
        sync();
        if (latest.current.sound) playAnswerSound(result.correct);
        if (result.correct) {
          playHaptic("correct");
          advance = setTimeout(() => latest.current.onNext(), CLEAR_MS);
        } else {
          playHaptic("incorrect");
          setMode(isWipedOut(run) ? "wiped" : "crashed");
        }
      }
      scene.x = calm
        ? run.lane
        : scene.x + (run.lane - scene.x) * (1 - Math.exp(-elapsed / 45));
      scene.trail.push(scene.x);
      if (scene.trail.length > 40) scene.trail.shift();
      drawScene(context, size.width, size.height, {
        run,
        labels,
        x: scene.x,
        trail: scene.trail,
        stripe: scene.stripe,
        now,
        resolvedAt: scene.resolvedAt,
        correctLane: activity.options.findIndex(
          (option) => option.id === scene.correctId
        ),
        calm,
      });
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      clearTimeout(advance);
    };
  }, [activity, racing, runRef, submit, sync, tone]);

  const steerTo = (target: number) => {
    const outcome = steer(runRef.current, target);
    if (outcome === "moved") {
      tone(300 + target * 60, 0.05, { volume: 0.02 });
      setLane(runRef.current.lane);
    } else if (outcome === "boost") startBoost(true);
  };
  const startBoost = (already = false) => {
    if (!already && !boost(runRef.current)) return;
    tone(300, 0.5, { type: "sawtooth", volume: 0.05, slideTo: 1500 });
    setBoosting(true);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (mode !== "gate") return;
    const letter = event.key.length === 1 ? event.key.toUpperCase() : "";
    const picked = letter ? letter.charCodeAt(0) - 65 : -1;
    if (event.key === "ArrowLeft") steerTo(runRef.current.lane - 1);
    else if (event.key === "ArrowRight") steerTo(runRef.current.lane + 1);
    else if (event.key === "ArrowUp") startBoost();
    else if (picked >= 0 && picked < activity.options.length) steerTo(picked);
    else return;
    event.preventDefault();
  };

  if (mode === "starting") return <div className="flex-1" />;

  if (mode === "pit")
    return (
      <main className="flex-1 overflow-y-auto px-4 py-4 sm:px-5 sm:py-6">
        <section className="mx-auto max-w-2xl">
          <p className="mb-3 flex items-center gap-2 rounded-2xl border-2 border-sky-100 bg-sky-50 px-3 py-2 text-xs font-bold text-sky-800">
            <Snowflake className="h-4 w-4 shrink-0 text-sky-600" />
            Rest stop. Answer this one the usual way, then the run continues.
          </p>
          {props.children}
        </section>
      </main>
    );

  const options = activity.options;
  const answer = options.find((option) => option.id === verdict?.correctId);
  const answerLang = activity.answerLanguage === "Tłı̨chǫ" ? "dgr" : "en";
  return (
    <div
      ref={root}
      tabIndex={-1}
      onKeyDown={onKeyDown}
      className="flex min-h-0 flex-1 flex-col outline-none"
    >
      <div className="z-10 max-h-[46%] shrink-0 overflow-y-auto border-b-2 border-sky-100 bg-white px-4 py-3 shadow-sm">
        <div className="mx-auto w-full max-w-xl">
          <p
            className={cn(
              "text-[10px] font-extrabold uppercase tracking-[0.2em] sm:text-xs",
              verdict
                ? verdict.correct
                  ? "text-emerald-600"
                  : "text-rose-600"
                : "text-sky-600"
            )}
            role="status"
          >
            {verdict
              ? verdict.correct
                ? "Correct"
                : `Missed. Answer: ${answer ? laneLetter(options.indexOf(answer)) : "see below"}`
              : locked
                ? "Lane locked"
                : props.label}
          </p>
          <div className="mt-1 flex items-end justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-extrabold text-neutral-600">
                {activity.instruction}
              </p>
              {activity.focusText && (
                <p
                  lang={activity.focusLanguage === "Tłı̨chǫ" ? "dgr" : "en"}
                  className="break-words text-2xl font-extrabold leading-tight text-neutral-800"
                >
                  {activity.focusText}
                </p>
              )}
            </div>
            {activity.focusText &&
              (activity.promptAudioSrc ?? props.revealedAudioSrc) &&
              (!activity.revealAudioAfterAnswer || verdict) && (
                <AudioButton
                  src={activity.promptAudioSrc ?? props.revealedAudioSrc}
                  compact
                  className="shrink-0"
                />
              )}
          </div>
          <div className="mt-2.5 grid gap-1.5">
            {options.map((option, index) => {
              const here = index === lane;
              const right = verdict && option.id === verdict.correctId;
              const wrong = verdict && !verdict.correct && here;
              return (
                <button
                  type="button"
                  key={option.id}
                  disabled={locked}
                  aria-pressed={here}
                  onClick={() => steerTo(index)}
                  className={cn(
                    "flex min-h-11 items-center gap-2.5 rounded-2xl border-2 border-b-4 px-2.5 py-1.5 text-left text-sm font-bold leading-snug text-neutral-700 transition-colors",
                    wrong
                      ? "border-rose-500 bg-rose-50 text-rose-700"
                      : right
                        ? "border-emerald-500 bg-emerald-50 text-emerald-700"
                        : here && !verdict
                          ? "border-sky-400 bg-sky-50 text-sky-700"
                          : "border-neutral-200 bg-white"
                  )}
                >
                  <span
                    className={cn(
                      "flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border-2 text-xs font-black",
                      here && !verdict
                        ? "border-sky-400 bg-sky-500 text-white"
                        : "border-neutral-200 text-neutral-400"
                    )}
                  >
                    {laneLetter(index)}
                  </span>
                  <span
                    lang={answerLang}
                    className="min-w-0 flex-1 break-words"
                  >
                    {option.text}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="relative min-h-[220px] flex-1">
        <canvas
          ref={canvas}
          aria-hidden="true"
          className="absolute inset-0 h-full w-full touch-none"
          onPointerDown={(event) => {
            const box = event.currentTarget.getBoundingClientRect();
            const half = Math.min(box.width * 0.4, 170);
            const across =
              (event.clientX - box.left - (box.width / 2 - half)) / (half * 2);
            steerTo(
              Math.floor(Math.min(0.999, Math.max(0, across)) * options.length)
            );
          }}
        />
        {mode === "gate" && !locked && (
          <button
            type="button"
            aria-pressed={boosting}
            onClick={() => startBoost()}
            className={cn(
              "absolute bottom-3 right-3 flex min-h-[52px] items-center gap-1.5 rounded-2xl border-2 border-b-4 px-3.5 text-sm font-extrabold uppercase tracking-wide transition-colors",
              boosting
                ? "border-amber-600 bg-amber-400 text-amber-950"
                : "border-amber-300 bg-white/95 text-amber-700"
            )}
          >
            <Zap className="h-4 w-4" />
            {boosting ? "Boosting" : "Boost +50%"}
          </button>
        )}
        {(mode === "crashed" || mode === "wiped") && verdict && (
          <div className="absolute inset-x-3 bottom-3 mx-auto flex max-w-xl gap-3 rounded-3xl border-2 border-rose-200 bg-white p-4 shadow-lg">
            <Image
              src="/characters/tactile/moose-peek.png"
              alt=""
              width={72}
              height={72}
              className="hidden h-16 w-16 shrink-0 self-end object-contain sm:block"
            />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-rose-600">
                {mode === "wiped" ? "Shields gone" : "Wrong sign"}
              </p>
              {answer && (
                <p className="mt-1.5 text-sm font-bold text-neutral-800">
                  Answer: <span lang={answerLang}>{answer.text}</span>
                </p>
              )}
              <p className="mt-1 text-sm leading-relaxed text-neutral-600">
                You’ll see this word again soon.
              </p>
              <Button
                autoFocus
                size="lg"
                variant={mode === "wiped" ? "primary" : "danger"}
                onClick={mode === "wiped" ? props.onWipeout : props.onNext}
                className="mt-3 w-full"
              >
                {mode === "wiped" ? "Finish the round normally" : "Keep going"}
              </Button>
            </div>
          </div>
        )}
        {mode === "error" && (
          <div
            role="alert"
            className="absolute inset-x-3 bottom-3 mx-auto max-w-xl rounded-3xl border-2 border-rose-200 bg-white p-4 shadow-lg"
          >
            <p className="text-sm font-bold text-neutral-800">
              {problem || "Unable to save your answer."}
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <Button
                variant="primary"
                onClick={() => {
                  setProblem("");
                  setMode("gate");
                  submit();
                }}
              >
                Retry
              </Button>
              <Button variant="default" onClick={props.onExit}>
                Exit practice
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * A Practice round played as a sled run. The round, its cards and saving their
 * answers belong to the caller; this draws them and keeps the run's score.
 */
export function TrailDashSession({
  activity,
  cardKey,
  index,
  total,
  label,
  pitCorrect,
  revealedAudioSrc,
  onGraded,
  onNext,
  onExit,
  onWipeout,
  onStats,
  grade,
  children,
}: {
  activity: PracticeQuestion;
  cardKey: string;
  index: number;
  total: number;
  label: string;
  /** Set once a pit-stop card has been answered. */
  pitCorrect?: boolean;
  /** The prompt's audio once the server reveals it after an answer. */
  revealedAudioSrc?: string | null;
  onGraded: (optionId: string, grade: TrailDashGrade) => void;
  onNext: () => void;
  onExit: () => void;
  onWipeout: () => void;
  onStats: (stats: LaneStats) => void;
  grade: TrailDashGrader;
  /** The card as normal Practice shows it, for cards that cannot be gates. */
  children: ReactNode;
}) {
  const settings = useTrailDashSettings();
  const runRef = useRef<LaneRun>(createRun());
  const [hud, setHud] = useState(() => ({
    ...laneStats(createRun()),
    streak: 0,
  }));
  const report = useRef(onStats);
  useEffect(() => {
    report.current = onStats;
  });
  const sync = useCallback(() => {
    const run = runRef.current;
    const stats = laneStats(run);
    setHud({ ...stats, streak: run.streak });
    report.current(stats);
  }, []);
  const multiplier = multiplierFor(hud.streak);

  return (
    <div className="fixed inset-0 z-50 flex flex-col overflow-hidden bg-[#f7fbfe] text-neutral-800">
      <header className="border-b-2 border-sky-100 bg-white">
        <div className="mx-auto flex w-full max-w-xl items-center justify-between gap-2 px-2 py-1.5">
          <button
            type="button"
            aria-label="Exit practice"
            onClick={onExit}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-neutral-500 hover:bg-sky-50 hover:text-sky-700"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <span className="text-lg font-black tabular-nums text-sky-800">
            {hud.score}
          </span>
          <span
            className="flex items-center gap-1"
            role="img"
            aria-label={`Multiplier ${multiplier} of ${MAX_MULTIPLIER}`}
          >
            {Array.from({ length: MAX_MULTIPLIER }, (_, step) => (
              <span
                key={step}
                className={cn(
                  "h-4 w-2 rounded-full",
                  step < multiplier ? "bg-amber-400" : "bg-sky-100"
                )}
              />
            ))}
            <span className="ml-1 text-sm font-black text-amber-600">
              ×{multiplier}
            </span>
          </span>
          <span
            className="flex items-center gap-0.5"
            role="img"
            aria-label={`${hud.shields} of ${MAX_SHIELDS} shields left`}
          >
            {Array.from({ length: MAX_SHIELDS }, (_, shield) => (
              <Shield
                key={shield}
                className={cn(
                  "h-4 w-4",
                  shield < hud.shields
                    ? "fill-sky-500 text-sky-600"
                    : "text-rose-300"
                )}
              />
            ))}
          </span>
          <span className="text-xs font-bold text-neutral-500">
            {index + 1}/{total}
          </span>
          <button
            type="button"
            aria-label={settings.sound ? "Turn sound off" : "Turn sound on"}
            onClick={() => updateTrailDashSettings({ sound: !settings.sound })}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-neutral-500 hover:bg-sky-50 hover:text-sky-700"
          >
            {settings.sound ? (
              <Volume2 className="h-5 w-5" />
            ) : (
              <VolumeX className="h-5 w-5" />
            )}
          </button>
        </div>
        <div className="h-1.5 bg-sky-100">
          <div
            className="h-full bg-sky-500 transition-all"
            style={{ width: `${(index / total) * 100}%` }}
          />
        </div>
      </header>
      <LaneCard
        key={cardKey}
        activity={activity}
        label={label}
        pitCorrect={pitCorrect}
        revealedAudioSrc={revealedAudioSrc}
        grade={grade}
        runRef={runRef}
        sound={settings.sound}
        sync={sync}
        onGraded={onGraded}
        onNext={onNext}
        onWipeout={onWipeout}
        onExit={onExit}
      >
        {children}
      </LaneCard>
    </div>
  );
}
