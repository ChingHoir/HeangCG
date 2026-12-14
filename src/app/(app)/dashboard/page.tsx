import type { Metadata } from "next";
import Link from "next/link";
import { MiniLeaderboard } from "@/components/game/leaderboard";
import { PlayerCard } from "@/components/game/player-card";
import { Stars } from "@/components/game/stars";
import { Alert, Badge, ButtonLink, Card, EmptyState, ProgressBar } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { listLessons, listMyAttempts } from "@/lib/data";
import { starsFor } from "@/lib/game";
import { getLeaderboard, getPlayerStats } from "@/lib/leaderboard";
import { percent } from "@/lib/quiz";

export const metadata: Metadata = { title: "Lessons" };

export default async function DashboardPage({ searchParams }: PageProps<"/dashboard">) {
  const user = await requireUser("/dashboard");
  const [{ error }, lessons, attempts, stats, top] = await Promise.all([
    searchParams,
    listLessons(),
    listMyAttempts(),
    getPlayerStats(),
    getLeaderboard({ period: "week", limit: 5 }),
  ]);

  const open = attempts.filter((a) => a.status === "in_progress");
  const openByLesson = new Map(open.map((a) => [a.lessonId, a]));
  const best = new Map<string, number>();
  for (const a of attempts) {
    if (a.status !== "submitted" || a.score === null) continue;
    best.set(a.lessonId, Math.max(best.get(a.lessonId) ?? 0, percent(a.score, a.questionCount)));
  }
  const displayName = user.fullName || user.email?.split("@")[0] || "Player";

  return (
    <>
      <h1 className="sr-only">Your lessons</h1>
      {error === "forbidden" && (
        <Alert tone="warn" className="mb-6">
          That page is only for administrators.
        </Alert>
      )}

      <div className="mb-10 grid gap-4 lg:grid-cols-[1fr_20rem]">
        <PlayerCard name={displayName} stats={stats} />
        <Card className="flex flex-col">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-bold">🏆 Top players this week</h2>
            <Link href="/leaderboard" className="text-sm font-semibold text-brand hover:underline">
              See all
            </Link>
          </div>
          {top.length === 0 ? (
            <p className="text-sm text-muted">No scores this week yet. Finish a quiz to take first place!</p>
          ) : (
            <MiniLeaderboard entries={top} />
          )}
        </Card>
      </div>

      {open.length > 0 && (
        <section aria-labelledby="continue-heading" className="mb-10">
          <h2 id="continue-heading" className="mb-3 text-lg font-bold">
            ▶ Continue where you left off
          </h2>
          <ul className="grid gap-4 sm:grid-cols-2">
            {open.map((a) => (
              <li key={a.id}>
                <Card className="flex h-full flex-col gap-3 border-warn/40">
                  <div>
                    <p className="font-semibold">{a.lessonTitle}</p>
                    <p className="text-sm text-muted">
                      {a.answered} of {a.questionCount} answered · at question {a.currentIndex + 1}
                    </p>
                  </div>
                  <ProgressBar value={a.answered} max={a.questionCount} label={`${a.lessonTitle}: answered questions`} />
                  <div className="mt-auto">
                    <ButtonLink href={`/quiz/${a.id}`}>Resume quiz</ButtonLink>
                  </div>
                </Card>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="lessons-heading">
        <h2 id="lessons-heading" className="mb-1 text-lg font-bold">
          Choose a stage
        </h2>
        <p className="mb-4 text-sm text-muted">Earn up to 3 stars per lesson: 50 %, 70 % and 90 % on your best quiz.</p>
        {lessons.length === 0 ? (
          <EmptyState title="No lessons yet">
            {user.isStaff ? (
              <>
                Create one or{" "}
                <Link className="font-semibold text-brand hover:underline" href="/admin/import">
                  import questions from a PDF
                </Link>
                .
              </>
            ) : (
              "Your administrator has not published any lessons yet."
            )}
          </EmptyState>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {lessons.map((lesson, i) => {
              const openAttempt = openByLesson.get(lesson.id);
              const bestScore = best.get(lesson.id);
              return (
                <li key={lesson.id}>
                  <div className="stage-card flex h-full flex-col gap-3 p-5">
                    <div className="flex items-start justify-between gap-2">
                      <span className="grid h-11 w-11 place-items-center rounded-2xl bg-brand text-lg font-black text-on-brand shadow">
                        {i + 1}
                      </span>
                      <Stars count={bestScore === undefined ? 0 : starsFor(bestScore)} size="sm" />
                    </div>
                    <div>
                      <h3 className="text-lg font-bold leading-snug">{lesson.title}</h3>
                      {lesson.description && <p className="mt-1 line-clamp-2 text-sm text-muted">{lesson.description}</p>}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone="neutral">{lesson.questionCount} questions</Badge>
                      {bestScore !== undefined && <Badge tone="good">Best {bestScore}%</Badge>}
                      {openAttempt && <Badge tone="warn">In progress</Badge>}
                      {!lesson.isPublished && <Badge tone="bad">Hidden from students</Badge>}
                    </div>
                    <div className="mt-auto flex flex-wrap gap-2 pt-1">
                      {openAttempt ? (
                        <ButtonLink href={`/quiz/${openAttempt.id}`}>Resume</ButtonLink>
                      ) : (
                        <ButtonLink href={`/lessons/${lesson.id}`} aria-disabled={lesson.questionCount === 0}>
                          ▶ Play
                        </ButtonLink>
                      )}
                      {openAttempt ? (
                        <ButtonLink href={`/lessons/${lesson.id}`} variant="secondary">
                          Options
                        </ButtonLink>
                      ) : (
                        (lesson.allowStudy || user.isStaff) &&
                        lesson.questionCount > 0 && (
                          <ButtonLink href={`/lessons/${lesson.id}/study`} variant="secondary">
                            Study
                          </ButtonLink>
                        )
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </>
  );
}
