import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DeleteQuestionForm, QuestionForm } from "@/components/admin/question-form";
import { Card, PageHeader } from "@/components/ui";
import { requireStaff } from "@/lib/auth";
import { listLessons } from "@/lib/data";
import { parseChoices } from "@/lib/quiz";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Edit question" };

export default async function EditQuestionPage({ params }: PageProps<"/admin/questions/[questionId]">) {
  await requireStaff();
  const { questionId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(questionId)) notFound();
  const supabase = await createClient();
  const [{ data: q }, lessons] = await Promise.all([
    supabase
      .from("questions")
      .select("id, lesson_id, prompt, choices, correct_choice, explanation, is_active, source, source_number")
      .eq("id", questionId)
      .maybeSingle(),
    listLessons(),
  ]);
  if (!q) notFound();
  const lesson = lessons.find((l) => l.id === q.lesson_id);

  return (
    <>
      <PageHeader
        title={q.source_number ? `Edit question ${q.source_number}` : "Edit question"}
        description={lesson?.title}
        back={{ href: `/admin/lessons/${q.lesson_id}`, label: lesson?.title ?? "Lesson" }}
      />
      <div className="grid max-w-5xl gap-6 lg:grid-cols-[1fr_16rem]">
        <Card>
          <QuestionForm
            lessons={lessons.map((l) => ({ id: l.id, title: l.title }))}
            lessonId={q.lesson_id}
            question={{
              id: q.id,
              lessonId: q.lesson_id,
              prompt: q.prompt,
              choices: parseChoices(q.choices),
              correctChoice: q.correct_choice,
              explanation: q.explanation,
              isActive: q.is_active,
              source: q.source,
            }}
          />
        </Card>
        <aside>
          <Card>
            <h2 className="mb-2 font-bold">Delete</h2>
            <p className="mb-4 text-sm text-muted">Questions that students have already seen are hidden instead, to keep their history.</p>
            <DeleteQuestionForm id={q.id} lessonId={q.lesson_id} />
          </Card>
        </aside>
      </div>
    </>
  );
}
