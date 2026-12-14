import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { StudyBlocked } from "@/components/study/study-blocked";
import { StudyCard } from "@/components/study/study-card";
import { ButtonLink, Card, PageHeader, ProgressBar, buttonClass, cx, inputClass } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { listLessons, listMyAttempts } from "@/lib/data";
import { loadStudyPage, studyAccess } from "@/lib/study";

export const metadata: Metadata = { title: "Study" };

const PAGE_SIZE = 20;

export default async function StudyPage({ params, searchParams }: PageProps<"/lessons/[lessonId]/study">) {
  const [{ lessonId }, sp] = await Promise.all([params, searchParams]);
  const user = await requireUser(`/lessons/${lessonId}/study`);
  const [lessons, attempts] = await Promise.all([listLessons(), listMyAttempts({ status: "in_progress" })]);
  const lesson = lessons.find((l) => l.id === lessonId);
  if (!lesson) notFound();

  const access = studyAccess(user, lesson, attempts);
  const header = (
    <PageHeader
      title={`Study: ${lesson.title}`}
      description="Read each question with its answer, then take the quiz when you feel ready."
      back={{ href: `/lessons/${lesson.id}`, label: "Lesson" }}
      actions={
        access.ok && (
          <>
            <ButtonLink href={`/lessons/${lesson.id}/sheet`} variant="secondary">
              Download study sheet
            </ButtonLink>
            <ButtonLink href={`/lessons/${lesson.id}`}>Take the quiz</ButtonLink>
          </>
        )
      }
    />
  );
  if (!access.ok) {
    return (
      <>
        {header}
        <StudyBlocked access={access} lessonId={lesson.id} />
      </>
    );
  }

  const hide = sp.hide === "1";
  const pages = Math.max(1, Math.ceil(lesson.questionCount / PAGE_SIZE));
  const page = Math.min(pages, Math.max(1, Math.floor(Number(sp.page)) || 1));
  const from = (page - 1) * PAGE_SIZE;
  const questions = await loadStudyPage(lesson.id, from, from + PAGE_SIZE - 1);
  const href = (p: number, h = hide) =>
    `/lessons/${lesson.id}/study?${new URLSearchParams({ page: String(p), ...(h ? { hide: "1" } : {}) })}`;
  const last = from + questions.length;

  return (
    <>
      {header}

      <Card className="mb-6 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm">
            Questions <strong>{from + 1}–{last}</strong> of <strong>{lesson.questionCount}</strong>
          </p>
          <div role="group" aria-label="Answers" className="flex gap-1 rounded-xl bg-surface-2 p-1 text-sm">
            {[
              { label: "Show answers", on: !hide, h: false },
              { label: "Test myself", on: hide, h: true },
            ].map((o) => (
              <Link
                key={o.label}
                href={href(page, o.h)}
                aria-current={o.on ? "true" : undefined}
                className={cx(
                  "rounded-lg px-3 py-1.5 font-semibold",
                  o.on ? "bg-surface text-ink shadow-sm" : "text-muted hover:text-ink",
                )}
              >
                {o.label}
              </Link>
            ))}
          </div>
        </div>
        <ProgressBar value={last} max={lesson.questionCount} label="Questions studied" />
      </Card>

      <ol className="space-y-4">
        {questions.map((q, i) => (
          <StudyCard
            key={q.questionId}
            question={q}
            hideAnswer={hide}
            label={`Question ${from + i + 1} of ${lesson.questionCount}`}
          />
        ))}
      </ol>

      <nav aria-label="Study pages" className="mt-8 flex flex-wrap items-center justify-between gap-3">
        {page > 1 ? (
          <ButtonLink href={href(page - 1)} variant="secondary">
            ← Previous
          </ButtonLink>
        ) : (
          <span />
        )}
        <form action={`/lessons/${lesson.id}/study`} className="flex items-center gap-2 text-sm">
          {hide && <input type="hidden" name="hide" value="1" />}
          <label htmlFor="page">Page</label>
          <input
            id="page"
            name="page"
            type="number"
            min={1}
            max={pages}
            defaultValue={page}
            key={page}
            className={cx(inputClass, "w-20 py-1.5")}
          />
          <span className="text-muted">of {pages}</span>
          <button type="submit" className={buttonClass("ghost", "py-1.5")}>
            Go
          </button>
        </form>
        {page < pages ? <ButtonLink href={href(page + 1)}>Next →</ButtonLink> : <span />}
      </nav>

      {page === pages && (
        <Card className="mt-8 space-y-3 border-brand/40 bg-brand-soft text-center">
          <h2 className="text-lg font-bold">You reached the end — ready for the quiz?</h2>
          <p className="text-sm text-muted">
            The quiz picks questions at random from these {lesson.questionCount}. Answers stay hidden until you submit.
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            <ButtonLink href={`/lessons/${lesson.id}`}>Take the quiz</ButtonLink>
            <ButtonLink href={href(1, true)} variant="secondary">
              Test myself from the start
            </ButtonLink>
          </div>
        </Card>
      )}
    </>
  );
}
