"use client";

import { useRouter } from "next/navigation";
import { memo, useActionState, useCallback, useMemo, useState, useTransition } from "react";
import { parseImportFile, saveImport, type ParseState } from "@/app/(app)/admin/actions";
import { SubmitButton } from "@/components/submit-button";
import { Alert, Badge, Button, Card, Field, cx, inputClass } from "@/components/ui";
import type { ParsedQuestion } from "@/lib/pdf-import";

interface Props {
  lessons: { id: string; title: string }[];
  defaultLessonId?: string;
}

export function ImportWizard({ lessons, defaultLessonId }: Props) {
  const [state, action] = useActionState<ParseState, FormData>(parseImportFile, { status: "idle" });

  return (
    <div className="space-y-6">
      <Card>
        <h2 className="mb-1 font-bold">1. Choose a file</h2>
        <p className="mb-4 text-sm text-muted">
          A PDF of numbered multiple-choice questions with choices A–D, like the exam banks this app was built for.
          The correct answer is read from the highlighted letter. Nothing is saved until you confirm in step 2.
        </p>
        <form action={action} className="flex flex-wrap items-end gap-3">
          <div className="min-w-0 flex-1">
            <label htmlFor="file" className="mb-1.5 block text-sm font-semibold">
              Question file (PDF, max 8 MB)
            </label>
            <input
              id="file"
              name="file"
              type="file"
              accept="application/pdf,.pdf,application/json,.json"
              required
              className={cx(inputClass, "file:mr-3 file:rounded-md file:border-0 file:bg-brand-soft file:px-3 file:py-1 file:font-semibold file:text-brand")}
            />
          </div>
          <SubmitButton pendingLabel="Reading PDF… (large files take a few seconds)">Read questions</SubmitButton>
        </form>
        {state.status === "error" && (
          <Alert tone="bad" className="mt-4">
            {state.error}
          </Alert>
        )}
      </Card>

      {state.status === "parsed" && (
        <ReviewStep
          // a new file starts a fresh review
          key={`${state.fileName}-${state.result.questions.length}`}
          fileName={state.fileName}
          title={state.result.title}
          warnings={state.result.warnings}
          questions={state.result.questions}
          lessons={lessons}
          defaultLessonId={defaultLessonId}
        />
      )}
    </div>
  );
}

interface Draft {
  include: boolean;
  correct: string | null;
}

