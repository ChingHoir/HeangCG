import Link from "next/link";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LocalDate } from "@/components/local-date";
import { ResultsReview } from "@/components/quiz/results-review";
import { ButtonLink, Card, PageHeader } from "@/components/ui";
import { Stars } from "@/components/game/stars";
import { loadAttempt, toReviewedQuestions } from "@/lib/attempts";
import { requireUser } from "@/lib/auth";
import { attemptPoints, formatPoints, levelFor, starsFor } from "@/lib/game";
import { getPlayerStats } from "@/lib/leaderboard";
import { formatDuration, percent } from "@/lib/quiz";

export const metadata: Metadata = { title: "Results" };

export default async function ResultsPage({ params }: PageProps<"/quiz/[attemptId]/results">) {
  const { attemptId } = await params;
  const user = await requireUser(`/quiz/${attemptId}/results`);
  const [{ attempt, lessonTitle, questions }, stats] = await Promise.all([loadAttempt(attemptId), getPlayerStats()]);
  if (attempt.status !== "submitted") redirect(`/quiz/${attemptId}`);

  const reviewed = toReviewedQuestions(questions);
  const total = attempt.question_count;
  const score = attempt.score ?? 0;
  const answered = reviewed.filter((q) => q.selected).length;
  const pct = percent(score, total);
  const stars = starsFor(pct);
  const earned = attemptPoints(score, total);
  const level = levelFor(stats.points);
  const cheer = ["Keep practising!", "Good start!", "Great job!", "Outstanding!"][stars];
  const duration = attempt.completed_at
    ? new Date(attempt.completed_at).getTime() - new Date(attempt.started_at).getTime()
    : NaN;

  return (
    <>
      <PageHeader
        title="Quiz results"
        description={lessonTitle}
        back={{ href: "/history", label: "Progress" }}
        actions={
          <>
            <ButtonLink href={`/lessons/${attempt.lesson_id}`}>Take another quiz</ButtonLink>
            <ButtonLink href="/dashboard" variant="secondary">
              All lessons
            </ButtonLink>
          </>
        }
      />

      <section aria-label="Quiz complete" className="game-hero mb-6 rounded-3xl p-6 text-center sm:p-8">
        <p className="text-xs font-bold uppercase tracking-widest text-hero-muted">Quiz complete</p>
        <p className="mt-1 text-3xl font-black sm:text-4xl">{cheer}</p>
        <Stars count={stars} size="lg" className="mt-4" />
        <div className="points-rise mt-4 flex flex-wrap items-center justify-center gap-2">
          <span className="rounded-full bg-gold px-4 py-1.5 text-lg font-black text-black shadow">
            +{formatPoints(earned.total)} points
          </span>
          {earned.bonusLabel && (
            <span className="rounded-full bg-white/20 px-3 py-1 text-sm font-bold">
              🔥 {earned.bonusLabel} bonus +{earned.bonus}
            </span>
          )}
        </div>
        <p className="mt-2 text-sm text-hero-muted">
          {score} correct × 10 = {formatPoints(earned.base)}
          {earned.bonus > 0 && ` + ${earned.bonus} bonus`}
        </p>
        {!user.isStaff && (
          <div className="mt-5 flex flex-wrap justify-center gap-2 text-sm">
            <span className="rounded-full bg-white/15 px-3 py-1 font-semibold">
              Level {level.level} · {level.title}
            </span>
            <span className="rounded-full bg-white/15 px-3 py-1 font-semibold">{formatPoints(stats.points)} total points</span>
            {stats.rank && (
              <Link href="/leaderboard" className="rounded-full bg-white/25 px-3 py-1 font-bold hover:bg-white/35">
                🏆 Rank #{stats.rank} of {stats.players} →
              </Link>
            )}
          </div>
        )}
      </section>

      <Card className="mb-8">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-center">
          <div
            className="grid h-28 w-28 shrink-0 place-items-center rounded-full border-8 border-brand-soft"
            style={{
              background: `conic-gradient(var(--color-brand) ${pct * 3.6}deg, transparent 0deg)`,
            }}
            aria-hidden
          >
            <div className="grid h-20 w-20 place-items-center rounded-full bg-surface text-2xl font-black">{pct}%</div>
          </div>
          <div>
            <p className="text-3xl font-black">
              {score} <span className="text-lg font-semibold text-muted">/ {total} correct</span>
            </p>
            <dl className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-sm text-muted">
              <div>
                <dt className="inline">Answered: </dt>
                <dd className="inline font-semibold text-ink">
                  {answered} of {total}
                </dd>
              </div>
              <div>
                <dt className="inline">Wrong: </dt>
                <dd className="inline font-semibold text-ink">{answered - score}</dd>
              </div>
              <div>
                <dt className="inline">Time: </dt>
                <dd className="inline font-semibold text-ink">{formatDuration(duration)}</dd>
              </div>
              {attempt.completed_at && (
                <div>
                  <dt className="inline">Submitted: </dt>
                  <dd className="inline font-semibold text-ink">
                    <LocalDate iso={attempt.completed_at} />
                  </dd>
                </div>
              )}
            </dl>
          </div>
        </div>
      </Card>

      <Card className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-bold">Download review material</h2>
          <p className="text-sm text-muted">A printable PDF with your answers, the correct ones and the explanations.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {answered - score + (total - answered) > 0 && (
            <ButtonLink href={`/quiz/${attemptId}/sheet?only=wrong`}>Mistakes only (PDF)</ButtonLink>
          )}
          <ButtonLink href={`/quiz/${attemptId}/sheet`} variant="secondary">
            All questions (PDF)
          </ButtonLink>
          <ButtonLink href={`/lessons/${attempt.lesson_id}/study`} variant="ghost">
            Study the lesson
          </ButtonLink>
        </div>
      </Card>

      <ResultsReview questions={reviewed} />
    </>
  );
}
