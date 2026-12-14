"use client";

import { useActionState, useId } from "react";
import { SubmitButton } from "@/components/submit-button";
import { Alert, cx } from "@/components/ui";
import { startQuiz, type StartQuizState } from "../actions";

export function StartForm({
  lessonId,
  options,
  replace = false,
}: {
  lessonId: string;
  options: { value: string; label: string; count: number }[];
  replace?: boolean;
}) {
  const [state, action] = useActionState<StartQuizState, FormData>(startQuiz, {});
  const groupId = useId();

  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="lessonId" value={lessonId} />
      <input type="hidden" name="replace" value={String(replace)} />
      <fieldset>
        <legend id={groupId} className="mb-3 font-semibold">
          How many questions?
        </legend>
        <div className="grid gap-3 sm:grid-cols-3">
          {options.map((option, i) => (
            <label
              key={option.value}
              className={cx(
                "flex cursor-pointer items-center gap-3 rounded-xl border-2 border-line bg-surface px-4 py-3 font-medium",
                "has-[:checked]:border-brand has-[:checked]:bg-brand-soft has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand",
              )}
            >
              <input
                type="radio"
                name="length"
                value={option.value}
                defaultChecked={i === 0}
                className="h-4 w-4 accent-[var(--color-brand)]"
              />
              {option.label}
            </label>
          ))}
        </div>
        <p className="mt-2 text-sm text-muted">Questions are picked at random and shuffled for every quiz.</p>
      </fieldset>
      {state.error && <Alert tone="bad">{state.error}</Alert>}
      <SubmitButton variant={replace ? "danger" : "primary"} pendingLabel="Preparing your quiz…">
        {replace ? "Discard and start a new quiz" : "Start quiz"}
      </SubmitButton>
    </form>
  );
}