function ReviewStep({
  fileName,
  title,
  warnings,
  questions,
  lessons,
  defaultLessonId,
}: {
  fileName: string;
  title: string | null;
  warnings: string[];
  questions: ParsedQuestion[];
  lessons: { id: string; title: string }[];
  defaultLessonId?: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<"new" | "existing">(defaultLessonId ? "existing" : "new");
  const [lessonId, setLessonId] = useState(defaultLessonId ?? lessons[0]?.id ?? "");
  const [newTitle, setNewTitle] = useState(title?.slice(0, 200) || fileName.replace(/\.[^.]+$/, ""));
  const [onlyFlagged, setOnlyFlagged] = useState(false);
  const [drafts, setDrafts] = useState<Draft[]>(() =>
    questions.map((q) => ({ include: q.correct !== null && q.choices.length >= 2, correct: q.correct })),
  );

  const stats = useMemo(() => {
    const included = drafts.filter((d) => d.include).length;
    const missingAnswer = drafts.filter((d) => !d.correct).length;
    const flagged = questions.filter((q, i) => q.warnings.length > 0 || !drafts[i].correct).length;
    return { included, missingAnswer, flagged };
  }, [drafts, questions]);

  const update = useCallback(
    (i: number, patch: Partial<Draft>) => setDrafts((ds) => ds.map((d, j) => (j === i ? { ...d, ...patch } : d))),
    [],
  );

  const visible = questions
    .map((q, i) => ({ q, i }))
    .filter(({ q, i }) => !onlyFlagged || q.warnings.length > 0 || !drafts[i].correct);

  const submit = () => {
    setError(null);
    const selected = questions
      .map((q, i) => ({ q, d: drafts[i] }))
      .filter(({ d }) => d.include);
    if (selected.some(({ d }) => !d.correct)) {
      setError("Pick the correct answer for every selected question, or untick it.");
      return;
    }
    startTransition(async () => {
      const result = await saveImport({
        target: mode === "new" ? { mode, title: newTitle, description: "" } : { mode, lessonId },
        sourceName: fileName,
        questions: selected.map(({ q, d }) => ({
          number: q.number,
          prompt: q.prompt,
          choices: q.choices,
          correct: d.correct!,
          explanation: null,
        })),
      });
      if (result.error || !result.lessonId) {
        setError(result.error ?? "Import failed.");
        return;
      }
      router.push(`/admin/lessons/${result.lessonId}?imported=${result.inserted ?? 0}&skipped=${result.skipped ?? 0}`);
    });
  };

  return (
    <Card className="space-y-6">
      <div>
        <h2 className="font-bold">2. Review and save</h2>
        <p className="mt-1 text-sm text-muted">
          Found <strong className="text-ink">{questions.length}</strong> questions in {fileName}.{" "}
          {stats.missingAnswer > 0
            ? `${stats.missingAnswer} have no highlighted answer — pick one or leave them out.`
            : "Every question has a highlighted answer."}
        </p>
        {warnings.map((w) => (
          <Alert key={w} tone="warn" className="mt-3">
            {w}
          </Alert>
        ))}
      </div>

      <fieldset className="space-y-3">
        <legend className="mb-2 text-sm font-semibold">Add the questions to</legend>
        <div className="flex flex-wrap gap-4">
          <label className="flex items-center gap-2 text-sm">
            <input type="radio" name="mode" checked={mode === "new"} onChange={() => setMode("new")} className="h-4 w-4" />
            A new lesson
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="radio"
              name="mode"
              checked={mode === "existing"}
              onChange={() => setMode("existing")}
              disabled={lessons.length === 0}
              className="h-4 w-4"
            />
            An existing lesson
          </label>
        </div>
        {mode === "new" ? (
          <Field label="New lesson title" htmlFor="newTitle" hint="The lesson starts hidden from students so you can check it first.">
            <input id="newTitle" value={newTitle} onChange={(e) => setNewTitle(e.target.value)} maxLength={200} className={inputClass} />
          </Field>
        ) : (
          <Field label="Lesson" htmlFor="lessonId" hint="Questions already in the lesson are skipped.">
            <select id="lessonId" value={lessonId} onChange={(e) => setLessonId(e.target.value)} className={inputClass}>
              {lessons.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.title}
                </option>
              ))}
            </select>
          </Field>
        )}
      </fieldset>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-surface-2 p-3 text-sm">
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={onlyFlagged} onChange={(e) => setOnlyFlagged(e.target.checked)} className="h-4 w-4" />
          Only show questions that need checking ({stats.flagged})
        </label>
        <div className="flex gap-2">
          <Button
            type="button"
            variant="ghost"
            onClick={() => setDrafts((ds) => ds.map((d) => ({ ...d, include: Boolean(d.correct) })))}
          >
            Select all with answers
          </Button>
          <Button type="button" variant="ghost" onClick={() => setDrafts((ds) => ds.map((d) => ({ ...d, include: false })))}>
            Select none
          </Button>
        </div>
      </div>

      <ol className="max-h-[60vh] space-y-3 overflow-y-auto pr-1" aria-label="Questions found">
        {visible.map(({ q, i }) => (
          <ImportItem key={i} index={i} question={q} draft={drafts[i]} onChange={update} />
        ))}
      </ol>

      {error && <Alert tone="bad">{error}</Alert>}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" onClick={submit} disabled={pending || stats.included === 0 || (mode === "new" ? !newTitle.trim() : !lessonId)}>
          {pending ? "Saving…" : `Import ${stats.included} question${stats.included === 1 ? "" : "s"}`}
        </Button>
        <p className="text-sm text-muted">You can edit any question afterwards.</p>
      </div>
    </Card>
  );
}

const ImportItem = memo(function ImportItem({
  index,
  question: q,
  draft,
  onChange,
}: {
  index: number;
  question: ParsedQuestion;
  draft: Draft;
  onChange: (i: number, patch: Partial<Draft>) => void;
}) {
  const flagged = q.warnings.length > 0 || !draft.correct;
  return (
    <li className={cx("rounded-xl border p-4", flagged ? "border-warn/50" : "border-line", !draft.include && "opacity-60")}>
      <div className="flex items-start gap-3">
        <input
          type="checkbox"
          checked={draft.include}
          onChange={(e) => onChange(index, { include: e.target.checked })}
          aria-label={`Import question ${q.number}`}
          className="mt-1 h-4 w-4"
        />
        <div className="min-w-0 flex-1">
          <div className="mb-1 flex flex-wrap items-center gap-2 text-xs">
            <span className="font-bold">#{q.number}</span>
            {q.page > 0 && <span className="text-muted">page {q.page}</span>}
            {q.warnings.map((w) => (
              <Badge key={w} tone="warn">
                {w}
              </Badge>
            ))}
          </div>
          <p className="text-content font-medium">{q.prompt || <em className="text-muted">(empty question)</em>}</p>
          <fieldset className="mt-2">
            <legend className="sr-only">Correct answer for question {q.number}</legend>
            <ul className="space-y-1">
              {q.choices.map((c) => (
                <li key={c.key}>
                  <label
                    className={cx(
                      "flex cursor-pointer items-start gap-2 rounded-lg px-2 py-1 text-sm",
                      draft.correct === c.key && "bg-good-soft",
                    )}
                  >
                    <input
                      type="radio"
                      name={`correct-${index}`}
                      checked={draft.correct === c.key}
                      onChange={() => onChange(index, { correct: c.key, include: true })}
                      className="mt-1 h-3.5 w-3.5 accent-[var(--color-good)]"
                    />
                    <span className="w-4 shrink-0 font-bold">{c.key}</span>
                    <span className="text-content">{c.text || <em className="text-muted">(empty)</em>}</span>
                  </label>
                </li>
              ))}
            </ul>
          </fieldset>
        </div>
      </div>
    </li>
  );
});
