import type { ExtractedPage, FilledRect } from "./extract.ts";
import { buildSegments, type TextSegment } from "./layout.ts";

export const CHOICE_KEYS = ["A", "B", "C", "D", "E"] as const;
export type ChoiceKey = (typeof CHOICE_KEYS)[number];

export interface ParsedChoice {
  key: ChoiceKey;
  text: string;
}

export interface ParsedQuestion {
  /** Number printed in the PDF. */
  number: number;
  prompt: string;
  choices: ParsedChoice[];
  /** Key of the highlighted choice, or null if none / ambiguous. */
  correct: ChoiceKey | null;
  /** 1-based page where the question starts. */
  page: number;
  warnings: string[];
}

export interface ParseResult {
  /** Text above the first question, usually the chapter title. */
  title: string | null;
  questions: ParsedQuestion[];
  warnings: string[];
}

interface Positioned extends TextSegment {
  /** Continuous vertical position across pages (grows downwards). */
  v: number;
}

interface LetterMark {
  key: ChoiceKey;
  seg: Positioned;
  /** Highlight rectangles behind this letter. */
  highlights: FilledRect[];
  /** Letter found outside the usual letter column. */
  shifted: boolean;
}

interface Draft {
  number: number;
  page: number;
  prompt: Positioned[];
  letters: LetterMark[];
  choiceLines: Positioned[];
}

const LETTER_RE = /^([A-E])(?:[.)]?\s+(.*))?$/;
const NUMBER_RE = /^(\d{1,4})\s*[.)]?(?:\s+(.*))?$/;

function mode(values: number[]): number | null {
  const counts = new Map<number, number>();
  for (const v of values) counts.set(Math.round(v), (counts.get(Math.round(v)) ?? 0) + 1);
  let best: number | null = null;
  let bestCount = 0;
  for (const [v, c] of counts) {
    if (c > bestCount) {
      best = v;
      bestCount = c;
    }
  }
  return best;
}

function isHighlightColor([r, g, b]: [number, number, number]): boolean {
  const isWhite = r > 0.92 && g > 0.92 && b > 0.92;
  const isGray = Math.abs(r - g) < 0.08 && Math.abs(g - b) < 0.08;
  return !isWhite && !isGray;
}

