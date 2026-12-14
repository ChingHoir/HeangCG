import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SheetHeader, SheetQuestion, SheetToolbar } from "@/components/print/sheet";
import { StudyBlocked } from "@/components/study/study-blocked";
import { requireUser } from "@/lib/auth";
import { listLessons, listMyAttempts } from "@/lib/data";
import { loadAllStudyQuestions, studyAccess } from "@/lib/study";

export const metadata: Metadata = { title: "Study sheet" };

/** Printable list of every question in a lesson with its answer. */
export default async function LessonSheetPage({ params }: PageProps<"/lessons/[lessonId]/sheet">) {
  const { lessonId } = await params;
  const user = await requireUser(`/lessons/${lessonId}/sheet`);
  const [lessons, attempts] = await Promise.all([listLessons(), listMyAttempts({ status: "in_progress" })]);
  const lesson = lessons.find((l) => l.id === lessonId);
  if (!lesson) notFound();

  const access = studyAccess(user, lesson, attempts);
  if (!access.ok) {
    return (
      <>
        <SheetToolbar back={{ href: `/lessons/${lesson.id}`, label: lesson.title }} />
        <StudyBlocked access={access} lessonId={lesson.id} />
      </>
    );
  }

  const questions = await loadAllStudyQuestions(lesson.id, lesson.questionCount);

  return (
    <article className="sheet">
      <SheetToolbar back={{ href: `/lessons/${lesson.id}/study`, label: "Back to study" }} />
      <SheetHeader title={lesson.title} subtitle={`Study sheet · ${questions.length} questions with answers`}>
        {lesson.description && <p className="mt-1 text-sm text-muted">{lesson.description}</p>}
      </SheetHeader>
      <ol>
        {questions.map((q, i) => (
          <SheetQuestion
            key={q.questionId}
            number={i + 1}
            prompt={q.prompt}
            choices={q.choices}
            correct={q.correct}
            explanation={q.explanation}
          />
        ))}
      </ol>
      <AnswerKey answers={questions.map((q) => q.correct)} />
    </article>
  );
}

/** Compact grid of answers at the end, handy for quick self-checks. */
function AnswerKey({ answers }: { answers: string[] }) {
  return (
    <section aria-labelledby="key-heading" className="sheet-question mt-8">
      <h2 id="key-heading" className="mb-2 text-lg font-bold">
        Answer key
      </h2>
      <ol className="grid grid-cols-5 gap-x-4 gap-y-0.5 text-sm sm:grid-cols-8 print:grid-cols-10">
        {answers.map((a, i) => (
          <li key={i} className="tabular-nums">
            <span className="text-muted">{i + 1}.</span> <strong>{a}</strong>
          </li>
        ))}
      </ol>
    </section>
  );
}
