import "server-only";
import { notFound } from "next/navigation";
import { fetchAll } from "@/lib/fetch-all";
import { parseChoices, type QuizQuestion, type ReviewedQuestion } from "@/lib/quiz";
import { createClient } from "@/lib/supabase/server";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Load one of the signed-in student's attempts, or 404. */
export async function loadAttempt(attemptId: string) {
  if (!UUID_RE.test(attemptId)) notFound();
  const supabase = await createClient();
  const { data: attempt, error } = await supabase
    .from("quiz_attempts")
    .select("id, lesson_id, status, question_count, current_index, score, started_at, completed_at, lesson:lessons(title)")
    .eq("id", attemptId)
    .maybeSingle();
  if (error) throw new Error(`Could not load the quiz: ${error.message}`);
  if (!attempt) notFound();

  // paged: an "all questions" quiz can exceed the API's per-response row cap
  const rows = await fetchAll((from, to) =>
    supabase.rpc("get_attempt_questions", { p_attempt_id: attemptId }).range(from, to),
    attempt.question_count,
  ).catch((e: Error) => {
    throw new Error(`Could not load the questions: ${e.message}`);
  });

  const questions: (QuizQuestion & { correct: string | null; explanation: string | null })[] = rows.map((r) => ({
    questionId: r.question_id,
    order: r.display_order,
    prompt: r.prompt,
    choices: parseChoices(r.choices),
    selected: r.selected_choice,
    correct: r.correct_choice,
    explanation: r.explanation,
  }));

  return { attempt, lessonTitle: attempt.lesson?.title ?? "Lesson", questions };
}

/** Strip answer fields so they can never reach the quiz player. */
export function toQuizQuestions(questions: (QuizQuestion & { correct: string | null })[]): QuizQuestion[] {
  return questions.map(({ questionId, order, prompt, choices, selected }) => ({ questionId, order, prompt, choices, selected }));
}

export function toReviewedQuestions(
  questions: (QuizQuestion & { correct: string | null; explanation: string | null })[],
): ReviewedQuestion[] {
  return questions.map((q) => ({ ...q, correct: q.correct ?? "" }));
}
