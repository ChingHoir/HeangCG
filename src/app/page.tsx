import { Logo } from "@/components/logo";
import { ButtonLink } from "@/components/ui";

const features = [
  { title: "Pick a lesson", text: "Choose a chapter and a quiz of 50, 100 or all of its questions, shuffled every time." },
  { title: "Stop any time", text: "Every answer and your place in the quiz are saved as you go. Come back later on any device." },
  { title: "Learn from mistakes", text: "After you submit, see your score, the correct answers and the explanations." },
  { title: "Watch your progress", text: "Your attempt history shows how your scores improve, lesson by lesson." },
];

export default function Home() {
  return (
    <div className="flex flex-1 flex-col">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between px-5 py-5">
        <Logo />
        <nav aria-label="Account" className="flex gap-2">
          <ButtonLink href="/login" variant="ghost">
            Sign in
          </ButtonLink>
          <ButtonLink href="/signup">Create account</ButtonLink>
        </nav>
      </header>

      <main id="main" className="mx-auto w-full max-w-5xl flex-1 px-5 pb-16 pt-10 sm:pt-16">
        <p className="text-sm font-semibold uppercase tracking-widest text-brand">Study smarter</p>
        <h1 className="mt-3 max-w-3xl text-4xl font-black tracking-tight sm:text-5xl">
          Review every lesson, one quiz at a time.
        </h1>
        <p className="mt-5 max-w-2xl text-lg text-muted">
          Quiz Review turns your course question banks into practice quizzes that remember where you stopped.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <ButtonLink href="/signup" className="px-6 py-3 text-base">
            Get started
          </ButtonLink>
          <ButtonLink href="/login" variant="secondary" className="px-6 py-3 text-base">
            I already have an account
          </ButtonLink>
        </div>

        <ul className="mt-14 grid gap-4 sm:grid-cols-2">
          {features.map((f) => (
            <li key={f.title} className="rounded-2xl border border-line bg-surface p-6">
              <h2 className="font-bold">{f.title}</h2>
              <p className="mt-1.5 text-muted">{f.text}</p>
            </li>
          ))}
        </ul>
      </main>
    </div>
  );
}
