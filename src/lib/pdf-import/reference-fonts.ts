import references from "./reference-fonts.json" with { type: "json" };

/**
 * Glyph-id → Unicode tables for common Khmer fonts, generated from the
 * complete font files by `npm run fonts:reference` (see that script).
 *
 * PDFs embed *subsets* of fonts. Word keeps the original glyph ids but drops
 * cmap entries for glyphs it only reached through shaping (for example the
 * vowel ា in Khmer OS), so the subset alone cannot say what those glyphs
 * are. When the font name and glyph count match a reference table, it fills
 * the gaps.
 */
interface ReferenceFont {
  name: string;
  numGlyphs: number;
  glyphs: Record<string, string>;
}

const table = references as Record<string, ReferenceFont>;

export function normalizeFontName(baseFont: string): string {
  return baseFont
    .replace(/^[A-Z]{6}\+/, "") // subset tag
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

const cache = new Map<string, Map<number, string> | null>();

export function referenceGlyphMap(baseFont: string, numGlyphs: number): Map<number, string> | null {
  const key = `${normalizeFontName(baseFont)}:${numGlyphs}`;
  if (cache.has(key)) return cache.get(key)!;
  const ref = table[normalizeFontName(baseFont)];
  const map =
    ref && ref.numGlyphs === numGlyphs
      ? new Map(Object.entries(ref.glyphs).map(([gid, text]) => [Number(gid), text]))
      : null;
  cache.set(key, map);
  return map;
}
