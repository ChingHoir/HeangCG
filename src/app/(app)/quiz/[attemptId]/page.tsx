import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { QuizPlayer } from "@/components/quiz/quiz-player";
import { ButtonLink, EmptyState } from "@/components/ui";
import { loadAttempt, toQuizQuestions } from "@/lib/attempts";
import { requireUser } from "@/lib/auth";

export const metadata: Metadata = { title: "Quiz" };

export default async function QuizPage({ params }: PageProps<"/quiz/[attemptId]">) {
  const { attemptId } = await params;
  await requireUser(`/quiz/${attemptId}`);
  const { attempt, lessonTitle, questions } = await loadAttempt(attemptId);

  if (attempt.status === "submitted") redirect(`/quiz/${attemptId}/results`);
  if (attempt.status === "abandoned") {
    return (
      <EmptyState title="This quiz was discarded.">
        <ButtonLink href={`/lessons/${attempt.lesson_id}`} className="mt-4">
          Start a new quiz
        </ButtonLink>
      </EmptyState>
    );
  }
  if (questions.length === 0) {
    return <EmptyState title="This quiz has no questions." />;
  }

  return (
    <QuizPlayer
      key={attempt.id}
      attemptId={attempt.id}
      lessonTitle={lessonTitle}
      questions={toQuizQuestions(questions)}
      initialIndex={attempt.current_index}
    />
  );
}
