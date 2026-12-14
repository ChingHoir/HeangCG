import Link from "next/link";
import { cx } from "@/components/ui";
import { formatPoints, levelFor } from "@/lib/game";
import type { PlayerStats } from "@/lib/leaderboard";
import { Avatar } from "./avatar";

/** Level badge: "Lv 4". */
export function LevelBadge({ points, className }: { points: number; className?: string }) {
  const { level, title } = levelFor(points);
  return (
    <span className={cx("game-level inline-flex items-center gap-1", className)} title={title}>
      Lv {level}
    </span>
  );
}

/** XP bar towards the next level. */
export function XpBar({ points, className }: { points: number; className?: string }) {
  const info = levelFor(points);
  const pct = Math.round(info.progress * 100);
  return (
    <div className={className}>
      <div
        role="progressbar"
        aria-label={`Level ${info.level} progress`}
        aria-valuemin={info.floor}
        aria-valuemax={info.next}
        aria-valuenow={points}
        className="xp-track h-3 w-full overflow-hidden rounded-full"
      >
        <div className="xp-fill h-full rounded-full" style={{ width: `${Math.max(pct, 3)}%` }} />
      </div>
      <p className="mt-1 flex justify-between text-xs text-muted">
        <span>
          {formatPoints(points - info.floor)} / {formatPoints(info.next - info.floor)} XP
        </span>
        <span>{formatPoints(info.next - points)} to level {info.level + 1}</span>
      </p>
    </div>
  );
}

/** The student's profile card: avatar, level, XP and rank. */
export function PlayerCard({ name, stats, className }: { name: string; stats: PlayerStats; className?: string }) {
  const info = levelFor(stats.points);
  return (
    <section aria-label="Your player card" className={cx("game-hero rounded-3xl p-5 sm:p-6", className)}>
      <div className="flex items-center gap-4">
        <div className="relative">
          <Avatar name={name} size="xl" className="ring-4 ring-white/70" />
          <span className="absolute -bottom-1 -right-1 rounded-full bg-gold px-2 py-0.5 text-xs font-black text-black shadow">
            {info.level}
          </span>
        </div>
        <div className="min-w-0">
          <p className="text-xs font-bold uppercase tracking-widest text-hero-muted">{info.title}</p>
          <p className="truncate text-2xl font-black">{name}</p>
          <p className="text-sm text-hero-muted">Level {info.level}</p>
        </div>
      </div>
      <XpBar points={stats.points} className="mt-5 [&_p]:text-hero-muted" />
      <dl className="mt-5 grid grid-cols-3 gap-2 text-center">
        <div className="rounded-2xl bg-white/15 px-2 py-3">
          <dt className="text-xs text-hero-muted">Points</dt>
          <dd className="text-xl font-black tabular-nums">{formatPoints(stats.points)}</dd>
        </div>
        <Link href="/leaderboard" className="rounded-2xl bg-white/15 px-2 py-3 hover:bg-white/25">
          <dt className="text-xs text-hero-muted">Rank</dt>
          <dd className="text-xl font-black tabular-nums">
            {stats.rank ? `#${stats.rank}` : "—"}
            {stats.rank && <span className="text-xs font-semibold text-hero-muted"> / {stats.players}</span>}
          </dd>
        </Link>
        <div className="rounded-2xl bg-white/15 px-2 py-3">
          <dt className="text-xs text-hero-muted">Quizzes</dt>
          <dd className="text-xl font-black tabular-nums">{stats.quizzes}</dd>
        </div>
      </dl>
    </section>
  );
}
