import { cx } from "@/components/ui";
import type { StudyQuestion } from "@/lib/quiz";

/**
 * One question in study mode. With `hideAnswer` the answer sits in a
 * <details> element so students can test themselves (works without JS).
 */
export function StudyCard({ question: q, label, hideAnswer }: { question: StudyQuestion; label: string; hideAnswer: boolean }) {
  const correct = q.choices.find((c) => c.key === q.correct);
  return (
    <li className="game-review-card rounded-2xl border border-line bg-surface p-5 sm:p-6">
      <p className="mb-2 text-xs font-bold uppercase tracking-widest text-muted">{label}</p>
      <p className="text-content whitespace-pre-line font-semibold">{q.prompt}</p>
      <ul className="mt-4 space-y-2">
        {q.choices.map((c) => {
          const isCorrect = !hideAnswer && c.key === q.correct;
          return (
            <li
              key={c.key}
              className={cx(
                "flex items-start gap-3 rounded-xl border px-4 py-3",
                isCorrect ? "border-good/50 bg-good-soft" : "border-line",
              )}
            >
              <span className="mt-0.5 w-5 shrink-0 font-bold">{c.key}</span>
              <span className="text-content flex-1">{c.text}</span>
              {isCorrect && <span className="shrink-0 text-xs font-bold text-good">✓ Correct answer</span>}
            </li>
          );
        })}
      </ul>

      {hideAnswer ? (
        <details className="mt-4 rounded-xl bg-surface-2 px-4 py-3 text-sm">
          <summary className="cursor-pointer font-semibold text-brand">Show answer</summary>
          <p className="text-content mt-2">
            <span className="font-bold text-good">✓ {q.correct}</span>
            {correct && <span> — {correct.text}</span>}
          </p>
          {q.explanation && <p className="text-content mt-2 whitespace-pre-line text-muted">{q.explanation}</p>}
        </details>
      ) : (
        q.explanation && (
          <div className="mt-4 rounded-xl bg-surface-2 px-4 py-3 text-sm">
            <p className="font-semibold">Explanation</p>
            <p className="text-content mt-1 whitespace-pre-line text-muted">{q.explanation}</p>
          </div>
        )
      )}
    </li>
  );
}
