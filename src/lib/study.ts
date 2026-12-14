import "server-only";
import type { CurrentUser } from "@/lib/auth";
import type { AttemptSummary, LessonSummary } from "@/lib/data";
import { fetchAll } from "@/lib/fetch-all";
import { parseChoices, type StudyQuestion } from "@/lib/quiz";
import { createClient } from "@/lib/supabase/server";

export type StudyAccess =
  | { ok: true }
  | { ok: false; reason: "disabled" }
  | { ok: false; reason: "empty" }
  | { ok: false; reason: "quiz-open"; attemptId: string };

/**
 * Mirrors the checks in get_study_questions so pages can explain a refusal
 * instead of failing. The database still enforces them.
 */
export function studyAccess(user: CurrentUser, lesson: LessonSummary, attempts: AttemptSummary[]): StudyAccess {
  if (user.isStaff) return lesson.questionCount > 0 ? { ok: true } : { ok: false, reason: "empty" };
  if (!lesson.allowStudy) return { ok: false, reason: "disabled" };
  const open = attempts.find((a) => a.lessonId === lesson.id && a.status === "in_progress");
  if (open) return { ok: false, reason: "quiz-open", attemptId: open.id };
  if (lesson.questionCount === 0) return { ok: false, reason: "empty" };
  return { ok: true };
}

type Row = {
  question_id: string;
  source_number: number | null;
  prompt: string;
  choices: unknown;
  correct_choice: string;
  explanation: string | null;
};

function toStudyQuestion(r: Row): StudyQuestion {
  return {
    questionId: r.question_id,
    number: r.source_number,
    prompt: r.prompt,
    choices: parseChoices(r.choices),
    correct: r.correct_choice,
    explanation: r.explanation,
  };
}

/** One page of a lesson's questions with answers (rows `from`..`to`, inclusive). */
export async function loadStudyPage(lessonId: string, from: number, to: number): Promise<StudyQuestion[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_study_questions", { p_lesson_id: lessonId }).range(from, to);
  if (error) throw new Error(`Could not load the study questions: ${error.message}`);
  return (data ?? []).map(toStudyQuestion);
}

/** Every question of a lesson with answers, for the printable sheet. */
export async function loadAllStudyQuestions(lessonId: string, expected?: number): Promise<StudyQuestion[]> {
  const supabase = await createClient();
  const rows = await fetchAll(
    (from, to) => supabase.rpc("get_study_questions", { p_lesson_id: lessonId }).range(from, to),
    expected,
  ).catch((e: Error) => {
    throw new Error(`Could not load the study questions: ${e.message}`);
  });
  return rows.map(toStudyQuestion);
}
