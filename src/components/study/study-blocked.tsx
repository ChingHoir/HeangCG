import { ButtonLink, EmptyState } from "@/components/ui";
import type { StudyAccess } from "@/lib/study";

/** Explains why study mode is not available right now. */
export function StudyBlocked({ access, lessonId }: { access: Exclude<StudyAccess, { ok: true }>; lessonId: string }) {
  if (access.reason === "quiz-open") {
    return (
      <EmptyState title="Finish your quiz first">
        <p>
          You have an unfinished quiz on this lesson, so the answers are locked until you submit it. Study mode opens again
          right after.
        </p>
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <ButtonLink href={`/quiz/${access.attemptId}`}>Resume quiz</ButtonLink>
          <ButtonLink href={`/lessons/${lessonId}`} variant="secondary">
            Quiz options
          </ButtonLink>
        </div>
      </EmptyState>
    );
  }
  if (access.reason === "disabled") {
    return (
      <EmptyState title="Study mode is off for this lesson">
        <p>An administrator has chosen not to show the answers before the quiz.</p>
        <div className="mt-4">
          <ButtonLink href={`/lessons/${lessonId}`}>Take the quiz</ButtonLink>
        </div>
      </EmptyState>
    );
  }
  return <EmptyState title="This lesson has no questions yet." />;
}
