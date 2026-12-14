/**
 * Points, levels and stars (safe for client and server).
 * attemptPoints must match public.attempt_points in
 * supabase/migrations/20261217000000_leaderboard.sql.
 */

export const POINTS_PER_CORRECT = 10;
const BONUS_MIN_QUESTIONS = 10;

export interface PointsBreakdown {
  base: number;
  bonus: number;
  bonusLabel: string | null;
  total: number;
}

export function attemptPoints(score: number, questionCount: number): PointsBreakdown {
  const base = score * POINTS_PER_CORRECT;
  let bonus = 0;
  let bonusLabel: string | null = null;
  if (questionCount >= BONUS_MIN_QUESTIONS && score === questionCount) {
    bonus = 100;
    bonusLabel = "Perfect score";
  } else if (questionCount >= BONUS_MIN_QUESTIONS && score * 10 >= questionCount * 9) {
    bonus = 50;
    bonusLabel = "90 % or more";
  }
  return { base, bonus, bonusLabel, total: base + bonus };
}

/** Points needed to reach `level` (level 1 starts at 0): 0, 100, 300, 600, 1000, … */
export function pointsForLevel(level: number): number {
  return 50 * level * (level - 1);
}

const TITLES: [minLevel: number, title: string][] = [
  [17, "Legend"],
  [12, "Master"],
  [8, "Expert"],
  [5, "Scholar"],
  [3, "Explorer"],
  [1, "Rookie"],
];

export interface LevelInfo {
  level: number;
  title: string;
  /** points at the start of this level */
  floor: number;
  /** points needed for the next level */
  next: number;
  /** 0–1 progress through this level */
  progress: number;
}

export function levelFor(points: number): LevelInfo {
  const p = Math.max(0, Math.floor(points));
  // inverse of pointsForLevel, then corrected for rounding
  let level = Math.max(1, Math.floor((1 + Math.sqrt(1 + (8 * p) / 100)) / 2));
  while (pointsForLevel(level + 1) <= p) level++;
  while (level > 1 && pointsForLevel(level) > p) level--;
  const floor = pointsForLevel(level);
  const next = pointsForLevel(level + 1);
  const title = TITLES.find(([min]) => level >= min)?.[1] ?? "Rookie";
  return { level, title, floor, next, progress: (p - floor) / (next - floor) };
}

/** 0–3 stars for a score percentage. */
export function starsFor(percent: number): 0 | 1 | 2 | 3 {
  if (percent >= 90) return 3;
  if (percent >= 70) return 2;
  if (percent >= 50) return 1;
  return 0;
}

export function formatPoints(points: number): string {
  return new Intl.NumberFormat("en-US").format(points);
}

/** Up to two initials for an avatar. */
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  const chars = parts.length === 1 ? [...parts[0]].slice(0, 2) : [[...parts[0]][0], [...parts.at(-1)!][0]];
  return chars.join("").toUpperCase();
}
