import Link from "next/link";

export const Footer = () => {
  return (
    <div className="glass w-full border-t p-5 pb-[calc(1.25rem+var(--safe-bottom))] text-center text-sm text-ink-muted">
      <div className="mx-auto flex max-w-6xl flex-col items-center gap-2 sm:flex-row sm:justify-between">
        <span>
          Private MVP prototype · Content and audio licensing must be confirmed
          before public distribution.
        </span>
        <nav className="flex gap-4 font-semibold">
          <Link href="/about" className="hover:text-sky-700">
            About
          </Link>
          <Link href="/privacy" className="hover:text-sky-700">
            Privacy
          </Link>
        </nav>
      </div>
    </div>
  );
};
