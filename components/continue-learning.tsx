import type { ReactNode } from "react";
import { ArrowRight, Clock3 } from "lucide-react";

export const ContinueLearning = ({
  title,
  detail,
  minutes,
  children,
}: {
  title: string;
  detail: string;
  minutes?: number;
  children: ReactNode;
}) => (
  <section
    aria-label="Continue learning"
    className="surface relative mb-5 flex animate-fade-up flex-col gap-5 overflow-hidden p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6"
  >
    <div
      aria-hidden="true"
      className="pointer-events-none absolute -right-16 -top-20 h-48 w-48 rounded-full bg-gradient-to-br from-sky-200/60 to-teal-200/40 blur-2xl"
    />
    <div className="relative min-w-0">
      <p className="eyebrow flex items-center gap-2 text-sky-700">
        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-sky-100">
          <ArrowRight aria-hidden="true" className="h-3 w-3" />
        </span>
        Your next step
      </p>
      <h2 className="mt-2.5 text-2xl font-extrabold text-ink sm:text-[1.65rem]">
        {title}
      </h2>
      <p className="mt-1 text-[15px] leading-relaxed text-ink-soft">{detail}</p>
      {minutes && (
        <p className="chip mt-3 bg-slate-100 text-ink-muted">
          <Clock3 aria-hidden="true" className="h-3.5 w-3.5" /> About {minutes}{" "}
          min
        </p>
      )}
    </div>
    <div className="relative shrink-0 [&>a]:w-full [&>button]:w-full">
      {children}
    </div>
  </section>
);
