"use client";

import { useActionState, useState } from "react";
import { createLesson, deleteLesson, updateLesson, type FormState } from "@/app/(app)/admin/actions";
import { SubmitButton } from "@/components/submit-button";
import { Alert, Field, inputClass } from "@/components/ui";

interface LessonValues {
  id: string;
  title: string;
  description: string;
  position: number;
  isPublished: boolean;
  allowStudy: boolean;
}

export function LessonForm({ lesson }: { lesson?: LessonValues }) {
  const [state, action] = useActionState<FormState, FormData>(lesson ? updateLesson : createLesson, {});
  const fe = state.fieldErrors ?? {};
  // Controlled so values survive React's automatic form reset after actions.
  const [values, setValues] = useState({
    title: lesson?.title ?? "",
    description: lesson?.description ?? "",
    position: String(lesson?.position ?? 0),
    isPublished: lesson?.isPublished ?? true,
    allowStudy: lesson?.allowStudy ?? true,
  });
  const set = (key: keyof typeof values) => (e: { target: { value: string; checked?: boolean } }) =>
    setValues((v) => ({
      ...v,
      [key]: key === "isPublished" || key === "allowStudy" ? Boolean(e.target.checked) : e.target.value,
    }));

  return (
    <form action={action} className="space-y-4">
      {lesson && <input type="hidden" name="id" value={lesson.id} />}
      {state.error && <Alert tone="bad">{state.error}</Alert>}
      {state.message && <Alert tone="good">{state.message}</Alert>}
      <Field label="Title" htmlFor="title" error={fe.title}>
        <input
          id="title"
          name="title"
          required
          maxLength={200}
          value={values.title}
          onChange={set("title")}
          aria-invalid={Boolean(fe.title)}
          className={inputClass}
        />
      </Field>
      <Field label="Description" htmlFor="description" error={fe.description} hint="Optional. Shown to students.">
        <textarea
          id="description"
          name="description"
          rows={3}
          maxLength={2000}
          value={values.description}
          onChange={set("description")}
          className={inputClass}
        />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Order" htmlFor="position" error={fe.position} hint="Lessons are listed from the lowest number.">
          <input
            id="position"
            name="position"
            type="number"
            value={values.position}
            onChange={set("position")}
            className={inputClass}
          />
        </Field>
        <div className="flex items-end pb-2.5">
          <label className="flex items-center gap-2 text-sm font-semibold">
            <input
              type="checkbox"
              name="isPublished"
              checked={values.isPublished}
              onChange={set("isPublished")}
              className="h-4 w-4 accent-[var(--color-brand)]"
            />
            Visible to students
          </label>
        </div>
      </div>
      <div>
        <label className="flex items-center gap-2 text-sm font-semibold">
          <input
            type="checkbox"
            name="allowStudy"
            checked={values.allowStudy}
            onChange={set("allowStudy")}
            aria-describedby="allowStudy-hint"
            className="h-4 w-4 accent-[var(--color-brand)]"
          />
          Students can study the answers before a quiz
        </label>
        <p id="allowStudy-hint" className="mt-1 pl-6 text-xs text-muted">
          Shows every question with its answer and a downloadable study sheet. Answers stay locked while a student has a
          quiz in progress. Untick for lessons used as tests.
        </p>
      </div>
      <SubmitButton pendingLabel="Saving…">{lesson ? "Save lesson" : "Create lesson"}</SubmitButton>
    </form>
  );
}

export function DeleteLessonForm({ id }: { id: string }) {
  const [state, action] = useActionState<FormState, FormData>(deleteLesson, {});
  return (
    <form
      action={action}
      onSubmit={(e) => {
        if (!confirm("Delete this lesson and all of its questions? This cannot be undone.")) e.preventDefault();
      }}
      className="space-y-3"
    >
      <input type="hidden" name="id" value={id} />
      {state.error && <Alert tone="bad">{state.error}</Alert>}
      <SubmitButton variant="danger" pendingLabel="Deleting…">
        Delete lesson
      </SubmitButton>
    </form>
  );
}
