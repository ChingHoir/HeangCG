import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DeleteLessonForm, LessonForm } from "@/components/admin/lesson-form";
import { QuestionTable, type QuestionRow } from "@/components/admin/question-table";
import { Alert, ButtonLink, Card, EmptyState, PageHeader, inputClass } from "@/components/ui";
import { requireStaff } from "@/lib/auth";
import { listLessons } from "@/lib/data";
import { parseChoices } from "@/lib/quiz";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Edit lesson" };

const PAGE_SIZE = 50;
const UUID_RE = /^[0-9a-f-]{36}$/i;

export default async function AdminLessonPage({ params, searchParams }: PageProps<"/admin/lessons/[lessonId]">) {
  await requireStaff();
  const [{ lessonId }, sp] = await Promise.all([params, searchParams]);
  if (!UUID_RE.test(lessonId)) notFound();
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 200) : "";
  const page = Math.max(1, Number(sp.page) || 1);

  const supabase = await createClient();
  const { data: lesson } = await supabase
    .from("lessons")
    .select("id, title, description, position, is_published, allow_study")
    .eq("id", lessonId)
    .maybeSingle();
  if (!lesson) notFound();

  let query = supabase
    .from("questions")
    .select("id, prompt, choices, correct_choice, is_active, source_number", { count: "exact" })
    .eq("lesson_id", lessonId)
    .order("source_number", { ascending: true, nullsFirst: false })
    .order("created_at", { ascending: true })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (q) query = query.ilike("prompt", `%${q.replace(/[\\%_]/g, (m) => `\\${m}`)}%`);

  const [{ data: questions, count, error }, lessons] = await Promise.all([query, listLessons()]);
  if (error) throw new Error(error.message);

  const rows: QuestionRow[] = (questions ?? []).map((row) => {
    const choices = parseChoices(row.choices);
    return {
      id: row.id,
      number: row.source_number,
      prompt: row.prompt,
      correctChoice: row.correct_choice,
      correctText: choices.find((c) => c.key === row.correct_choice)?.text ?? "",
      isActive: row.is_active,
    };
  });
  const total = count ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const pageHref = (p: number) => `/admin/lessons/${lessonId}?${new URLSearchParams({ ...(q ? { q } : {}), page: String(p) })}`;

  return (
    <>
      <PageHeader
        title={lesson.title}
        description={`${total} question${total === 1 ? "" : "s"}${q ? ` matching “${q}”` : ""}`}
        back={{ href: "/admin", label: "All lessons" }}
        actions={
          <>
            <ButtonLink href={`/admin/lessons/${lessonId}/questions/new`}>Add question</ButtonLink>
            <ButtonLink href={`/admin/import?lesson=${lessonId}`} variant="secondary">
              Import PDF
            </ButtonLink>
          </>
        }
      />

      {sp.saved && <Alert tone="good" className="mb-4">Question saved.</Alert>}
      {sp.deleted && <Alert tone="good" className="mb-4">Question deleted.</Alert>}
      {sp.hidden && (
        <Alert tone="info" className="mb-4">
          That question was already used in quizzes, so it was hidden instead of deleted.
        </Alert>
      )}
      {sp.imported && (
        <Alert tone="good" className="mb-4">
          Imported {String(sp.imported)} questions
          {sp.skipped && Number(sp.skipped) > 0 ? ` (${String(sp.skipped)} duplicates skipped)` : ""}.{" "}
          {!lesson.is_published && "This lesson is hidden from students until you make it visible below."}
        </Alert>
      )}

      <div className="grid gap-6 xl:grid-cols-[1fr_20rem]">
        <section aria-labelledby="questions-heading" className="min-w-0 space-y-4">
          <h2 id="questions-heading" className="sr-only">
            Questions
          </h2>
          <form role="search" className="flex gap-2" action={`/admin/lessons/${lessonId}`}>
            <label htmlFor="q" className="sr-only">
              Search questions
            </label>
            <input id="q" name="q" type="search" defaultValue={q} placeholder="Search questions…" className={inputClass} />
            <button type="submit" className="rounded-lg border border-line bg-surface px-4 text-sm font-semibold hover:bg-surface-2">
              Search
            </button>
          </form>

          {rows.length === 0 ? (
            <EmptyState title={q ? "No questions match your search." : "No questions yet."}>
              {!q && (
                <>
                  <Link href={`/admin/lessons/${lessonId}/questions/new`} className="font-semibold text-brand hover:underline">
                    Add one
                  </Link>{" "}
                  or{" "}
                  <Link href={`/admin/import?lesson=${lessonId}`} className="font-semibold text-brand hover:underline">
                    import a PDF
                  </Link>
                  .
                </>
              )}
            </EmptyState>
          ) : (
            <QuestionTable
              key={`${page}-${q}`}
              lessonId={lessonId}
              rows={rows}
              otherLessons={lessons.filter((l) => l.id !== lessonId).map((l) => ({ id: l.id, title: l.title }))}
            />
          )}

          {pages > 1 && (
            <nav aria-label="Pages" className="flex items-center justify-between text-sm">
              {page > 1 ? (
                <Link href={pageHref(page - 1)} className="font-semibold text-brand hover:underline">
                  ← Previous
                </Link>
              ) : (
                <span />
              )}
              <span className="text-muted">
                Page {page} of {pages}
              </span>
              {page < pages ? (
                <Link href={pageHref(page + 1)} className="font-semibold text-brand hover:underline">
                  Next →
                </Link>
              ) : (
                <span />
              )}
            </nav>
          )}
        </section>

        <aside className="space-y-6">
          <Card>
            <h2 className="mb-4 font-bold">Lesson settings</h2>
            <LessonForm
              lesson={{
                id: lesson.id,
                title: lesson.title,
                description: lesson.description,
                position: lesson.position,
                isPublished: lesson.is_published,
                allowStudy: lesson.allow_study,
              }}
            />
          </Card>
          <Card>
            <h2 className="mb-2 font-bold">Danger zone</h2>
            <p className="mb-4 text-sm text-muted">Deletes the lesson and its questions. Not possible once students have taken it.</p>
            <DeleteLessonForm id={lesson.id} />
          </Card>
        </aside>
      </div>
    </>
  );
}
