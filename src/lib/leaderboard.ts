import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

export type Period = "week" | "month" | "all";
export const PERIODS: { id: Period; label: string }[] = [
  { id: "week", label: "This week" },
  { id: "month", label: "This month" },
  { id: "all", label: "All time" },
];

export interface LeaderboardEntry {
  rank: number;
  name: string;
  points: number;
  quizzes: number;
  correct: number;
  answered: number;
  bestPercent: number | null;
  isMe: boolean;
}

export async function getLeaderboard(options: { period?: Period; lessonId?: string | null; limit?: number } = {}) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_leaderboard", {
    p_period: options.period ?? "all",
    p_lesson_id: options.lessonId ?? null,
    p_limit: options.limit ?? 50,
  });
  if (error) throw new Error(`Could not load the leaderboard: ${error.message}`);
  return (data ?? []).map(
    (r): LeaderboardEntry => ({
      rank: Number(r.rank),
      name: r.player_name,
      points: Number(r.points),
      quizzes: Number(r.quizzes),
      correct: Number(r.correct),
      answered: Number(r.answered),
      bestPercent: r.best_percent,
      isMe: r.is_me,
    }),
  );
}

export interface PlayerStats {
  points: number;
  quizzes: number;
  correct: number;
  /** null until the player has finished a quiz (admins are never ranked) */
  rank: number | null;
  players: number;
}

/** The signed-in player's all-time totals. Cached per request (header + page). */
export const getPlayerStats = cache(async (): Promise<PlayerStats> => {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_player_stats");
  if (error) throw new Error(`Could not load your points: ${error.message}`);
  const row = data?.[0];
  return {
    points: Number(row?.points ?? 0),
    quizzes: Number(row?.quizzes ?? 0),
    correct: Number(row?.correct ?? 0),
    rank: row?.rank == null ? null : Number(row.rank),
    players: Number(row?.players ?? 0),
  };
});
