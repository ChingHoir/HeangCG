import type { Metadata } from "next";
import Link from "next/link";
import { LeaderboardList, Podium } from "@/components/game/leaderboard";
import { XpBar } from "@/components/game/player-card";
import { ButtonLink, Card, EmptyState, PageHeader, buttonClass, cx, inputClass } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { listLessons } from "@/lib/data";
import { POINTS_PER_CORRECT, formatPoints, levelFor } from "@/lib/game";
import { PERIODS, getLeaderboard, getPlayerStats, type Period } from "@/lib/leaderboard";

export const metadata: Metadata = { title: "Leaderboard" };

export default async function LeaderboardPage({ searchParams }: PageProps<"/leaderboard">) {
  const user = await requireUser("/leaderboard");
  const sp = await searchParams;
  const period: Period = PERIODS.some((p) => p.id === sp.period) ? (sp.period as Period) : "all";
  const lessons = await listLessons();
  const lessonId = typeof sp.lesson === "string" && lessons.some((l) => l.id === sp.lesson) ? sp.lesson : null;
  const [entries, stats] = await Promise.all([getLeaderboard({ period, lessonId, limit: 50 }), getPlayerStats()]);
  const me = entries.find((e) => e.isMe);
  const href = (p: Period) => `/leaderboard?${new URLSearchParams({ period: p, ...(lessonId ? { lesson: lessonId } : {}) })}`;
  const info = levelFor(stats.points);

  return (
    <>
      <PageHeader
        title="🏆 Leaderboard"
        description="Players ranked by points. Every correct answer in a submitted quiz earns points."
      />

      <div className="grid gap-6 lg:grid-cols-[1fr_17rem]">
        <div className="min-w-0">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <div role="group" aria-label="Time period" className="flex gap-1 rounded-xl bg-surface-2 p-1">
              {PERIODS.map((p) => (
                <Link
                  key={p.id}
                  href={href(p.id)}
                  aria-current={p.id === period ? "true" : undefined}
                  className={cx(
                    "rounded-lg px-3 py-1.5 text-sm font-semibold",
                    p.id === period ? "bg-surface text-ink shadow-sm" : "text-muted hover:text-ink",
                  )}
                >
                  {p.label}
                </Link>
              ))}
            </div>
            {lessons.length > 1 && (
              <form action="/leaderboard" className="flex items-center gap-2">
                <input type="hidden" name="period" value={period} />
                <label htmlFor="lesson" className="sr-only">
                  Lesson
                </label>
                <select id="lesson" name="lesson" defaultValue={lessonId ?? ""} key={lessonId ?? "all"} className={cx(inputClass, "w-auto py-1.5")}>
                  <option value="">All lessons</option>
                  {lessons.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.title}
                    </option>
                  ))}
                </select>
                <button type="submit" className={buttonClass("secondary", "py-1.5")}>
                  Show
                </button>
              </form>
            )}
          </div>

          {entries.length === 0 ? (
            <EmptyState title="No scores yet for this period">
              <p>Finish a quiz to be the first on the board.</p>
              <ButtonLink href="/dashboard" className="mt-4">
                Play a quiz
              </ButtonLink>
            </EmptyState>
          ) : (
            <>
              <Podium entries={entries} />
              <LeaderboardList entries={entries} skipPodium={entries.length > 3} />
            </>
          )}
        </div>

        <aside className="space-y-4">
          {user.isStaff ? (
            <Card className="text-sm text-muted">Admins are not ranked. Students see this page with their own position highlighted.</Card>
          ) : (
            <Card className="space-y-3">
              <h2 className="font-bold">Your position</h2>
              {me ? (
                <p className="text-3xl font-black">
                  #{me.rank} <span className="text-base font-semibold text-muted">· {formatPoints(me.points)} pts</span>
                </p>
              ) : (
                <p className="text-sm text-muted">Not on this board yet — submit a quiz{period !== "all" && " in this period"} to join.</p>
              )}
              <p className="text-sm">
                All time: <strong>{formatPoints(stats.points)} pts</strong> · Level {info.level} {info.title}
              </p>
              <XpBar points={stats.points} />
            </Card>
          )}
          <Card className="space-y-2 text-sm">
            <h2 className="font-bold">How to earn points</h2>
            <ul className="space-y-1.5 text-muted">
              <li>
                ✅ <strong className="text-ink">{POINTS_PER_CORRECT}</strong> points per correct answer
              </li>
              <li>
                🔥 <strong className="text-ink">+50</strong> bonus for 90 % or more
              </li>
              <li>
                💎 <strong className="text-ink">+100</strong> bonus for a perfect score
              </li>
              <li className="text-xs">Bonuses apply to quizzes of 10 or more questions.</li>
            </ul>
          </Card>
        </aside>
      </div>
    </>
  );
}
