/** Shared quiz types and helpers (safe for client and server). */

export interface Choice {
  key: string;
  text: string;
}

/** A question as a student sees it during a quiz: no answer data. */
export interface QuizQuestion {
  questionId: string;
  order: number;
  prompt: string;
  choices: Choice[];
  selected: string | null;
}

/** A question after submission. */
export interface ReviewedQuestion extends QuizQuestion {
  correct: string;
  explanation: string | null;
}

/** A question in study mode: answer shown up front. */
export interface StudyQuestion {
  questionId: string;
  /** Number from the source PDF, when known. */
  number: number | null;
  prompt: string;
  choices: Choice[];
  correct: string;
  explanation: string | null;
}

export const QUIZ_LENGTHS: readonly number[] = [50, 100];

export const CHOICE_KEYS = ["A", "B", "C", "D", "E", "F"] as const;

/** Parse the `choices` JSON column defensively. */
export function parseChoices(value: unknown): Choice[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((c): c is { key: unknown; text: unknown } => typeof c === "object" && c !== null)
    .map((c) => ({ key: String(c.key ?? ""), text: String(c.text ?? "") }))
    .filter((c) => c.key.length > 0);
}

export function percent(score: number, total: number): number {
  return total > 0 ? Math.round((score / total) * 100) : 0;
}

/** Quiz length options for a lesson with `available` questions. */
export function lengthOptions(available: number): { value: string; label: string; count: number }[] {
  const options = QUIZ_LENGTHS.filter((n) => n < available).map((n) => ({
    value: String(n),
    label: `${n} questions`,
    count: n,
  }));
  options.push({ value: "all", label: `All questions (${available})`, count: available });
  return options;
}

export function formatDuration(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) return "—";
  const totalMinutes = Math.round(ms / 60000);
  if (totalMinutes < 1) return "under a minute";
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours === 0) return `${minutes} min`;
  return minutes ? `${hours} h ${minutes} min` : `${hours} h`;
}

export function formatDate(iso: string): string {
  return new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));
}
