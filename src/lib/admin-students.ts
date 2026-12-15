import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

export type AdminStudent = {
  id: string;
  email: string;
  name: string;
  joinedAt: string;
  disabled: boolean;
  quizzes: number;
  completed: number;
  bestScore: number | null;
};

export async function listAdminStudents(): Promise<AdminStudent[]> {
  const supabase = createAdminClient();
  const { data: authData, error: authError } = await supabase.auth.admin.listUsers({ page: 1, perPage: 1000 });
  if (authError) throw new Error(`Could not load students: ${authError.message}`);
  const users = authData.users;
  const ids = users.map((u) => u.id);
  if (!ids.length) return [];
  const [{ data: profiles, error: profileError }, { data: attempts, error: attemptError }] = await Promise.all([
    supabase.from("profiles").select("id, full_name, role").in("id", ids),
    supabase.from("quiz_attempts").select("user_id, status, score, question_count").in("user_id", ids),
  ]);
  if (profileError) throw new Error(`Could not load profiles: ${profileError.message}`);
  if (attemptError) throw new Error(`Could not load student progress: ${attemptError.message}`);
  const profileById = new Map((profiles ?? []).map((p) => [p.id, p]));
  const stats = new Map<string, { quizzes: number; completed: number; bestScore: number | null }>();
  for (const attempt of attempts ?? []) {
    const row = stats.get(attempt.user_id) ?? { quizzes: 0, completed: 0, bestScore: null };
    row.quizzes++;
    if (attempt.status === "submitted" && attempt.score !== null) {
      row.completed++;
      const pct = Math.round((attempt.score / attempt.question_count) * 100);
      row.bestScore = Math.max(row.bestScore ?? 0, pct);
    }
    stats.set(attempt.user_id, row);
  }
  return users
    .filter((user) => profileById.get(user.id)?.role !== "admin")
    .map((user) => {
      const profile = profileById.get(user.id);
      const stat = stats.get(user.id) ?? { quizzes: 0, completed: 0, bestScore: null };
      return {
        id: user.id,
        email: user.email ?? "No email",
        name: profile?.full_name || user.email || "Student",
        joinedAt: user.created_at,
        disabled: Boolean(user.banned_until),
        ...stat,
      };
    })
    .sort((a, b) => b.joinedAt.localeCompare(a.joinedAt));
}
