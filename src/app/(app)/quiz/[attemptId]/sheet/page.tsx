import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { LocalDate } from "@/components/local-date";
import { SheetHeader, SheetQuestion, SheetToolbar } from "@/components/print/sheet";
import { cx } from "@/components/ui";
import { loadAttempt, toReviewedQuestions } from "@/lib/attempts";
import { requireUser } from "@/lib/auth";
import { percent } from "@/lib/quiz";

export const metadata: Metadata = { title: "Review sheet" };

/** Printable review of a submitted quiz: the student's answers, the right ones and explanations. */
export default async function AttemptSheetPage({ params, searchParams }: PageProps<"/quiz/[attemptId]/sheet">) {
  const [{ attemptId }, sp] = await Promise.all([params, searchParams]);
  await requireUser(`/quiz/${attemptId}/sheet`);
  const { attempt, lessonTitle, questions } = await loadAttempt(attemptId);
  // Answers only exist after submission (the database returns none before).
  if (attempt.status !== "submitted") redirect(`/quiz/${attemptId}`);

  const onlyMistakes = sp.only === "wrong";
  const reviewed = toReviewedQuestions(questions).map((q, i) => ({ ...q, number: i + 1 }));
  const mistakes = reviewed.filter((q) => q.selected !== q.correct);
  const shown = onlyMistakes ? mistakes : reviewed;
  const score = attempt.score ?? 0;
  const tab = (only: boolean, label: string) => (
    <Link
      href={only ? `/quiz/${attemptId}/sheet?only=wrong` : `/quiz/${attemptId}/sheet`}
      aria-current={onlyMistakes === only ? "true" : undefined}
      className={cx(
        "rounded-lg px-3 py-1.5 text-sm font-semibold",
        onlyMistakes === only ? "bg-surface text-ink shadow-sm" : "text-muted hover:text-ink",
      )}
    >
      {label}
    </Link>
  );

  return (
    <article className="sheet">
      <SheetToolbar back={{ href: `/quiz/${attemptId}/results`, label: "Back to results" }}>
        <div role="group" aria-label="Questions to include" className="flex gap-1 rounded-xl bg-surface-2 p-1">
          {tab(true, `Mistakes only (${mistakes.length})`)}
          {tab(false, `All questions (${reviewed.length})`)}
        </div>
      </SheetToolbar>
      <SheetHeader
        title={lessonTitle}
        subtitle={onlyMistakes ? "Review sheet · questions to work on" : "Review sheet · all questions"}
      >
        <p className="mt-2 text-sm">
          Score <strong>{score} / {attempt.question_count}</strong> ({percent(score, attempt.question_count)}%)
          {attempt.completed_at && (
            <>
              {" · "}
              <LocalDate iso={attempt.completed_at} />
            </>
          )}
          <span className="text-muted"> · ✓ correct answer · ✗ your answer</span>
        </p>
      </SheetHeader>

      {shown.length === 0 ? (
        <p className="py-8 text-center text-muted">No mistakes — every answer was correct.</p>
      ) : (
        <ol>
          {shown.map((q) => (
            <SheetQuestion
              key={q.questionId}
              number={q.number}
              prompt={q.prompt}
              choices={q.choices}
              correct={q.correct}
              selected={q.selected}
              explanation={q.explanation}
            />
          ))}
        </ol>
      )}
    </article>
  );
}
