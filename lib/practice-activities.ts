import { shuffleChoices } from "@/lib/answer-choices";
import {
  getActivityCompanion,
  type ActivityCompanion,
} from "@/lib/activity-companions";

type VocabularyItem = {
  id: string;
  tlicho: string;
  english: string;
  audioSrc: string | null;
};

export type PracticeOption = {
  id: string;
  text: string;
  correct: boolean;
};

export type PracticeActivity = {
  itemId: string;
  instruction: string;
  focusText: string | null;
  focusLanguage: "Tłı̨chǫ" | "English" | "Audio";
  companion: ActivityCompanion;
  promptAudioSrc: string | null;
  revealAudioAfterAnswer: boolean;
  translationAfterAnswer: string | null;
  answerLanguage: "Tłı̨chǫ" | "English";
  fallbackText: string;
  fallbackLanguage: "Tłı̨chǫ" | "English";
  options: PracticeOption[];
};

/** An option as the browser sees it: an opaque id and its text, no answer flag. */
export type PracticeChoice = { id: string; text: string };

/**
 * A Practice card as it is sent to the browser. The server keeps the answer:
 * option ids are signed tokens, and anything shown only after answering (the
 * revealed audio, the English meaning) comes back with the server's verdict.
 */
export type PracticeQuestion = Omit<
  PracticeActivity,
  "options" | "translationAfterAnswer"
> & {
  options: PracticeChoice[];
  showTranslationAfterAnswer: boolean;
};

/** The server's verdict on one Practice answer. */
export type PracticeAnswerResult = {
  correct: boolean;
  correctOptionId: string;
  /** The prompt's audio, for cards that reveal it after answering. */
  revealAudioSrc: string | null;
  /** The English meaning, for cards that show it after answering. */
  translation: string | null;
};

const selectChoices = (
  item: VocabularyItem,
  allItems: VocabularyItem[],
  field: "tlicho" | "english",
  random: () => number
) => {
  const choices = [item];
  const seen = new Set([item[field]]);
  const start = Math.max(
    0,
    allItems.findIndex(({ id }) => id === item.id)
  );

  for (let step = 1; choices.length < 4 && step <= allItems.length; step++) {
    const candidate = allItems[(start + step) % allItems.length];
    if (!seen.has(candidate[field])) {
      seen.add(candidate[field]);
      choices.push(candidate);
    }
  }

  return shuffleChoices(choices, random);
};

export const buildPracticeActivity = (
  item: VocabularyItem,
  allItems: VocabularyItem[],
  sequence: number,
  random = Math.random
): PracticeActivity => {
  const requestedMode = sequence % 4;
  const mode = item.audioSrc ? requestedMode : requestedMode % 2;
  const answerInEnglish = mode === 0 || mode === 2;
  const choices = selectChoices(
    item,
    allItems,
    answerInEnglish ? "english" : "tlicho",
    random
  );

  const instruction =
    mode === 0
      ? "Choose the English meaning"
      : mode === 1
        ? "Choose the Tłı̨chǫ translation"
        : mode === 2
          ? "Listen, then choose the English meaning"
          : "Listen, then choose the Tłı̨chǫ word";

  const focusText = mode === 0 ? item.tlicho : mode === 1 ? item.english : null;
  const focusLanguage =
    mode === 0 ? "Tłı̨chǫ" : mode === 1 ? "English" : "Audio";

  return {
    itemId: item.id,
    answerLanguage: answerInEnglish ? "English" : "Tłı̨chǫ",
    fallbackText: answerInEnglish ? item.tlicho : item.english,
    fallbackLanguage: answerInEnglish ? "Tłı̨chǫ" : "English",
    instruction,
    focusText,
    focusLanguage,
    companion: getActivityCompanion(`${item.id}:${sequence}`),
    promptAudioSrc: item.audioSrc,
    revealAudioAfterAnswer: mode === 1,
    translationAfterAnswer: mode === 3 ? item.english : null,
    options: choices.map((choice) => ({
      id: choice.id,
      text: answerInEnglish ? choice.english : choice.tlicho,
      correct: choice.id === item.id,
    })),
  };
};
