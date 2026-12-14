import Link from "next/link";
import type { ReactNode } from "react";
import { cx } from "@/components/ui";
import type { Choice } from "@/lib/quiz";
import { PrintButton } from "./print-button";

/** Screen-only bar above a printable sheet. */
export function SheetToolbar({ back, children }: { back: { href: string; label: string }; children?: ReactNode }) {
  return (
    <div className="mb-6 space-y-3 rounded-2xl border border-line bg-surface p-4 print:hidden">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href={back.href} className="text-sm font-medium text-brand hover:underline">
          ← {back.label}
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          {children}
          <PrintButton />
        </div>
      </div>
      <p className="text-xs text-muted">
        In the print window choose <strong>Save as PDF</strong> as the printer to download the file, or print it on
        paper.
      </p>
    </div>
  );
}

/** Title block of a printable sheet. */
export function SheetHeader({ title, subtitle, children }: { title: string; subtitle?: string; children?: ReactNode }) {
  return (
    <header className="mb-6 border-b-2 border-ink pb-3">
      <p className="text-xs font-bold uppercase tracking-widest text-muted">Quiz Review</p>
      <h1 className="text-2xl font-bold">{title}</h1>
      {subtitle && <p className="mt-1 text-muted">{subtitle}</p>}
      {children}
    </header>
  );
}

/**
 * One question on a sheet. Marks are text (✓ / ✗) as well as colour so the
 * sheet still reads correctly when printed in black and white.
 */
export function SheetQuestion({
  number,
  prompt,
  choices,
  correct,
  selected,
  explanation,
}: {
  number: number;
  prompt: string;
  choices: Choice[];
  correct: string;
  /** The student's answer; leave undefined on study sheets. */
  selected?: string | null;
  explanation: string | null;
}) {
  const showSelection = selected !== undefined;
  return (
    <li className="sheet-question border-b border-line py-3">
      <p className="text-content whitespace-pre-line font-semibold">
        <span className="mr-1">{number}.</span>
        {prompt}
      </p>
      <ul className="mt-1 grid gap-x-6 sm:grid-cols-2 print:grid-cols-2">
        {choices.map((c) => {
          const isCorrect = c.key === correct;
          const isMine = showSelection && c.key === selected;
          return (
            <li
              key={c.key}
              className={cx(
                "text-content flex gap-2",
                isCorrect && "font-bold text-good",
                isMine && !isCorrect && "text-bad",
              )}
            >
              <span className="w-4 shrink-0">{c.key}.</span>
              <span className="flex-1">
                {c.text}
                {isCorrect && <span> ✓{isMine && " your answer"}</span>}
                {isMine && !isCorrect && <span> ✗ your answer</span>}
              </span>
            </li>
          );
        })}
      </ul>
      {showSelection && !selected && <p className="mt-1 text-sm font-semibold text-warn">Not answered</p>}
      {explanation && (
        <p className="text-content mt-1 whitespace-pre-line text-sm text-muted">
          <span className="font-semibold">Explanation: </span>
          {explanation}
        </p>
      )}
    </li>
  );
}
