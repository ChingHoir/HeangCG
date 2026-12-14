"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { bulkQuestions, type FormState } from "@/app/(app)/admin/actions";
import { SubmitButton } from "@/components/submit-button";
import { Alert, Badge, inputClass } from "@/components/ui";

export interface QuestionRow {
  id: string;
  number: number | null;
  prompt: string;
  correctChoice: string;
  correctText: string;
  isActive: boolean;
}

export function QuestionTable({
  lessonId,
  rows,
  otherLessons,
}: {
  lessonId: string;
  rows: QuestionRow[];
  otherLessons: { id: string; title: string }[];
}) {
  const [state, action] = useActionState<FormState, FormData>(bulkQuestions, {});
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [operation, setOperation] = useState("move");
  const allSelected = rows.length > 0 && rows.every((r) => selected.has(r.id));

  const toggle = (id: string) =>
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <form
      action={action}
      onSubmit={(e) => {
        if (operation === "delete" && !confirm(`Delete ${selected.size} question(s)?`)) e.preventDefault();
      }}
      className="space-y-3"
    >
      <input type="hidden" name="lessonId" value={lessonId} />
      {[...selected].map((id) => (
        <input key={id} type="hidden" name="ids" value={id} />
      ))}

      {state.error && <Alert tone="bad">{state.error}</Alert>}
      {state.message && <Alert tone="good">{state.message}</Alert>}

      <div className="flex flex-wrap items-end gap-2 rounded-xl bg-surface-2 p-3">
        <p className="mr-auto self-center text-sm font-semibold" aria-live="polite">
          {selected.size} selected
        </p>
        <label className="text-sm">
          <span className="sr-only">Action for selected questions</span>
          <select value={operation} onChange={(e) => setOperation(e.target.value)} name="operation" className={inputClass}>
            <option value="move">Move to lesson…</option>
            <option value="hide">Hide from quizzes</option>
            <option value="show">Use in quizzes</option>
            <option value="delete">Delete</option>
          </select>
        </label>
        {operation === "move" && (
          <label className="text-sm">
            <span className="sr-only">Target lesson</span>
            <select name="targetLessonId" className={inputClass} defaultValue="">
              <option value="" disabled>
                Choose lesson
              </option>
              {otherLessons.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.title}
                </option>
              ))}
            </select>
          </label>
        )}
        <SubmitButton variant={operation === "delete" ? "danger" : "secondary"} disabled={selected.size === 0}>
          Apply
        </SubmitButton>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-line bg-surface">
        <table className="w-full min-w-[40rem] text-left text-sm">
          <thead className="border-b border-line text-muted">
            <tr>
              <th scope="col" className="w-10 px-4 py-3">
                <input
                  type="checkbox"
                  aria-label="Select all questions on this page"
                  checked={allSelected}
                  onChange={() => setSelected(allSelected ? new Set() : new Set(rows.map((r) => r.id)))}
                  className="h-4 w-4"
                />
              </th>
              <th scope="col" className="w-14 px-2 py-3 font-semibold">#</th>
              <th scope="col" className="px-2 py-3 font-semibold">Question</th>
              <th scope="col" className="px-2 py-3 font-semibold">Answer</th>
              <th scope="col" className="px-4 py-3"><span className="sr-only">Edit</span></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-b border-line align-top last:border-0">
                <td className="px-4 py-3">
                  <input
                    type="checkbox"
                    checked={selected.has(r.id)}
                    onChange={() => toggle(r.id)}
                    aria-label={`Select question ${r.number ?? ""}`}
                    className="h-4 w-4"
                  />
                </td>
                <td className="px-2 py-3 text-muted">{r.number ?? "—"}</td>
                <td className="px-2 py-3">
                  <p className="text-content line-clamp-2">{r.prompt}</p>
                  {!r.isActive && <Badge tone="neutral">Hidden</Badge>}
                </td>
                <td className="max-w-56 px-2 py-3">
                  <span className="font-bold">{r.correctChoice}</span>{" "}
                  <span className="text-content line-clamp-2 text-muted">{r.correctText}</span>
                </td>
                <td className="px-4 py-3 text-right">
                  <Link href={`/admin/questions/${r.id}`} className="font-semibold text-brand hover:underline">
                    Edit
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </form>
  );
}
