import { describe, expect, it } from "vitest";
import type { ExtractedPage, FilledRect, Glyph } from "./extract.ts";
import { parseQuestions } from "./parse-questions.ts";

/** Build a page from text lines; each line becomes glyphs one char wide. */
function page(index: number, lines: [x: number, y: number, text: string][], rects: Omit<FilledRect, "page">[] = []): ExtractedPage {
  const glyphs: Glyph[] = [];
  let seq = 0;
  for (const [x, y, text] of lines) {
    [...text].forEach((ch, i) => {
      glyphs.push({ page: index, x: x + i * 6, y, width: 6, size: 12, text: ch, code: 0, font: "F", seq: seq++ });
    });
  }
  return { page: index, width: 595, height: 842, glyphs, rects: rects.map((r) => ({ ...r, page: index })) };
}

const yellow: [number, number, number] = [1, 1, 0];

describe("parseQuestions", () => {
  it("reads numbered questions, choices and the highlighted answer", () => {
    const result = parseQuestions([
      page(
        0,
        [
          [200, 800, "Chapter 1"],
          [52, 760, "1"],
          [88, 760, "What is two plus two?"],
          [97, 730, "A"],
          [117, 730, "three"],
          [97, 700, "B"],
          [117, 700, "four"],
          [97, 670, "C"],
          [117, 670, "five"],
          [97, 640, "D"],
          [117, 640, "six"],
          [52, 610, "2"],
          [88, 612, "Pick the colour of the sky"], // prompt baseline slightly above the number
          [88, 590, "on a clear day."],
          [97, 560, "A"],
          [117, 572, "a very long answer that"],
          [117, 548, "wraps onto two lines"],
          [97, 520, "B"],
          [117, 520, "blue"],
        ],
        [
          { x0: 85, x1: 115, y0: 690, y1: 715, color: yellow }, // Q1 B
          { x0: 85, x1: 115, y0: 510, y1: 535, color: yellow }, // Q2 B
        ],
      ),
    ]);

    expect(result.title).toBe("Chapter 1");
    expect(result.questions).toHaveLength(2);
    const [q1, q2] = result.questions;
    expect(q1.prompt).toBe("What is two plus two?");
    expect(q1.choices.map((c) => c.text)).toEqual(["three", "four", "five", "six"]);
    expect(q1.correct).toBe("B");
    expect(q1.warnings).toEqual([]);

    expect(q2.prompt).toBe("Pick the colour of the sky on a clear day.");
    expect(q2.choices.map((c) => c.text)).toEqual(["a very long answer that wraps onto two lines", "blue"]);
    expect(q2.correct).toBe("B");
    expect(q2.warnings.join(" ")).toMatch(/Only 2 choice/);
  });

  it("continues a question across a page break and flags missing answers", () => {
    const result = parseQuestions([
      page(0, [
        [52, 100, "1"],
        [88, 100, "Question on page one"],
        [97, 70, "A"],
        [117, 70, "alpha"],
      ]),
      page(1, [
        [97, 800, "B"],
        [117, 800, "beta"],
      ]),
    ]);
    expect(result.questions).toHaveLength(1);
    expect(result.questions[0].choices.map((c) => c.text)).toEqual(["alpha", "beta"]);
    expect(result.questions[0].correct).toBeNull();
    expect(result.questions[0].warnings.join(" ")).toMatch(/No highlighted answer/);
  });

  it("ignores a highlight that covers a whole question", () => {
    const result = parseQuestions([
      page(
        0,
        [
          [52, 760, "1"],
          [88, 760, "Prompt"],
          [97, 730, "A"],
          [117, 730, "x"],
          [97, 700, "B"],
          [117, 700, "y"],
        ],
        [{ x0: 85, x1: 560, y0: 690, y1: 770, color: [0.85, 0.6, 0.6] }],
      ),
    ]);
    expect(result.questions[0].correct).toBeNull();
  });
});
