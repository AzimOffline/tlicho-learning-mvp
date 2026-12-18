import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft, ShieldCheck } from "lucide-react";

export const PRIVACY_POLICY_UPDATED = "December 18, 2026";

const Section = ({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) => (
  <section className="surface p-5 sm:p-6">
    <h2 className="text-xl font-extrabold text-ink">{title}</h2>
    <div className="mt-2 space-y-3 leading-7 text-ink-soft">{children}</div>
  </section>
);

export const PrivacyPolicy = ({
  backHref,
  email,
}: {
  backHref: string;
  email?: string;
}) => {
  const contactEmail = email?.trim();
  return (
    <main className="mx-auto max-w-3xl px-5 pb-12 pt-[calc(var(--safe-top)+2rem)] sm:pb-16">
      <Link
        href={backHref}
        className="mb-6 inline-flex min-h-11 items-center gap-2 rounded-full bg-white/80 px-4 text-sm font-semibold text-ink-soft shadow-card ring-1 ring-slate-900/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600"
      >
        <ArrowLeft aria-hidden="true" className="h-4 w-4" /> Back to learning
      </Link>
      <header className="aurora-panel rounded-[2rem] p-6 shadow-glow sm:p-8">
        <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-white/25">
          <ShieldCheck aria-hidden="true" className="h-6 w-6" />
        </span>
        <h1 className="mt-4 text-3xl font-black sm:text-4xl">Privacy Policy</h1>
        <p className="mt-3 leading-7 text-sky-50/90">
          Learn Tłı̨chǫ is a free language-learning resource. We collect as
          little as possible, and we never sell your information or use it for
          advertising.
        </p>
        <p className="chip mt-4 bg-white/15 ring-1 ring-white/20">
          Last updated {PRIVACY_POLICY_UPDATED}
        </p>
      </header>

      <div className="mt-5 space-y-4">
        <Section title="iPhone, iPad and Android app">
          <p>
            The mobile app works without an account and does not collect,
            transmit or share any personal information. Your lesson progress,
            streak, hearts and review schedule are stored only on your device.
            Deleting the app, or choosing “Reset local progress” in Profile,
            removes that data.
          </p>
          <p>
            The app contains no advertising, analytics, or third-party tracking
            code, and it does not access your contacts, location, camera,
            microphone or photos.
          </p>
        </Section>

        <Section title="Website accounts">
          <p>
            If you create an account on the website, sign-in is handled by our
            authentication provider (Clerk), which processes your email address
            and the name and profile image you choose. We store your learning
            progress (completed lessons, points, hearts and review schedule)
            linked to your account so it can sync between sessions.
          </p>
          <p>
            Optional paid features on the website are processed by Stripe. We
            never see or store your full card details.
          </p>
        </Section>

        <Section title="Links and contact">
          <p>
            Some screens link to external dictionary sources or to GitHub. Those
            sites have their own privacy policies. If you email us, we use your
            message only to reply.
          </p>
        </Section>

        <Section title="Children">
          <p>
            The app is suitable for learners of all ages and does not knowingly
            collect personal information from children.
          </p>
        </Section>

        <Section title="Your choices and questions">
          <p>
            To have your website account and its learning progress deleted,
            contact us and we will remove them.
            {contactEmail ? (
              <>
                {" "}
                Contact{" "}
                <a
                  className="font-semibold text-sky-700 underline underline-offset-4"
                  href={`mailto:${contactEmail}`}
                >
                  {contactEmail}
                </a>{" "}
                with any privacy question.
              </>
            ) : null}
          </p>
        </Section>
      </div>
    </main>
  );
};
