"use client";

import { useMemo, useState } from "react";
import { cx } from "@/components/ui";
import type { ReviewedQuestion } from "@/lib/quiz";

type Filter = "all" | "wrong" | "unanswered" | "correct";

function outcome(q: ReviewedQuestion): Exclude<Filter, "all"> {
  if (!q.selected) return "unanswered";
  return q.selected === q.correct ? "correct" : "wrong";
}

export function ResultsReview({ questions }: { questions: ReviewedQuestion[] }) {
  const counts = useMemo(() => {
    const c = { all: questions.length, wrong: 0, unanswered: 0, correct: 0 };
    for (const q of questions) c[outcome(q)]++;
    return c;
  }, [questions]);
  const [filter, setFilter] = useState<Filter>(counts.wrong + counts.unanswered > 0 ? "wrong" : "all");

  const tabs: { id: Filter; label: string }[] = [
    { id: "wrong", label: "Wrong" },
    { id: "unanswered", label: "Unanswered" },
    { id: "correct", label: "Correct" },
    { id: "all", label: "All" },
  ];
  const visible = questions
    .map((q, i) => ({ q, number: i + 1 }))
    .filter(({ q }) => filter === "all" || outcome(q) === filter);

  return (
    <section aria-labelledby="review-heading">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 id="review-heading" className="text-lg font-bold">
          Review answers
        </h2>
        <div role="group" aria-label="Show questions" className="flex flex-wrap gap-1 rounded-xl bg-surface-2 p-1">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              aria-pressed={filter === t.id}
              onClick={() => setFilter(t.id)}
              className={cx(
                "rounded-lg px-3 py-1.5 text-sm font-semibold",
                filter === t.id ? "bg-surface text-ink shadow-sm" : "text-muted hover:text-ink",
              )}
            >
              {t.label} <span className="font-normal text-muted">({counts[t.id]})</span>
            </button>
          ))}
        </div>
      </div>

      {visible.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-line bg-surface px-6 py-8 text-center text-muted">
          Nothing to show here.
        </p>
      ) : (
        <ol className="space-y-4">
          {visible.map(({ q, number }) => {
            const result = outcome(q);
            return (
              <li key={q.questionId} className="game-review-card rounded-2xl border border-line bg-surface p-5 sm:p-6">
                <div className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-widest">
                  <span className="text-muted">Question {number}</span>
                  <span
                    className={cx(
                      result === "correct" && "text-good",
                      result === "wrong" && "text-bad",
                      result === "unanswered" && "text-warn",
                    )}
                  >
                    · {result === "correct" ? "Correct" : result === "wrong" ? "Wrong" : "Not answered"}
                  </span>
                </div>
                <p className="text-content whitespace-pre-line font-semibold">{q.prompt}</p>
                <ul className="mt-4 space-y-2">
                  {q.choices.map((c) => {
                    const isCorrect = c.key === q.correct;
                    const isMine = c.key === q.selected;
                    return (
                      <li
                        key={c.key}
                        className={cx(
                          "flex items-start gap-3 rounded-xl border px-4 py-3",
                          isCorrect && "border-good/50 bg-good-soft",
                          isMine && !isCorrect && "border-bad/50 bg-bad-soft",
                          !isCorrect && !isMine && "border-line",
                        )}
                      >
                        <span className="mt-0.5 w-5 shrink-0 font-bold">{c.key}</span>
                        <span className="text-content flex-1">{c.text}</span>
                        <span className="shrink-0 text-xs font-bold">
                          {isCorrect && (
                            <span className="text-good">{isMine ? "✓ Your answer is correct" : "✓ Correct answer"}</span>
                          )}
                          {isMine && !isCorrect && <span className="text-bad">✗ Your answer</span>}
                        </span>
                      </li>
                    );
                  })}
                </ul>
                {q.explanation && (
                  <div className="mt-4 rounded-xl bg-surface-2 px-4 py-3 text-sm">
                    <p className="font-semibold">Explanation</p>
                    <p className="text-content mt-1 whitespace-pre-line text-muted">{q.explanation}</p>
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
