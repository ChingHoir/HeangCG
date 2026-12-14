"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Alert, Button, ProgressBar, cx } from "@/components/ui";
import type { QuizQuestion } from "@/lib/quiz";
import { createClient } from "@/lib/supabase/client";
import { SaveIndicator } from "./save-indicator";
import { useQuizAutosave } from "./use-autosave";

interface Props {
  attemptId: string;
  lessonTitle: string;
  questions: QuizQuestion[];
  initialIndex: number;
}

export function QuizPlayer({ attemptId, lessonTitle, questions, initialIndex }: Props) {
  const router = useRouter();
  const total = questions.length;
  const [index, setIndex] = useState(() => Math.min(Math.max(initialIndex, 0), total - 1));
  const [selected, setSelected] = useState<Record<string, string>>(() =>
    Object.fromEntries(questions.filter((q) => q.selected).map((q) => [q.questionId, q.selected!])),
  );
  const [showMap, setShowMap] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const { status, saveAnswer, savePosition, flush } = useQuizAutosave(attemptId);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const focusOnChange = useRef(false);

  const question = questions[index];
  const answeredCount = useMemo(() => questions.filter((q) => selected[q.questionId]).length, [questions, selected]);
  const unanswered = total - answeredCount;

  const goTo = useCallback(
    (next: number) => {
      const clamped = Math.min(Math.max(next, 0), total - 1);
      if (clamped === index) return;
      focusOnChange.current = true;
      setIndex(clamped);
      savePosition(clamped);
    },
    [index, total, savePosition],
  );

  useEffect(() => {
    if (focusOnChange.current) {
      headingRef.current?.focus();
      focusOnChange.current = false;
    }
  }, [index]);

  const choose = useCallback(
    (key: string) => {
      setSelected((prev) => (prev[question.questionId] === key ? prev : { ...prev, [question.questionId]: key }));
      saveAnswer(question.questionId, key);
    },
    [question.questionId, saveAnswer],
  );

  const nextUnanswered = useMemo(() => {
    for (let step = 1; step <= total; step++) {
      const i = (index + step) % total;
      if (!selected[questions[i].questionId]) return i;
    }
    return null;
  }, [index, questions, selected, total]);

  // Keyboard shortcuts: ←/→ to move, A–F or 1–6 to answer.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || dialogRef.current?.open) return;
      const target = e.target as HTMLElement | null;
      const typing = target?.closest("textarea, select, [contenteditable=true], input:not([type=radio])");
      const onRadio = target instanceof HTMLInputElement && target.type === "radio";
      if (typing || (onRadio && e.key.startsWith("Arrow"))) return;
      if (e.key === "ArrowRight") {
        e.preventDefault();
        goTo(index + 1);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        goTo(index - 1);
      } else {
        const k = e.key.toUpperCase();
        const byLetter = question.choices.find((c) => c.key === k);
        const byNumber = /^[1-6]$/.test(e.key) ? question.choices[Number(e.key) - 1] : undefined;
        const choice = byLetter ?? byNumber;
        if (choice) {
          e.preventDefault();
          choose(choice.key);
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [choose, goTo, index, question.choices]);

  const openSubmit = () => {
    setSubmitError(null);
    dialogRef.current?.showModal();
  };

  const submit = async () => {
    setSubmitting(true);
    setSubmitError(null);
    try {
      await flush();
      const { error } = await createClient().rpc("submit_attempt", { p_attempt_id: attemptId });
      if (error) throw new Error(error.message);
      router.replace(`/quiz/${attemptId}/results`);
      router.refresh();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
      setSubmitting(false);
    }
  };

  const currentChoice = selected[question.questionId];

  return (
    <div className="game-shell space-y-6">
      <div className="game-status space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-muted">{lessonTitle}</p>
            <p className="font-bold">
              Question {index + 1} <span className="font-normal text-muted">of {total}</span>
            </p>
          </div>
          <div className="flex items-center gap-3">
            <SaveIndicator status={status} />
            <Button onClick={openSubmit} disabled={status === "locked"}>
              Submit quiz
            </Button>
          </div>
        </div>
        <ProgressBar value={answeredCount} max={total} label={`${answeredCount} of ${total} questions answered`} />
        <p className="text-sm text-muted">
          {answeredCount} of {total} answered
        </p>
      </div>

      {status === "locked" && (
        <Alert tone="bad">
          This quiz has already been submitted or discarded.{" "}
          <a className="font-semibold underline" href={`/quiz/${attemptId}/results`}>
            See the results
          </a>
          .
        </Alert>
      )}

      <article className="game-card p-5 sm:p-8" aria-labelledby="question-heading">
        <div className="flex items-center justify-between gap-3">
          <p className="game-level">Level {index + 1}</p>
          <span className="game-points">+10 points</span>
        </div>
        <h2
          id="question-heading"
          ref={headingRef}
          tabIndex={-1}
          className="text-content mt-2 whitespace-pre-line text-lg font-semibold sm:text-xl focus:outline-none"
        >
          {question.prompt}
        </h2>

        <fieldset className="mt-6">
          <legend className="sr-only">Choose one answer</legend>
          <div className="grid gap-3">
            {question.choices.map((choice) => {
              const checked = currentChoice === choice.key;
              return (
                <label
                  key={choice.key}
                  className={cx(
                    "answer-card flex cursor-pointer items-start gap-3 rounded-xl border-2 p-4 transition-colors",
                    checked ? "border-brand bg-brand-soft" : "border-line hover:border-brand/50",
                    "has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand",
                  )}
                >
                  <input
                    type="radio"
                    name={`q-${question.questionId}`}
                    value={choice.key}
                    checked={checked}
                    onChange={() => choose(choice.key)}
                    disabled={status === "locked"}
                    className="sr-only"
                  />
                  <span
                    aria-hidden
                    className={cx(
                      "grid h-8 w-8 shrink-0 place-items-center rounded-full text-sm font-bold",
                      checked ? "bg-brand text-on-brand" : "bg-surface-2 text-muted",
                    )}
                  >
                    {choice.key}
                  </span>
                  <span className="text-content pt-0.5">
                    <span className="sr-only">{choice.key}. </span>
                    {choice.text}
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>
      </article>

      <nav aria-label="Question navigation" className="flex flex-wrap items-center justify-between gap-3">
        <Button variant="secondary" onClick={() => goTo(index - 1)} disabled={index === 0}>
          ← Previous
        </Button>
        <div className="flex flex-wrap gap-2">
          {nextUnanswered !== null && nextUnanswered !== index + 1 && (
            <Button variant="ghost" onClick={() => goTo(nextUnanswered)}>
              Next unanswered
            </Button>
          )}
          {index < total - 1 ? (
            <Button onClick={() => goTo(index + 1)}>Next →</Button>
          ) : (
            <Button onClick={openSubmit} disabled={status === "locked"}>
              Finish &amp; submit
            </Button>
          )}
        </div>
      </nav>

      <section aria-labelledby="map-heading" className="game-map rounded-2xl border border-line bg-surface">
        <h2 id="map-heading">
          <button
            type="button"
            onClick={() => setShowMap((v) => !v)}
            aria-expanded={showMap}
            aria-controls="question-map"
            className="flex w-full items-center justify-between px-5 py-4 text-left font-semibold"
          >
            All questions
            <span className="text-sm font-normal text-muted">
              {showMap ? "Hide" : "Show"} · {unanswered} unanswered
            </span>
          </button>
        </h2>
        {showMap && (
          <ol id="question-map" className="flex flex-wrap gap-1.5 border-t border-line p-4">
            {questions.map((q, i) => {
              const answered = Boolean(selected[q.questionId]);
              const current = i === index;
              return (
                <li key={q.questionId}>
                  <button
                    type="button"
                    onClick={() => goTo(i)}
                    aria-current={current ? "step" : undefined}
                    aria-label={`Question ${i + 1}, ${answered ? "answered" : "not answered"}`}
                    className={cx(
                      "h-9 w-9 rounded-lg text-xs font-semibold",
                      current && "ring-2 ring-brand ring-offset-2 ring-offset-surface",
                      answered ? "bg-brand text-on-brand" : "bg-surface-2 text-muted hover:text-ink",
                    )}
                  >
                    {i + 1}
                  </button>
                </li>
              );
            })}
          </ol>
        )}
      </section>

      <p className="text-center text-xs text-muted">
        Tip: use ← → to move between questions and A–{question.choices.at(-1)?.key ?? "D"} to answer. You can leave
        at any time and resume later.
      </p>

      <dialog
        ref={dialogRef}
        aria-labelledby="submit-title"
        className="m-auto w-[min(28rem,calc(100%-2rem))] rounded-2xl border border-line bg-surface p-6 text-ink backdrop:bg-black/50"
        onCancel={(e) => submitting && e.preventDefault()}
      >
        <h2 id="submit-title" className="text-lg font-bold">
          Submit your quiz?
        </h2>
        <p className="mt-2 text-muted">
          You answered {answeredCount} of {total} questions.
          {unanswered > 0 && ` ${unanswered} unanswered ${unanswered === 1 ? "question counts" : "questions count"} as wrong.`}{" "}
          After submitting you can no longer change your answers.
        </p>
        {submitError && (
          <Alert tone="bad" className="mt-4">
            {submitError}
          </Alert>
        )}
        <div className="mt-6 flex flex-wrap justify-end gap-2">
          <Button variant="secondary" onClick={() => dialogRef.current?.close()} disabled={submitting}>
            Keep working
          </Button>
          <Button onClick={submit} disabled={submitting}>
            {submitting ? "Submitting…" : "Submit quiz"}
          </Button>
        </div>
      </dialog>
    </div>
  );
}
