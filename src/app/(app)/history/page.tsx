import type { Metadata } from "next";
import Link from "next/link";
import { LocalDate } from "@/components/local-date";
import { Badge, ButtonLink, Card, EmptyState, PageHeader, ProgressBar } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { listMyAttempts, type AttemptSummary } from "@/lib/data";
import { Stars } from "@/components/game/stars";
import { attemptPoints, formatPoints, starsFor } from "@/lib/game";
import { percent } from "@/lib/quiz";

export const metadata: Metadata = { title: "Progress" };

interface LessonProgress {
  lessonId: string;
  title: string;
  quizzes: number;
  best: number;
  average: number;
  /** last up to 10 scores, oldest first */
  recent: number[];
  questionsAnswered: number;
}

function summarize(attempts: AttemptSummary[]): LessonProgress[] {
  const byLesson = new Map<string, AttemptSummary[]>();
  for (const a of attempts) {
    if (a.status !== "submitted" || a.score === null) continue;
    byLesson.set(a.lessonId, [...(byLesson.get(a.lessonId) ?? []), a]);
  }
  return [...byLesson.entries()]
    .map(([lessonId, list]) => {
      const scores = list.map((a) => percent(a.score!, a.questionCount));
      return {
        lessonId,
        title: list[0].lessonTitle,
        quizzes: list.length,
        best: Math.max(...scores),
        average: Math.round(scores.reduce((s, x) => s + x, 0) / scores.length),
        recent: scores.slice(0, 10).reverse(),
        questionsAnswered: list.reduce((s, a) => s + a.questionCount, 0),
      };
    })
    .sort((a, b) => a.title.localeCompare(b.title));
}

function statusBadge(a: AttemptSummary) {
  if (a.status === "submitted") return <Badge tone="good">Submitted</Badge>;
  if (a.status === "in_progress") return <Badge tone="warn">In progress</Badge>;
  return <Badge tone="neutral">Discarded</Badge>;
}

