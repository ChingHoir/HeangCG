/**
 * Build src/lib/pdf-import/reference-fonts.json from complete font files.
 *
 *   npm run fonts:reference -- [font files…]
 *
 * With no arguments it reads the Khmer fonts installed with Windows. The
 * output only contains glyph-id → Unicode text, never font outlines.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import * as fontkit from "fontkit";
import { buildGlyphUnicodeMap } from "../src/lib/pdf-import/fonts.ts";
import { normalizeFontName } from "../src/lib/pdf-import/reference-fonts.ts";

const defaults = [
  "KhmerOS.ttf",
  "KhmerOSbattambang.ttf",
  "KhmerOScontent.ttf",
  "KhmerOSsiemreap.ttf",
  "KhmerOSsys.ttf",
  "KhmerOSmuollight.ttf",
  "KhmerUI.ttf",
  "KhmerUIb.ttf",
  "daunpenh.ttf",
].map((f) => `C:/Windows/Fonts/${f}`);

const files = process.argv.slice(2).length ? process.argv.slice(2) : defaults.filter(existsSync);
const out: Record<string, { name: string; numGlyphs: number; glyphs: Record<string, string> }> = {};

for (const file of files) {
  const bytes = new Uint8Array(readFileSync(file));
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const font = fontkit.create(Buffer.from(bytes)) as any;
  const name: string = font.fullName ?? font.postscriptName ?? file;
  const { numGlyphs, map } = buildGlyphUnicodeMap(bytes);
  const glyphs: Record<string, string> = {};
  for (const [gid, text] of [...map].sort((a, b) => a[0] - b[0])) {
    if (/[\u1780-\u19FF]/.test(text)) glyphs[gid] = text; // Khmer glyphs only
  }
  out[normalizeFontName(name)] = { name, numGlyphs, glyphs };
  console.log(`${name}: ${numGlyphs} glyphs, ${Object.keys(glyphs).length} Khmer entries`);
}

writeFileSync(new URL("../src/lib/pdf-import/reference-fonts.json", import.meta.url), JSON.stringify(out) + "\n");
