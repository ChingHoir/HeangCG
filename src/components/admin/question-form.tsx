"use client";

import { useActionState, useState } from "react";
import { deleteQuestion, saveQuestion, type FormState } from "@/app/(app)/admin/actions";
import { SubmitButton } from "@/components/submit-button";
import { Alert, Button, Field, inputClass } from "@/components/ui";
import { CHOICE_KEYS, type Choice } from "@/lib/quiz";

interface QuestionValues {
  id: string;
  lessonId: string;
  prompt: string;
  choices: Choice[];
  correctChoice: string;
  explanation: string | null;
  isActive: boolean;
  source: string | null;
}

let nextChoiceId = 0;
const newId = () => `c${nextChoiceId++}`;

export function QuestionForm({
  lessons,
  lessonId,
  question,
}: {
  lessons: { id: string; title: string }[];
  lessonId: string;
  question?: QuestionValues;
}) {
  const [state, action] = useActionState<FormState, FormData>(saveQuestion, {});
  const fe = state.fieldErrors ?? {};
  const [choices, setChoices] = useState(() =>
    (question?.choices.length ? question.choices.map((c) => c.text) : ["", "", "", ""]).map((text) => ({ id: newId(), text })),
  );
  // Controlled fields: React resets uncontrolled inputs after every action,
  // which would wipe the form when validation fails.
  const [lesson, setLesson] = useState(question?.lessonId ?? lessonId);
  const [prompt, setPrompt] = useState(question?.prompt ?? "");
  const [explanation, setExplanation] = useState(question?.explanation ?? "");
  const [isActive, setIsActive] = useState(question?.isActive ?? true);
  const [correct, setCorrect] = useState(() =>
    question ? Math.max(0, question.choices.findIndex((c) => c.key === question.correctChoice)) : -1,
  );

  const remove = (i: number) => {
    setChoices((cs) => cs.filter((_, j) => j !== i));
    setCorrect((c) => (c === i ? -1 : c > i ? c - 1 : c));
  };

  return (
    <form action={action} className="space-y-5">
      {question && <input type="hidden" name="id" value={question.id} />}
      {state.error && <Alert tone="bad">{state.error}</Alert>}
      {Object.keys(fe).length > 0 && <Alert tone="bad">Please fix the highlighted fields.</Alert>}

      <Field label="Lesson" htmlFor="lessonId" error={fe.lessonId}>
        <select id="lessonId" name="lessonId" value={lesson} onChange={(e) => setLesson(e.target.value)} className={inputClass}>
          {lessons.map((l) => (
            <option key={l.id} value={l.id}>
              {l.title}
            </option>
          ))}
        </select>
      </Field>

      <Field label="Question" htmlFor="prompt" error={fe.prompt}>
        <textarea
          id="prompt"
          name="prompt"
          rows={4}
          required
          maxLength={5000}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          aria-invalid={Boolean(fe.prompt)}
          className={`${inputClass} text-content`}
        />
      </Field>

      <fieldset className="space-y-3">
        <legend className="text-sm font-semibold">Choices — select the correct answer</legend>
        {(fe.choices || fe.correctIndex) && (
          <p className="text-xs font-medium text-bad">{fe.choices ?? fe.correctIndex}</p>
        )}
        {choices.map((choice, i) => (
          <div key={choice.id} className="flex items-start gap-3">
            <label className="mt-2.5 flex items-center gap-2 text-sm font-bold">
              <input
                type="radio"
                name="correctIndex"
                value={i}
                checked={correct === i}
                onChange={() => setCorrect(i)}
                className="h-4 w-4 accent-[var(--color-good)]"
                aria-label={`Choice ${CHOICE_KEYS[i]} is correct`}
              />
              {CHOICE_KEYS[i]}
            </label>
            <textarea
              name="choices"
              rows={1}
              value={choice.text}
              onChange={(e) => setChoices((cs) => cs.map((c, j) => (j === i ? { ...c, text: e.target.value } : c)))}
              aria-label={`Choice ${CHOICE_KEYS[i]}`}
              maxLength={2000}
              className={`${inputClass} text-content`}
            />
            <Button
              type="button"
              variant="ghost"
              onClick={() => remove(i)}
              disabled={choices.length <= 2}
              aria-label={`Remove choice ${CHOICE_KEYS[i]}`}
            >
              ✕
            </Button>
          </div>
        ))}
        {choices.length < CHOICE_KEYS.length && (
          <Button type="button" variant="secondary" onClick={() => setChoices((cs) => [...cs, { id: newId(), text: "" }])}>
            + Add choice
          </Button>
        )}
      </fieldset>

      <Field label="Explanation" htmlFor="explanation" error={fe.explanation} hint="Optional. Shown after the quiz is submitted.">
        <textarea
          id="explanation"
          name="explanation"
          rows={3}
          maxLength={5000}
          value={explanation}
          onChange={(e) => setExplanation(e.target.value)}
          className={`${inputClass} text-content`}
        />
      </Field>

      <label className="flex items-center gap-2 text-sm font-semibold">
        <input
          type="checkbox"
          name="isActive"
          checked={isActive}
          onChange={(e) => setIsActive(e.target.checked)}
          className="h-4 w-4 accent-[var(--color-brand)]"
        />
        Use this question in quizzes
      </label>
      {question?.source && <p className="text-xs text-muted">Source: {question.source}</p>}

      <div className="flex flex-wrap gap-2">
        <SubmitButton pendingLabel="Saving…">{question ? "Save question" : "Add question"}</SubmitButton>
        {!question && (
          <SubmitButton name="next" value="new" variant="secondary" pendingLabel="Saving…">
            Add and create another
          </SubmitButton>
        )}
      </div>
    </form>
  );
}

export function DeleteQuestionForm({ id, lessonId }: { id: string; lessonId: string }) {
  const [state, action] = useActionState<FormState, FormData>(deleteQuestion, {});
  return (
    <form
      action={action}
      onSubmit={(e) => {
        if (!confirm("Delete this question? If students have already seen it, it will be hidden instead.")) e.preventDefault();
      }}
      className="space-y-3"
    >
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="lessonId" value={lessonId} />
      {state.error && <Alert tone="bad">{state.error}</Alert>}
      <SubmitButton variant="danger" pendingLabel="Deleting…">
        Delete question
      </SubmitButton>
    </form>
  );
}
