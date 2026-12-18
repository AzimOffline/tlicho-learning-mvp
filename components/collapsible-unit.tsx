"use client";

import { useState, type ReactNode } from "react";
import { Check, ChevronDown } from "lucide-react";

import { cn } from "@/lib/utils";

export const CollapsibleUnit = ({
  title,
  description,
  number,
  completed,
  total,
  current,
  children,
}: {
  title: string;
  description: string;
  number: number;
  completed: number;
  total: number;
  current: boolean;
  children: ReactNode;
}) => {
  const [expanded, setExpanded] = useState(current);
  const done = completed === total;
  const percent = total ? Math.round((completed / total) * 100) : 0;
  return (
    <section
      className={cn(
        "surface overflow-hidden transition-shadow",
        current && "shadow-lift ring-sky-200/70"
      )}
    >
      <h2>
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={`unit-content-${number}`}
          onClick={() => setExpanded(!expanded)}
          className="flex w-full items-center gap-4 p-4 text-left transition-colors hover:bg-slate-50/70 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-sky-300 sm:p-5"
        >
          <span
            className={cn(
              "flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl font-display text-lg font-black shadow-inner-top",
              done
                ? "bg-gradient-to-br from-emerald-400 to-teal-500 text-white"
                : current
                  ? "bg-gradient-to-br from-sky-500 to-teal-500 text-white shadow-glow"
                  : "bg-slate-100 text-slate-500"
            )}
          >
            {done ? <Check aria-hidden="true" className="h-6 w-6" /> : number}
          </span>
          <span className="min-w-0 flex-1">
            <span
              className={cn(
                "eyebrow block",
                current ? "text-sky-700" : "text-slate-500"
              )}
            >
              {done ? "Complete" : current ? "Current unit" : "Upcoming unit"} ·{" "}
              {completed}/{total} lessons
            </span>
            <span className="mt-1 block font-display text-lg font-extrabold text-ink">
              {title}
            </span>
            <span className="mt-0.5 block text-sm font-normal text-ink-soft">
              {description}
            </span>
            <span
              aria-hidden="true"
              className="mt-3 block h-1.5 overflow-hidden rounded-full bg-slate-100"
            >
              <span
                className="block h-full rounded-full bg-gradient-to-r from-sky-400 via-teal-400 to-emerald-400 transition-[width] duration-700"
                style={{ width: `${percent}%` }}
              />
            </span>
          </span>
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100">
            <ChevronDown
              aria-hidden="true"
              className={`h-5 w-5 text-slate-600 transition-transform motion-reduce:transition-none ${expanded ? "rotate-180" : ""}`}
            />
          </span>
        </button>
      </h2>
      <div
        id={`unit-content-${number}`}
        hidden={!expanded}
        className="border-t border-slate-100 bg-gradient-to-b from-sky-50/50 to-transparent"
      >
        {children}
      </div>
    </section>
  );
};
