"use client";

import Image from "next/image";
import { useState } from "react";

import type { ActivityCompanion } from "@/lib/activity-companions";

import { AudioButton } from "./audio-button";

type ActivityPromptProps = {
  eyebrow: string;
  instruction: string;
  focusText: string | null;
  focusLanguage: "Tłı̨chǫ" | "English" | "Audio";
  promptAudioSrc: string | null;
  revealAudioAfterAnswer: boolean;
  translationAfterAnswer?: string | null;
  answered: boolean;
  companion: ActivityCompanion;
  fallbackText: string;
  fallbackLanguage: "Tłı̨chǫ" | "English";
};

export const ActivityPrompt = ({
  eyebrow,
  instruction,
  focusText,
  focusLanguage,
  promptAudioSrc,
  revealAudioAfterAnswer,
  translationAfterAnswer,
  answered,
  companion,
  fallbackText,
  fallbackLanguage,
}: ActivityPromptProps) => {
  const [useText, setUseText] = useState(false);
  return (
    <>
      <p className="eyebrow text-sky-600">{eyebrow}</p>
      <h1 className="mt-1.5 text-lg font-bold leading-snug text-ink-soft sm:mt-2 lg:text-xl">
        {useText
          ? fallbackLanguage === "Tłı̨chǫ"
            ? "Choose the English meaning"
            : "Choose the Tłı̨chǫ translation"
          : instruction}
      </h1>

      <div className="relative mt-3 flex min-h-28 items-center gap-3 overflow-hidden rounded-3xl bg-gradient-to-br from-sky-50 via-white to-teal-50 px-3 py-3 ring-1 ring-sky-100 sm:mt-5 sm:min-h-36 sm:gap-6 sm:px-6 sm:py-4">
        <div className="relative h-16 w-16 shrink-0 self-end sm:h-28 sm:w-28">
          <Image
            src={companion.src}
            alt={companion.alt}
            fill
            sizes="(max-width: 640px) 64px, 112px"
            className="object-contain drop-shadow-md"
          />
        </div>

        <div className="min-w-0 flex-1 text-center">
          {focusText ? (
            <>
              <span className="chip bg-white/80 text-[10px] uppercase tracking-[0.16em] text-sky-700 shadow-sm ring-1 ring-sky-100">
                {focusLanguage}
              </span>
              <p
                lang={focusLanguage === "Tłı̨chǫ" ? "dgr" : "en"}
                className="mt-2 break-words font-display text-[1.75rem] font-extrabold leading-tight tracking-tight text-ink sm:text-4xl lg:text-5xl"
              >
                {focusText}
              </p>
            </>
          ) : (
            <div className="flex flex-col items-center gap-2">
              <AudioButton
                src={promptAudioSrc}
                className="mx-auto"
                onUnavailable={() => setUseText(true)}
              />
              {useText || !promptAudioSrc ? (
                <div role="status">
                  <p className="text-xs text-slate-600">
                    Text alternative · no heart lost for unavailable audio
                  </p>
                  <p
                    lang={fallbackLanguage === "Tłı̨chǫ" ? "dgr" : "en"}
                    className="mt-2 break-words text-2xl font-bold"
                  >
                    {fallbackText}
                  </p>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setUseText(true)}
                  className="min-h-11 rounded-lg px-3 text-sm font-semibold text-sky-800 underline focus-visible:ring-2"
                >
                  Use text instead
                </button>
              )}
              {answered && translationAfterAnswer && (
                <div className="animate-answer-pop rounded-xl bg-white/90 px-3 py-2 text-center shadow-sm">
                  <span className="block text-[10px] font-extrabold uppercase tracking-[0.16em] text-sky-600">
                    English meaning
                  </span>
                  <strong className="mt-0.5 block text-sm text-neutral-800 sm:text-base">
                    {translationAfterAnswer}
                  </strong>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {focusText && (!revealAudioAfterAnswer || answered) && (
        <AudioButton src={promptAudioSrc} className="mt-3 sm:mt-5" />
      )}
    </>
  );
};
