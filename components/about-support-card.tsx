import Link from "next/link";
import { ArrowRight, HeartHandshake } from "lucide-react";

export const AboutSupportCard = () => (
  <section className="surface mt-4 p-5">
    <div className="flex items-start gap-4">
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-100 to-teal-100 text-sky-700">
        <HeartHandshake aria-hidden="true" className="h-6 w-6" />
      </span>
      <div className="min-w-0">
        <h2 className="text-lg font-extrabold text-ink">
          Help shape Learn Tłı̨chǫ
        </h2>
        <p className="mt-1 text-sm leading-6 text-ink-soft">
          Help improve this free learning resource through feedback, language
          expertise, or educational partnerships.
        </p>
        <Link
          href="/about"
          className="mt-2 inline-flex min-h-11 items-center gap-2 rounded-lg font-bold text-sky-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600"
        >
          About &amp; support{" "}
          <ArrowRight aria-hidden="true" className="h-4 w-4" />
        </Link>
        <Link
          href="/privacy"
          className="ml-5 inline-flex min-h-11 items-center rounded-lg text-sm font-semibold text-ink-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600"
        >
          Privacy
        </Link>
      </div>
    </div>
  </section>
);
