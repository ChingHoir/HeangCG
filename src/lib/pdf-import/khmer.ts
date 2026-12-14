/**
 * Khmer visual-order → logical-order repair.
 *
 * PDFs store glyphs in the order they are drawn (left to right). For Khmer,
 * some marks are drawn to the LEFT of the consonant they belong to, so a
 * naive glyph-by-glyph extraction puts them in the wrong place:
 *
 *   - pre-base vowels  េ ែ ៃ (U+17C1–U+17C3), and the left half of the
 *     split vowels ើ ឿ ៀ ោ ៅ (drawn as េ + a right-hand part)
 *   - the subscript "coeng ro" ្រ (U+17D2 U+179A)
 *
 * Logical (Unicode) order is: base consonant, subscripts (coeng + consonant),
 * then the dependent vowel, then signs.
 */

const COENG = "្";
const COENG_RO = "្រ";
const PRE_BASE_VOWELS = new Set(["េ", "ែ", "ៃ"]);

function isKhmerBase(ch: string): boolean {
  const cp = ch.codePointAt(0) ?? 0;
  // consonants U+1780–U+17A2, independent vowels U+17A3–U+17B3
  return cp >= 0x1780 && cp <= 0x17b3;
}

function isPreBase(s: string): boolean {
  return PRE_BASE_VOWELS.has(s) || s === COENG_RO;
}

/** Split a glyph's text into its subscript (coeng + consonant) and other parts. */
function splitMarks(text: string): { subs: string[]; marks: string } {
  const subs: string[] = [];
  let marks = "";
  for (let i = 0; i < text.length; i++) {
    if (text[i] === COENG && i + 1 < text.length) {
      subs.push(text[i] + text[i + 1]);
      i++;
    } else {
      marks += text[i];
    }
  }
  return { subs, marks };
}

/**
 * Reorder a sequence of glyph strings (visual order) into a logical string.
 * Each entry is the Unicode text of one drawn glyph, which may be several
 * code points: a subscript form ("្ត"), or a consonant+vowel ligature ("កា").
 *
 * Within a cluster the logical order is:
 *   base consonant, subscripts, coeng-ro, pre-base vowel, other vowels/signs
 */
export function reorderKhmerGlyphs(glyphs: string[]): string {
  let out = "";
  let pending: string[] = []; // pre-base marks waiting for their consonant
  let cluster: { base: string; subs: string[]; marks: string } | null = null;

  const flush = () => {
    const ro = pending.filter((p) => p === COENG_RO).join("");
    const vowels = pending.filter((p) => p !== COENG_RO).join("");
    if (cluster) {
      // register shifters (៉ ៊) precede the vowel in Unicode order
      const shifters = cluster.marks.replace(/[^\u17C9\u17CA]/g, "");
      const rest = cluster.marks.replace(/[\u17C9\u17CA]/g, "");
      out += cluster.base + cluster.subs.join("") + ro + shifters + vowels + rest;
    } else {
      out += ro + vowels;
    }
    pending = [];
    cluster = null;
  };

  for (const g of glyphs) {
    if (!g) continue;
    if (isPreBase(g)) {
      if (cluster) flush();
      pending.push(g);
      continue;
    }
    const first = g[0];
    if (isKhmerBase(first)) {
      if (cluster) flush();
      const { subs, marks } = splitMarks(g.slice(1));
      cluster = { base: first, subs, marks };
      continue;
    }
    const cp = first.codePointAt(0) ?? 0;
    const isDependent = (cp >= 0x17b4 && cp <= 0x17d3) || cp === 0x17dd;
    if (cluster && isDependent) {
      const { subs, marks } = splitMarks(g);
      cluster.subs.push(...subs);
      cluster.marks += marks;
      continue;
    }
    flush();
    out += g;
  }
  flush();
  return normalizeKhmer(out);
}

/** Merge the left half "េ" with the right half of split vowels, and tidy. */
export function normalizeKhmer(s: string): string {
  let r = s;
  // េ + right part of a split vowel → the split vowel itself
  r = r.replace(/េ([ើឿៀោៅ])/g, "$1");
  // េ + ា is how some fonts draw ោ
  r = r.replace(/េា/g, "ោ");
  // a subscript accidentally emitted before a vowel sign stays valid;
  // remove doubled coeng marks produced by ligature decomposition
  r = r.replace(/្{2,}/g, COENG);
  return r;
}

export function containsKhmer(s: string): boolean {
  return /[ក-៿]/.test(s);
}

