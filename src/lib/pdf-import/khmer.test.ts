import { describe, expect, it } from "vitest";
import { reorderKhmerGlyphs } from "./khmer.ts";

// Glyph sequences as they are drawn in the PDFs (visual order), with the
// logical Unicode text they must produce.
describe("reorderKhmerGlyphs", () => {
  it("moves a pre-base vowel after its consonant and merges split vowels", () => {
    // តើ is drawn as: េ ត ើ(right part)
    expect(reorderKhmerGlyphs(["េ", "ត", "ើ", "ល"])).toBe("តើល");
  });

  it("handles coeng ro and a consonant+vowel ligature", () => {
    // ក្រោម: េ ្រ កា ម
    expect(reorderKhmerGlyphs(["េ", "្រ", "កា", "ម"])).toBe("ក្រោម");
  });

  it("puts subscripts drawn after a ligature before its vowel", () => {
    // ដ្ឋាក: (ដា) (្ឋ) ក
    expect(reorderKhmerGlyphs(["ដា", "្ឋ", "ក"])).toBe("ដ្ឋាក");
  });

  it("keeps subscripts before following vowels", () => {
    // ស្តី: ស ្ត ី
    expect(reorderKhmerGlyphs(["ស", "្ត", "ី"])).toBe("ស្តី");
  });

  it("orders register shifters before the vowel", () => {
    // វ៉ែន: ែ វ ៉ ន
    expect(reorderKhmerGlyphs(["ែ", "វ", "៉", "ន"])).toBe("វ៉ែន");
  });

  it("leaves Latin text and spaces alone", () => {
    expect(reorderKhmerGlyphs(["(", "V", "i", "t", " ", "A", ")"])).toBe("(Vit A)");
  });
});