function joinLines(lines: Positioned[]): string {
  return lines
    .map((l) => l.text)
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Split choice lines (top-to-bottom) into one contiguous group per letter so
 * that each group's vertical centre is as close as possible to its letter
 * (letters are vertically centred in their table cells).
 */
function assignLines(lines: Positioned[], letters: LetterMark[]): Positioned[][] {
  const m = lines.length;
  const k = letters.length;
  const EMPTY_COST = 40;
  // cost[i][j]: best cost for first i lines into first j letters
  const cost: number[][] = Array.from({ length: m + 1 }, () => Array(k + 1).fill(Infinity));
  const cut: number[][] = Array.from({ length: m + 1 }, () => Array(k + 1).fill(-1));
  cost[0][0] = 0;
  for (let j = 1; j <= k; j++) {
    for (let i = 0; i <= m; i++) {
      for (let s = 0; s <= i; s++) {
        if (cost[s][j - 1] === Infinity) continue;
        let c: number;
        if (s === i) {
          c = EMPTY_COST;
        } else {
          const center = (lines[s].v + lines[i - 1].v) / 2;
          c = Math.abs(center - letters[j - 1].seg.v);
        }
        if (cost[s][j - 1] + c < cost[i][j]) {
          cost[i][j] = cost[s][j - 1] + c;
          cut[i][j] = s;
        }
      }
    }
  }
  const groups: Positioned[][] = Array.from({ length: k }, () => []);
  let i = m;
  for (let j = k; j >= 1; j--) {
    const s = cut[i][j];
    groups[j - 1] = lines.slice(s, i);
    i = s;
  }
  return groups;
}

/**
 * Turn the pages of a multiple-choice PDF into questions.
 *
 * Expected layout (a table, as produced by Word):
 *   number | prompt …
 *          | A | choice text
 *          | B | choice text   ← the correct letter's cell is highlighted
 */
export function parseQuestions(pages: ExtractedPage[]): ParseResult {
  const warnings: string[] = [];
  const segments: Positioned[] = [];
  let offset = 0;
  for (const page of pages) {
    for (const seg of buildSegments(page)) {
      segments.push({ ...seg, v: offset + (page.height - seg.y) });
    }
    offset += page.height;
  }
  segments.sort((a, b) => a.v - b.v || a.x - b.x);

  // The answer letters form the most common left edge among lines that start
  // with "A ", "B "… (prompts that happen to start with "A " are rarer).
  const letterX = mode(segments.filter((s) => LETTER_RE.test(s.text)).map((s) => s.x));
  if (letterX === null) {
    return { title: null, questions: [], warnings: ["No answer letters (A, B, C, D) found in this PDF."] };
  }
  const numberMaxX = letterX - 15;
  const choiceMinX = letterX + 8;

  // A question number and the first prompt line share a table row but their
  // baselines can differ by a few points (the prompt may even sit slightly
  // higher). Snap such prompt lines just below their number.
  const numberSegs = segments.filter((s) => s.x < numberMaxX && NUMBER_RE.test(s.text));
  for (const seg of segments) {
    if (seg.x < numberMaxX || seg.x >= choiceMinX - 12) continue;
    const num = numberSegs.find((ns) => ns.page === seg.page && Math.abs(ns.v - seg.v) < Math.max(ns.size, seg.size) * 0.7);
    if (num && seg.v < num.v + 0.01) seg.v = num.v + 0.01;
  }
  segments.sort((a, b) => a.v - b.v || a.x - b.x);

  const rectsByPage = new Map<number, FilledRect[]>();
  for (const page of pages) {
    rectsByPage.set(page.page, page.rects.filter((r) => isHighlightColor(r.color)));
  }
  const highlightsAt = (seg: Positioned) =>
    (rectsByPage.get(seg.page) ?? []).filter(
      (r) => seg.x >= r.x0 - 2 && seg.x <= r.x1 + 2 && seg.y >= r.y0 - 2 && seg.y <= r.y1 + 2,
    );

  const drafts: Draft[] = [];
  const titleParts: Positioned[] = [];
  let current: Draft | null = null;
  const letterLines = new Set<Positioned>();

  for (const seg of segments) {
    const numberMatch = seg.x < numberMaxX ? NUMBER_RE.exec(seg.text) : null;
    if (numberMatch) {
      const num = Number(numberMatch[1]);
      const expected: number | null = current ? current.number + 1 : null;
      // Accept the next number in sequence, or any number for the first one
      // (and resync when the sequence jumps, with a warning).
      if (expected === null || num === expected || (num > expected && num < expected + 20 && current!.letters.length >= 2)) {
        if (expected !== null && num !== expected) warnings.push(`Question numbers jump from ${expected - 1} to ${num}.`);
        current = { number: num, page: seg.page + 1, prompt: [], letters: [], choiceLines: [] };
        drafts.push(current);
        if (numberMatch[2]) current.prompt.push({ ...seg, text: numberMatch[2] });
        continue;
      }
    }

    if (!current) {
      titleParts.push(seg);
      continue;
    }

    // Letters normally sit in their own column. Some tables are shifted to
    // the prompt column; accept those only once the prompt has started (so
    // an English prompt beginning with "A …" is not taken for a letter).
    const inLetterColumn = Math.abs(seg.x - letterX) < 4;
    const shifted = !inLetterColumn && seg.x >= numberMaxX && seg.x < choiceMinX &&
      (current.letters.length > 0 ? current.letters[current.letters.length - 1].shifted : current.prompt.length > 0);
    const letterMatch = inLetterColumn || shifted ? LETTER_RE.exec(seg.text) : null;
    if (letterMatch) {
      const key = letterMatch[1] as ChoiceKey;
      const expectedKey = CHOICE_KEYS[current.letters.length];
      if (key === expectedKey) {
        current.letters.push({ key, seg, highlights: highlightsAt(seg), shifted: !inLetterColumn });
        if (letterMatch[2]) {
          const line = { ...seg, text: letterMatch[2] };
          current.choiceLines.push(line);
          letterLines.add(line);
        }
        continue;
      }
    }

    if (seg.x >= choiceMinX) {
      // Before any letter this is either the prompt (some layouts) or the
      // first line of a tall choice-A cell; decided once letters are known.
      current.choiceLines.push(seg);
    } else if (current.letters.length === 0) {
      current.prompt.push(seg);
    } else if (!/^\d+$/.test(seg.text)) {
      // Prompt-column text after the choices started; keep it with the
      // choices so nothing is silently lost.
      current.choiceLines.push(seg);
    }
  }

  const typicalChoiceCount = mode(drafts.map((d) => d.letters.length));
  const questions: ParsedQuestion[] = drafts.map((d) => {
    const qWarnings: string[] = [];
    let lines = d.choiceLines
      // drop page numbers / stray digits that are not on a letter's line
      .filter((l) => letterLines.has(l) || !/^\d{1,4}$/.test(l.text));

    // Choice-column lines well above letter A belong to the prompt.
    if (d.letters.length) {
      const first = d.letters[0].seg.v;
      const lineGap = d.letters[0].seg.size * 2.6;
      const promptLike = lines.filter((l) => !letterLines.has(l) && l.v < first - lineGap * 1.5);
      if (promptLike.length && d.prompt.length === 0) {
        d.prompt.push(...promptLike);
        lines = lines.filter((l) => !promptLike.includes(l));
      }
    }
    lines.sort((a, b) => a.v - b.v || a.x - b.x);

    const groups = d.letters.length ? assignLines(lines, d.letters) : [];
    const choices: ParsedChoice[] = d.letters.map((letter, i) => ({
      key: letter.key,
      text: joinLines(groups[i] ?? []),
    }));

    // A rectangle behind several letters marks the whole question (e.g. a
    // reviewer's note), not an answer.
    const letterCount = new Map<FilledRect, number>();
    for (const l of d.letters) for (const r of l.highlights) letterCount.set(r, (letterCount.get(r) ?? 0) + 1);
    const highlighted = d.letters.filter((l) => l.highlights.some((r) => letterCount.get(r) === 1));
    let correct: ChoiceKey | null = null;
    if (highlighted.length === 1) correct = highlighted[0].key;
    else if (highlighted.length === 0) qWarnings.push("No highlighted answer found.");
    else qWarnings.push(`Several answers are highlighted (${highlighted.map((h) => h.key).join(", ")}).`);

    const prompt = joinLines(d.prompt);
    if (!prompt) qWarnings.push("Question text is empty.");
    if (choices.length < 2 || (typicalChoiceCount !== null && choices.length < typicalChoiceCount)) {
      qWarnings.push(`Only ${choices.length} choice(s) found.`);
    }
    if (choices.some((c) => !c.text)) qWarnings.push("A choice has no text.");

    return { number: d.number, prompt, choices, correct, page: d.page, warnings: qWarnings };
  });

  const title = joinLines(titleParts) || null;
  return { title, questions, warnings };
}
