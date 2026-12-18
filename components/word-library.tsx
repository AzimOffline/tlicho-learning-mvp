"use client";

import { ChevronDown } from "lucide-react";
import { useMemo, useState } from "react";
import { AudioButton } from "@/components/audio-button";
import { filterWords, type LibraryWord } from "@/lib/word-library";

export const WordLibrary = ({
  vocabulary,
  stickyOffset = "top-0",
  title = "Words",
}: {
  vocabulary: LibraryWord[];
  stickyOffset?: string;
  title?: string;
}) => {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const categories = useMemo(
    () =>
      [
        ...new Set(
          vocabulary.flatMap((word) => (word.category ? [word.category] : []))
        ),
      ].sort(),
    [vocabulary]
  );
  const words = filterWords(vocabulary, query, category);
  return (
    <section aria-labelledby="words-title">
      <p className="eyebrow text-sky-600">Word library</p>
      <h1
        id="words-title"
        className="mt-1 text-3xl font-extrabold text-ink sm:text-4xl"
      >
        {title}
      </h1>
      <p className="mt-2 max-w-2xl text-ink-soft">
        Browse the learning collection, hear pronunciation, and explore
        examples. This is a word library, not a complete dictionary.
      </p>
      <div
        className={`glass sticky z-10 -mx-2 my-4 grid gap-3 rounded-3xl border p-3 shadow-card sm:grid-cols-2 ${stickyOffset}`}
      >
        <label className="text-sm font-semibold text-ink-soft">
          Search Tłı̨chǫ or English
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Word or meaning"
            className="mt-1.5 min-h-12 w-full rounded-2xl border border-slate-200 bg-white px-4 text-base text-ink shadow-sm transition focus-visible:border-sky-400 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-sky-100"
          />
        </label>
        <label className="text-sm font-semibold text-ink-soft">
          Category
          <select
            value={category}
            onChange={(event) => setCategory(event.target.value)}
            className="mt-1.5 min-h-12 w-full rounded-2xl border border-slate-200 bg-white px-4 text-base text-ink shadow-sm transition focus-visible:border-sky-400 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-sky-100"
          >
            <option value="">All categories</option>
            {categories.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p role="status" className="mb-3 px-1 text-sm font-medium text-ink-muted">
        {words.length} of {vocabulary.length} words
      </p>
      {!words.length && (
        <p className="surface p-5 text-ink-soft">
          No matching words. Try a shorter search or choose all categories.
        </p>
      )}
      <ul className="surface divide-y divide-slate-100 overflow-hidden">
        {words.map((word) => (
          <li
            id={"word-" + word.id}
            key={word.id}
            className="flex items-start gap-3 px-4 py-3 transition-colors hover:bg-sky-50/40 sm:px-5"
          >
            <details className="group min-w-0 flex-1">
              <summary className="flex min-h-11 cursor-pointer list-none items-center gap-3 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 [&::-webkit-details-marker]:hidden">
                <span className="min-w-0 flex-1">
                  <h2
                    lang="dgr"
                    className="break-words text-lg font-extrabold text-ink"
                  >
                    {word.tlicho}
                  </h2>
                  <span className="mt-0.5 block text-sm text-ink-soft">
                    {word.english}
                  </span>
                </span>
                <ChevronDown
                  aria-hidden="true"
                  className="h-4 w-4 shrink-0 text-slate-500 transition-transform group-open:rotate-180 motion-reduce:transition-none"
                />
                <span className="sr-only">Examples and details</span>
              </summary>
              <div className="pb-2 pt-3">
                <p className="text-xs font-semibold text-slate-500">
                  {[word.partOfSpeech, word.category]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
                {word.exampleTlicho ? (
                  <div className="mt-3 rounded-2xl bg-gradient-to-br from-sky-50 to-teal-50 p-3 ring-1 ring-sky-100">
                    <p lang="dgr">{word.exampleTlicho}</p>
                    {word.exampleEnglish && (
                      <p className="mt-1 text-sm text-slate-600">
                        {word.exampleEnglish}
                      </p>
                    )}
                  </div>
                ) : (
                  <p className="mt-3 text-sm text-slate-500">
                    No example available for this word yet.
                  </p>
                )}
                {word.sourceUrl?.startsWith("https://") && (
                  <a
                    href={word.sourceUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-2 inline-block rounded py-3 text-sm text-sky-800 underline"
                  >
                    Dictionary source (opens in a new tab)
                  </a>
                )}
              </div>
            </details>
            <AudioButton
              compact
              src={word.audioSrc}
              label={`Hear ${word.tlicho}`}
            />
          </li>
        ))}
      </ul>
    </section>
  );
};
