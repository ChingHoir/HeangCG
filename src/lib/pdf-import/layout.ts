import type { ExtractedPage, Glyph } from "./extract.ts";
import { reorderKhmerGlyphs } from "./khmer.ts";

/** A horizontal run of text drawn contiguously on one baseline. */
export interface TextSegment {
  page: number;
  x: number;
  xEnd: number;
  y: number;
  size: number;
  text: string;
  /** Draw order of the first glyph. */
  seq: number;
}

/**
 * Group glyphs (in draw order) into text segments. A new segment starts when
 * the baseline changes, the pen jumps backwards, or there is a wide gap
 * (which usually means a new table column).
 */
export function buildSegments(page: ExtractedPage): TextSegment[] {
  const glyphs = [...page.glyphs].sort((a, b) => a.seq - b.seq);
  const segments: TextSegment[] = [];
  let run: Glyph[] = [];
  let parts: string[] = [];
  let end = 0;

  const close = () => {
    if (run.length) {
      const text = reorderKhmerGlyphs(parts).replace(/\s+/g, " ").trim();
      if (text) {
        segments.push({
          page: page.page,
          x: Math.min(...run.map((g) => g.x)),
          xEnd: end,
          y: run[0].y,
          size: Math.max(...run.map((g) => g.size)),
          text,
          seq: run[0].seq,
        });
      }
    }
    run = [];
    parts = [];
  };

  for (const g of glyphs) {
    if (run.length) {
      const prev = run[run.length - 1];
      const size = Math.max(prev.size, g.size, 1);
      const gap = g.x - end;
      const dy = Math.abs(g.y - prev.y);
      // Marks are sometimes drawn a few points lower/higher than the line;
      // tolerate that when the pen continues right where it was.
      const sameLine = dy < size * 0.35 || (dy < size * 0.7 && Math.abs(gap) < size * 0.5);
      if (!sameLine || gap < -size * 1.5 || gap > size * 2.5) {
        close();
      } else if (gap > size * 0.18 && parts[parts.length - 1] !== " " && g.text !== " ") {
        parts.push(" ");
      }
    }
    run.push(g);
    parts.push(g.text);
    end = run.length === 1 ? g.x + g.width : Math.max(end, g.x + g.width);
  }
  close();
  return segments;
}
