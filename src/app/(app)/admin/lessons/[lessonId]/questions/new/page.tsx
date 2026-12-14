import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { QuestionForm } from "@/components/admin/question-form";
import { Alert, Card, PageHeader } from "@/components/ui";
import { requireStaff } from "@/lib/auth";
import { listLessons } from "@/lib/data";

export const metadata: Metadata = { title: "Add question" };

export default async function NewQuestionPage({ params, searchParams }: PageProps<"/admin/lessons/[lessonId]/questions/new">) {
  await requireStaff();
  const [{ lessonId }, sp] = await Promise.all([params, searchParams]);
  const lessons = await listLessons();
  const lesson = lessons.find((l) => l.id === lessonId);
  if (!lesson) notFound();

  return (
    <>
      <PageHeader title="Add question" description={lesson.title} back={{ href: `/admin/lessons/${lessonId}`, label: lesson.title }} />
      {sp.saved && <Alert tone="good" className="mb-4">Question added. Add the next one below.</Alert>}
      <Card className="max-w-3xl">
        <QuestionForm key={String(sp.saved ?? "")} lessons={lessons.map((l) => ({ id: l.id, title: l.title }))} lessonId={lessonId} />
      </Card>
    </>
  );
}