export default async function HistoryPage() {
  await requireUser("/history");
  const attempts = await listMyAttempts({ limit: 500 });
  const progress = summarize(attempts);
  const submitted = attempts.filter((a) => a.status === "submitted");
  const totalQuestions = submitted.reduce((s, a) => s + a.questionCount, 0);
  const totalCorrect = submitted.reduce((s, a) => s + (a.score ?? 0), 0);
  const totalPoints = submitted.reduce((s, a) => s + attemptPoints(a.score ?? 0, a.questionCount).total, 0);

  if (attempts.length === 0) {
    return (
      <>
        <PageHeader title="Your progress" />
        <EmptyState title="No quizzes yet">
          <p>Finish a quiz and your results will appear here.</p>
          <ButtonLink href="/dashboard" className="mt-4">
            Choose a lesson
          </ButtonLink>
        </EmptyState>
      </>
    );
  }

  return (
    <>
      <PageHeader title="Your progress" description="Scores from every quiz you have submitted." />

      <dl className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="game-hero border-0">
          <dt className="text-sm text-hero-muted">Points earned</dt>
          <dd className="mt-1 text-3xl font-black">⭐ {formatPoints(totalPoints)}</dd>
        </Card>
        <Card>
          <dt className="text-sm text-muted">Quizzes submitted</dt>
          <dd className="mt-1 text-3xl font-black">{submitted.length}</dd>
        </Card>
        <Card>
          <dt className="text-sm text-muted">Questions answered correctly</dt>
          <dd className="mt-1 text-3xl font-black">
            {totalCorrect} <span className="text-base font-semibold text-muted">/ {totalQuestions}</span>
          </dd>
        </Card>
        <Card>
          <dt className="text-sm text-muted">Overall score</dt>
          <dd className="mt-1 text-3xl font-black">{percent(totalCorrect, totalQuestions)}%</dd>
        </Card>
      </dl>

      {progress.length > 0 && (
        <section aria-labelledby="by-lesson" className="mb-10">
          <h2 id="by-lesson" className="mb-3 text-lg font-bold">
            By lesson
          </h2>
          <ul className="grid gap-4 sm:grid-cols-2">
            {progress.map((p) => (
              <li key={p.lessonId}>
                <Card className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <Link href={`/lessons/${p.lessonId}`} className="font-semibold hover:underline">
                      {p.title}
                    </Link>
                    <span className="shrink-0 text-sm text-muted">
                      {p.quizzes} {p.quizzes === 1 ? "quiz" : "quizzes"}
                    </span>
                  </div>
                  <div className="space-y-1">
                    <div className="flex justify-between text-sm">
                      <span className="text-muted">Best score</span>
                      <span className="font-semibold">{p.best}%</span>
                    </div>
                    <ProgressBar value={p.best} max={100} label={`${p.title}: best score`} tone="good" />
                  </div>
                  <div className="space-y-1">
                    <div className="flex justify-between text-sm">
                      <span className="text-muted">Average score</span>
                      <span className="font-semibold">{p.average}%</span>
                    </div>
                    <ProgressBar value={p.average} max={100} label={`${p.title}: average score`} />
                  </div>
                  {p.recent.length > 1 && (
                    <div>
                      <p className="mb-1 text-xs text-muted">Recent scores (oldest → newest)</p>
                      <ol className="flex h-12 items-end gap-1" aria-label="Recent scores">
                        {p.recent.map((score, i) => (
                          <li
                            key={i}
                            className="flex-1 rounded-t bg-brand/70"
                            style={{ height: `${Math.max(score, 4)}%` }}
                            title={`${score}%`}
                          >
                            <span className="sr-only">{score}%</span>
                          </li>
                        ))}
                      </ol>
                    </div>
                  )}
                </Card>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="attempts-heading">
        <h2 id="attempts-heading" className="mb-3 text-lg font-bold">
          All attempts
        </h2>
        <div className="overflow-x-auto rounded-2xl border border-line bg-surface">
          <table className="w-full min-w-[44rem] text-left text-sm">
            <thead className="border-b border-line text-muted">
              <tr>
                <th scope="col" className="px-4 py-3 font-semibold">Lesson</th>
                <th scope="col" className="px-4 py-3 font-semibold">Started</th>
                <th scope="col" className="px-4 py-3 font-semibold">Questions</th>
                <th scope="col" className="px-4 py-3 font-semibold">Score</th>
                <th scope="col" className="px-4 py-3 font-semibold">Points</th>
                <th scope="col" className="px-4 py-3 font-semibold">Status</th>
                <th scope="col" className="px-4 py-3"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {attempts.map((a) => (
                <tr key={a.id} className="border-b border-line last:border-0">
                  <td className="px-4 py-3 font-medium">{a.lessonTitle}</td>
                  <td className="px-4 py-3 text-muted">
                    <LocalDate iso={a.startedAt} />
                  </td>
                  <td className="px-4 py-3">{a.questionCount}</td>
                  <td className="px-4 py-3 font-semibold">
                    {a.status === "submitted" && a.score !== null
                      ? `${a.score}/${a.questionCount} (${percent(a.score, a.questionCount)}%)`
                      : a.status === "in_progress"
                        ? `${a.answered} answered`
                        : "—"}
                  </td>
                  <td className="px-4 py-3 font-bold tabular-nums">
                    {a.status === "submitted" && a.score !== null ? (
                      <span className="inline-flex items-center gap-2">
                        +{formatPoints(attemptPoints(a.score, a.questionCount).total)}
                        <Stars count={starsFor(percent(a.score, a.questionCount))} size="sm" />
                      </span>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="px-4 py-3">{statusBadge(a)}</td>
                  <td className="px-4 py-3 text-right">
                    {a.status === "submitted" && (
                      <Link href={`/quiz/${a.id}/results`} className="font-semibold text-brand hover:underline">
                        Review
                      </Link>
                    )}
                    {a.status === "in_progress" && (
                      <Link href={`/quiz/${a.id}`} className="font-semibold text-brand hover:underline">
                        Resume
                      </Link>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
