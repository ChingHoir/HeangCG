import { cx } from "@/components/ui";
import { formatPoints, levelFor } from "@/lib/game";
import type { LeaderboardEntry } from "@/lib/leaderboard";
import { percent } from "@/lib/quiz";
import { Avatar } from "./avatar";

const MEDALS = ["🥇", "🥈", "🥉"];

function accuracy(e: LeaderboardEntry) {
  return percent(e.correct, e.answered);
}

/** Top three on a podium (2nd, 1st, 3rd from left to right). */
export function Podium({ entries }: { entries: LeaderboardEntry[] }) {
  const top = entries.filter((e) => e.rank <= 3).slice(0, 3);
  if (top.length === 0) return null;
  const order = [top[1], top[0], top[2]].filter(Boolean) as LeaderboardEntry[];
  return (
    <ol aria-label="Top three" className="mb-8 grid grid-cols-3 items-end gap-2 sm:gap-4">
      {order.map((e) => {
        const place = top.indexOf(e);
        return (
          <li key={`${e.rank}-${e.name}`} className={cx("flex flex-col items-center text-center", order.length === 1 && "col-start-2")}>
            <span className="text-3xl" aria-hidden>
              {MEDALS[place]}
            </span>
            <Avatar name={e.name} size={place === 0 ? "xl" : "lg"} className={cx("my-2", e.isMe && "ring-4 ring-brand")} />
            <p className="w-full truncate font-bold">
              {e.name}
              {e.isMe && <span className="text-brand"> (you)</span>}
            </p>
            <p className="text-sm font-black tabular-nums text-brand">{formatPoints(e.points)} pts</p>
            <div
              className={cx(
                "podium-step mt-2 grid w-full place-items-center rounded-t-2xl font-black text-white",
                place === 0 && "podium-gold h-28 text-4xl",
                place === 1 && "podium-silver h-20 text-3xl",
                place === 2 && "podium-bronze h-14 text-2xl",
              )}
            >
              <span>
                <span className="sr-only">Rank </span>
                {e.rank}
              </span>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/** Full ranked list. Rows for ranks shown on the podium can be skipped. */
export function LeaderboardList({ entries, skipPodium = false }: { entries: LeaderboardEntry[]; skipPodium?: boolean }) {
  const rows = skipPodium ? entries.filter((e) => e.rank > 3 || e.isMe) : entries;
  if (rows.length === 0) return null;
  return (
    <div className="overflow-x-auto rounded-2xl border border-line bg-surface">
      <table className="w-full min-w-[34rem] text-left text-sm">
        <caption className="sr-only">Leaderboard, ranked by points</caption>
        <thead className="border-b border-line text-muted">
          <tr>
            <th scope="col" className="w-16 px-4 py-3 font-semibold">Rank</th>
            <th scope="col" className="px-4 py-3 font-semibold">Player</th>
            <th scope="col" className="px-4 py-3 text-right font-semibold">Points</th>
            <th scope="col" className="px-4 py-3 text-right font-semibold">Quizzes</th>
            <th scope="col" className="px-4 py-3 text-right font-semibold">Accuracy</th>
            <th scope="col" className="px-4 py-3 text-right font-semibold">Best</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((e, i) => {
            const gap = i > 0 && e.rank > rows[i - 1].rank + 1 && e.isMe;
            const info = levelFor(e.points);
            return (
              <tr
                key={`${e.rank}-${e.name}-${i}`}
                className={cx("border-b border-line last:border-0", e.isMe && "bg-brand-soft", gap && "border-t-4 border-t-line")}
                aria-current={e.isMe ? "true" : undefined}
              >
                <td className="px-4 py-3 text-lg font-black tabular-nums">
                  {e.rank <= 3 ? <span aria-label={`${e.rank}`}>{MEDALS[e.rank - 1]}</span> : `#${e.rank}`}
                </td>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-3">
                    <Avatar name={e.name} size="sm" />
                    <div className="min-w-0">
                      <p className="truncate font-semibold">
                        {e.name}
                        {e.isMe && <span className="font-bold text-brand"> (you)</span>}
                      </p>
                      <p className="text-xs text-muted">
                        Lv {info.level} · {info.title}
                      </p>
                    </div>
                  </div>
                </td>
                <td className="px-4 py-3 text-right text-base font-black tabular-nums">{formatPoints(e.points)}</td>
                <td className="px-4 py-3 text-right tabular-nums">{e.quizzes}</td>
                <td className="px-4 py-3 text-right tabular-nums">{accuracy(e)}%</td>
                <td className="px-4 py-3 text-right tabular-nums">{e.bestPercent ?? 0}%</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** Compact top list for the dashboard. */
export function MiniLeaderboard({ entries }: { entries: LeaderboardEntry[] }) {
  return (
    <ol className="space-y-2">
      {entries.map((e, i) => (
        <li
          key={`${e.rank}-${e.name}-${i}`}
          className={cx("flex items-center gap-3 rounded-xl px-2 py-1.5", e.isMe && "bg-brand-soft")}
          aria-current={e.isMe ? "true" : undefined}
        >
          <span className="w-8 text-center font-black tabular-nums">{e.rank <= 3 ? MEDALS[e.rank - 1] : `#${e.rank}`}</span>
          <Avatar name={e.name} size="sm" />
          <span className="min-w-0 flex-1 truncate font-semibold">
            {e.name}
            {e.isMe && <span className="text-brand"> (you)</span>}
          </span>
          <span className="font-black tabular-nums">{formatPoints(e.points)}</span>
        </li>
      ))}
    </ol>
  );
}
