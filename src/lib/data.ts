import "server-only";
import { createClient } from "@/lib/supabase/server";

export interface LessonSummary {
  id: string;
  title: string;
  description: string;
  position: number;
  isPublished: boolean;
  /** Students may read the questions with answers before a quiz. */
  allowStudy: boolean;
  questionCount: number;
}

export async function listLessons(): Promise<LessonSummary[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("list_lessons");
  if (error) throw new Error(`Could not load lessons: ${error.message}`);
  return (data ?? []).map((l) => ({
    id: l.id,
    title: l.title,
    description: l.description,
    position: l.position,
    isPublished: l.is_published,
    allowStudy: l.allow_study,
    questionCount: Number(l.question_count),
  }));
}

export interface AttemptSummary {
  id: string;
  lessonId: string;
  lessonTitle: string;
  status: "in_progress" | "submitted" | "abandoned";
  questionCount: number;
  currentIndex: number;
  answered: number;
  score: number | null;
  startedAt: string;
  updatedAt: string;
  completedAt: string | null;
}

/** The signed-in student's attempts, newest first (RLS limits rows to theirs). */
export async function listMyAttempts(options: { status?: AttemptSummary["status"]; limit?: number } = {}) {
  const supabase = await createClient();
  let query = supabase
    .from("quiz_attempts")
    .select(
      "id, lesson_id, status, question_count, current_index, score, started_at, updated_at, completed_at, lesson:lessons(title)",
    )
    .order("started_at", { ascending: false })
    .limit(options.limit ?? 200);
  if (options.status) query = query.eq("status", options.status);
  const { data, error } = await query;
  if (error) throw new Error(`Could not load your attempts: ${error.message}`);

  // how many questions are answered in unfinished attempts
  const openIds = (data ?? []).filter((a) => a.status === "in_progress").map((a) => a.id);
  const answered = new Map<string, number>();
  if (openIds.length) {
    const { data: counts, error: countError } = await supabase.rpc("attempt_answer_counts", { p_attempt_ids: openIds });
    if (countError) throw new Error(`Could not load your progress: ${countError.message}`);
    for (const c of counts ?? []) answered.set(c.attempt_id, Number(c.answered));
  }

  return (data ?? []).map(
    (a): AttemptSummary => ({
      id: a.id,
      lessonId: a.lesson_id,
      lessonTitle: a.lesson?.title ?? "Lesson",
      status: a.status,
      questionCount: a.question_count,
      currentIndex: a.current_index,
      answered: answered.get(a.id) ?? 0,
      score: a.score,
      startedAt: a.started_at,
      updatedAt: a.updated_at,
      completedAt: a.completed_at,
    }),
  );
}
