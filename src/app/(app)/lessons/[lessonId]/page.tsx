import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ButtonLink, Card, EmptyState, PageHeader, ProgressBar } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { listLessons, listMyAttempts } from "@/lib/data";
import { lengthOptions, percent } from "@/lib/quiz";
import { studyAccess } from "@/lib/study";
import { StartForm } from "./start-form";

export const metadata: Metadata = { title: "Start a quiz" };

export default async function LessonPage({ params }: PageProps<"/lessons/[lessonId]">) {
  const { lessonId } = await params;
  const user = await requireUser(`/lessons/${lessonId}`);
  const [lessons, attempts] = await Promise.all([listLessons(), listMyAttempts()]);
  const lesson = lessons.find((l) => l.id === lessonId);
  if (!lesson) notFound();

  const mine = attempts.filter((a) => a.lessonId === lesson.id);
  const open = mine.find((a) => a.status === "in_progress");
  const finished = mine.filter((a) => a.status === "submitted" && a.score !== null);
  const options = lengthOptions(lesson.questionCount);
  const study = studyAccess(user, lesson, attempts);

  return (
    <>
      <PageHeader title={lesson.title} description={lesson.description || undefined} back={{ href: "/dashboard", label: "All lessons" }} />

      <div className="grid gap-6 lg:grid-cols-[1fr_18rem]">
        <div className="space-y-6">
          {lesson.questionCount === 0 ? (
            <EmptyState title="This lesson has no questions yet." />
          ) : open ? (
            <>
              <Card className="space-y-3">
                <h2 className="text-lg font-bold">You have an unfinished quiz</h2>
                <p className="text-muted">
                  {open.answered} of {open.questionCount} questions answered. Your answers are saved.
                </p>
                <ProgressBar value={open.answered} max={open.questionCount} label="Answered questions" />
                <ButtonLink href={`/quiz/${open.id}`}>Resume quiz</ButtonLink>
              </Card>
              <Card>
                <h2 className="mb-1 text-lg font-bold">Start over instead</h2>
                <p className="mb-4 text-sm text-muted">Starting a new quiz discards the unfinished one.</p>
                <StartForm lessonId={lesson.id} options={options} replace />
              </Card>
            </>
          ) : (
            <>
              {study.ok && (
                <Card className="space-y-3">
                  <div className="flex items-center gap-2">
                    <span className="grid h-7 w-7 place-items-center rounded-full bg-brand text-sm font-bold text-on-brand">1</span>
                    <h2 className="text-lg font-bold">Study first</h2>
                  </div>
                  <p className="text-sm text-muted">
                    Read all {lesson.questionCount} questions with their answers and explanations, or test yourself with the
                    answers hidden. You can also download them as a PDF to review offline.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <ButtonLink href={`/lessons/${lesson.id}/study`} variant="secondary">
                      Study the answers
                    </ButtonLink>
                    <ButtonLink href={`/lessons/${lesson.id}/sheet`} variant="ghost">
                      Download study sheet
                    </ButtonLink>
                  </div>
                </Card>
              )}
              <Card>
                {study.ok && (
                  <div className="mb-4 flex items-center gap-2">
                    <span className="grid h-7 w-7 place-items-center rounded-full bg-brand text-sm font-bold text-on-brand">2</span>
                    <h2 className="text-lg font-bold">Take the quiz</h2>
                  </div>
                )}
                <StartForm lessonId={lesson.id} options={options} />
              </Card>
            </>
          )}
        </div>

        <aside aria-labelledby="stats-heading">
          <Card className="space-y-2">
            <h2 id="stats-heading" className="font-bold">
              Your results
            </h2>
            {finished.length === 0 ? (
              <p className="text-sm text-muted">No finished quizzes for this lesson yet.</p>
            ) : (
              <dl className="grid grid-cols-2 gap-3 text-sm">
                <div>
                  <dt className="text-muted">Quizzes</dt>
                  <dd className="text-xl font-bold">{finished.length}</dd>
                </div>
                <div>
                  <dt className="text-muted">Best</dt>
                  <dd className="text-xl font-bold">
                    {Math.max(...finished.map((a) => percent(a.score!, a.questionCount)))}%
                  </dd>
                </div>
                <div>
                  <dt className="text-muted">Last</dt>
                  <dd className="text-xl font-bold">{percent(finished[0].score!, finished[0].questionCount)}%</dd>
                </div>
                <div>
                  <dt className="text-muted">Questions</dt>
                  <dd className="text-xl font-bold">{lesson.questionCount}</dd>
                </div>
              </dl>
            )}
            <ButtonLink href="/history" variant="ghost" className="-ml-4">
              See all progress →
            </ButtonLink>
          </Card>
        </aside>
      </div>
    </>
  );
}
