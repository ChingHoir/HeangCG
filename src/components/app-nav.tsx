import Link from "next/link";
import { signOut } from "@/app/(auth)/actions";
import { NavLinks } from "@/components/nav-links";
import { getCurrentUser } from "@/lib/auth";
import { formatPoints, levelFor } from "@/lib/game";
import { getPlayerStats } from "@/lib/leaderboard";

export function AppNavFallback() {
  return <div className="ml-auto h-8 w-40 animate-pulse rounded-lg bg-surface-2" aria-hidden />;
}

export async function AppNav() {
  const user = await getCurrentUser();
  if (!user) return null;
  // Points are optional decoration: a failure here must not break navigation.
  const stats = user.isStaff ? null : await getPlayerStats().catch(() => null);
  const links = [
    { href: "/dashboard", label: "Lessons" },
    { href: "/leaderboard", label: "Leaderboard" },
    { href: "/history", label: "Progress" },
    ...(user.isStaff ? [{ href: "/admin", label: "Manage" }] : []),
  ];
  return (
    <>
      <NavLinks links={links} />
      <div className="ml-auto flex items-center gap-3">
        {stats && (
          <Link
            href="/leaderboard"
            className="flex items-center gap-2 rounded-full border border-line bg-surface px-2 py-1 text-xs font-bold hover:border-brand"
            title={`Level ${levelFor(stats.points).level} · ${stats.rank ? `rank #${stats.rank}` : "unranked"}`}
          >
            <span className="game-level !px-2 !py-0.5">Lv {levelFor(stats.points).level}</span>
            <span className="tabular-nums">
              <span aria-hidden>⭐</span> {formatPoints(stats.points)}
              <span className="sr-only"> points</span>
            </span>
            {stats.rank && <span className="hidden text-muted sm:inline">#{stats.rank}</span>}
          </Link>
        )}
        <span className="hidden text-sm text-muted sm:inline" title={user.email ?? undefined}>
          {user.fullName || user.email}
        </span>
        <form action={signOut}>
          <button type="submit" className="rounded-lg px-3 py-1.5 text-sm font-semibold text-muted hover:bg-surface-2 hover:text-ink">
            Sign out
          </button>
        </form>
      </div>
    </>
  );
}
