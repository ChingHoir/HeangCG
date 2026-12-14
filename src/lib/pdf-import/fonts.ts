import {
  PDFArray,
  PDFDict,
  PDFName,
  PDFNumber,
  PDFRawStream,
  PDFStream,
  decodePDFRawStream,
} from "pdf-lib";
import * as fontkit from "fontkit";
import { referenceGlyphMap } from "./reference-fonts.ts";

/** One decoded character code from a show-text string. */
export interface DecodedChar {
  code: number;
  /** Advance width in glyph space (1/1000 of text-space unit). */
  width: number;
  /** Unicode text for this glyph (may be empty or several code points). */
  text: string;
  /** True for the single-byte code 32, which receives word spacing. */
  isSpace: boolean;
}

export interface PdfFont {
  name: string;
  decode(bytes: Uint8Array): DecodedChar[];
}

const n = (s: string) => PDFName.of(s);

export function streamBytes(stream: PDFStream): Uint8Array {
  if (stream instanceof PDFRawStream) return decodePDFRawStream(stream).decode();
  return stream.getContents();
}

function num(obj: unknown, fallback = 0): number {
  return obj instanceof PDFNumber ? obj.asNumber() : fallback;
}

function nameOf(obj: unknown): string | undefined {
  return obj instanceof PDFName ? obj.decodeText() : undefined;
}

// ---------------------------------------------------------------------------
// ToUnicode CMaps

function utf16beHexToString(hex: string): string {
  let out = "";
  for (let i = 0; i + 4 <= hex.length; i += 4) out += String.fromCharCode(parseInt(hex.slice(i, i + 4), 16));
  return out;
}

export function parseToUnicodeCMap(text: string): Map<number, string> {
  const map = new Map<number, string>();
  for (const block of text.matchAll(/beginbfchar([\s\S]*?)endbfchar/g)) {
    for (const m of block[1].matchAll(/<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]*)>/g)) {
      map.set(parseInt(m[1], 16), utf16beHexToString(m[2]));
    }
  }
  for (const block of text.matchAll(/beginbfrange([\s\S]*?)endbfrange/g)) {
    const re = /<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*(?:<([0-9a-fA-F]+)>|\[([^\]]*)\])/g;
    for (const m of block[1].matchAll(re)) {
      const lo = parseInt(m[1], 16);
      const hi = parseInt(m[2], 16);
      if (hi - lo > 0xffff) continue;
      if (m[3] !== undefined) {
        const base = utf16beHexToString(m[3]);
        const last = base.charCodeAt(base.length - 1);
        for (let c = lo; c <= hi; c++) {
          map.set(c, base.slice(0, -1) + String.fromCharCode(last + (c - lo)));
        }
      } else if (m[4] !== undefined) {
        const items = [...m[4].matchAll(/<([0-9a-fA-F]*)>/g)].map((x) => utf16beHexToString(x[1]));
        items.forEach((s, i) => map.set(lo + i, s));
      }
    }
  }
  return map;
}

// ---------------------------------------------------------------------------
// Embedded TrueType/OpenType: glyph id → Unicode, including GSUB outputs
// (subscript forms, ligatures, contextual variants) that have no cmap entry.

interface Coverage {
  version: number;
  glyphs?: number[];
  rangeRecords?: { start: number; end: number; startCoverageIndex: number }[];
}

function toArray<T>(v: unknown): T[] {
  if (!v) return [];
  if (Array.isArray(v)) return v as T[];
  const lazy = v as { toArray?: () => T[] };
  return lazy.toArray ? lazy.toArray() : [];
}

function coverageGlyphs(cov: Coverage | undefined): number[] {
  if (!cov) return [];
  if (cov.version === 1) return toArray<number>(cov.glyphs);
  const out: number[] = [];
  for (const r of toArray<{ start: number; end: number; startCoverageIndex: number }>(cov.rangeRecords)) {
    for (let g = r.start; g <= r.end; g++) out[r.startCoverageIndex + (g - r.start)] = g;
  }
  return out;
}

/* eslint-disable @typescript-eslint/no-explicit-any -- fontkit's GSUB tables are untyped */
const isPrivateUse = (s: string) => /[\uE000-\uF8FF]/.test(s);

/**
 * Map every glyph id of a TrueType/OpenType font to the Unicode text it
 * represents: first from the cmap, then by walking GSUB substitutions
 * backwards (subscript forms, ligatures, contextual variants). Private-use
 * cmap entries are only used when nothing better is known.
 */
export function buildGlyphUnicodeMap(fontBytes: Uint8Array): { numGlyphs: number; map: Map<number, string> } {
  const font = fontkit.create(Buffer.from(fontBytes)) as any;
  const numGlyphs: number = font.numGlyphs ?? 0;
  // glyph → code point, from the font's cmap. (fontkit's per-glyph
  // `codePoints` is unreliable for some subset fonts, so walk the cmap.)
  const direct = new Map<number, string>();
  const privateUse = new Map<number, string>();
  const charSet: number[] = [...(font.characterSet ?? [])].sort((a: number, b: number) => a - b);
  for (const cp of charSet) {
    let gid = 0;
    try {
      gid = font.glyphForCodePoint(cp)?.id ?? 0;
    } catch {
      gid = 0;
    }
    if (gid <= 0) continue;
    const ch = String.fromCodePoint(cp);
    const target = isPrivateUse(ch) ? privateUse : direct;
    // keep the lowest code point (e.g. U+0020 rather than U+00A0)
    if (!target.has(gid)) target.set(gid, ch);
  }

  // Reverse GSUB: output glyph → candidate input glyph sequences.
  const sources = new Map<number, number[][]>();
  const add = (out: number, input: number[]) => {
    if (!sources.has(out)) sources.set(out, []);
    sources.get(out)!.push(input);
  };

  const lookups = toArray<any>(font.GSUB?.lookupList);
  for (const lookup of lookups) {
    for (let sub of toArray<any>(lookup.subTables)) {
      let type = lookup.lookupType;
      if (type === 7 && sub.extension) {
        type = sub.lookupType;
        sub = sub.extension;
      }
      if (type === 1) {
        const glyphs = coverageGlyphs(sub.coverage);
        if (sub.version === 1) {
          glyphs.forEach((g) => add((g + sub.deltaGlyphID) & 0xffff, [g]));
        } else {
          const subst = toArray<number>(sub.substitute);
          glyphs.forEach((g, i) => subst[i] !== undefined && add(subst[i], [g]));
        }
      } else if (type === 4) {
        const glyphs = coverageGlyphs(sub.coverage);
        toArray<any>(sub.ligatureSets).forEach((set, i) => {
          for (const lig of toArray<any>(set)) {
            add(lig.glyph, [glyphs[i], ...toArray<number>(lig.components)]);
          }
        });
      } else if (type === 2) {
        // multiple substitution: one glyph → several; map each output back
        const glyphs = coverageGlyphs(sub.coverage);
        toArray<any>(sub.sequences).forEach((seq, i) => {
          for (const outG of toArray<number>(seq)) if (!direct.has(outG)) add(outG, [glyphs[i]]);
        });
      }
    }
  }

  const memo = new Map<number, string | null>();
  const resolve = (gid: number, depth: number): string | null => {
    if (direct.has(gid)) return direct.get(gid)!;
    if (memo.has(gid)) return memo.get(gid)!;
    if (depth > 8) return privateUse.get(gid) ?? null;
    memo.set(gid, null); // cycle guard
    let best: string | null = null;
    for (const input of sources.get(gid) ?? []) {
      const parts = input.map((g) => resolve(g, depth + 1));
      if (parts.every((p) => p !== null)) {
        const s = parts.join("");
        if (best === null || s.length < best.length) best = s;
      }
    }
    if (best === null) best = privateUse.get(gid) ?? null;
    memo.set(gid, best);
    return best;
  };

  const map = new Map<number, string>(direct);
  for (let gid = 0; gid < numGlyphs; gid++) {
    if (!map.has(gid)) {
      const s = resolve(gid, 0);
      if (s !== null) map.set(gid, s);
    }
  }
  return { numGlyphs, map };
}
/* eslint-enable @typescript-eslint/no-explicit-any */

// ---------------------------------------------------------------------------
// Simple-font encodings

const WIN_ANSI = new TextDecoder("windows-1252");

function decodeWinAnsi(code: number): string {
  if (code < 32) return "";
  return WIN_ANSI.decode(Uint8Array.of(code));
}

const GLYPH_NAMES: Record<string, string> = {
  space: " ", period: ".", comma: ",", hyphen: "-", colon: ":", semicolon: ";",
  question: "?", exclam: "!", parenleft: "(", parenright: ")", slash: "/",
  quoteright: "’", quoteleft: "‘", quotedblleft: "“", quotedblright: "”",
  endash: "–", emdash: "—", bullet: "•",
};

function glyphNameToUnicode(name: string): string | undefined {
  if (GLYPH_NAMES[name]) return GLYPH_NAMES[name];
  const uni = /^uni([0-9A-Fa-f]{4,6})$/.exec(name) ?? /^u([0-9A-Fa-f]{4,6})$/.exec(name);
  if (uni) return String.fromCodePoint(parseInt(uni[1], 16));
  if (/^[A-Za-z]$/.test(name)) return name;
  return undefined;
}

// ---------------------------------------------------------------------------

function fontFileBytes(descriptor: PDFDict | undefined): Uint8Array | undefined {
  if (!descriptor) return undefined;
  for (const key of ["FontFile2", "FontFile3", "FontFile"]) {
    const s = descriptor.lookupMaybe(n(key), PDFStream);
    if (s) return streamBytes(s);
  }
  return undefined;
}

/** Resolved items of a PDF array (indirect references followed). */
export function arrayItems(arr: PDFArray): unknown[] {
  return Array.from({ length: arr.size() }, (_, i) => arr.lookup(i));
}

function parseCidWidths(w: PDFArray | undefined): Map<number, number> {
  const widths = new Map<number, number>();
  if (!w) return widths;
  const items = arrayItems(w);
  for (let i = 0; i < items.length; ) {
    const first = num(items[i]);
    const next = items[i + 1];
    if (next instanceof PDFArray) {
      arrayItems(next).forEach((x, j) => widths.set(first + j, num(x)));
      i += 2;
    } else {
      const last = num(next);
      const width = num(items[i + 2]);
      for (let c = first; c <= last; c++) widths.set(c, width);
      i += 3;
    }
  }
  return widths;
}

export function loadFont(dict: PDFDict, resourceName: string): PdfFont {
  const subtype = nameOf(dict.lookup(n("Subtype")));
  const baseFont = nameOf(dict.lookup(n("BaseFont"))) ?? resourceName;
  const toUnicodeStream = dict.lookupMaybe(n("ToUnicode"), PDFStream);
  let toUnicode: Map<number, string> | undefined;
  if (toUnicodeStream) {
    try {
      toUnicode = parseToUnicodeCMap(new TextDecoder("latin1").decode(streamBytes(toUnicodeStream)));
    } catch {
      toUnicode = undefined;
    }
  }

  if (subtype === "Type0") {
    const descendants = dict.lookupMaybe(n("DescendantFonts"), PDFArray);
    const cid = descendants?.lookupMaybe(0, PDFDict);
    const defaultWidth = num(cid?.lookup(n("DW")), 1000);
    const widths = parseCidWidths(cid?.lookupMaybe(n("W"), PDFArray));
    // Word and other tools often write a wrong ToUnicode map for shaped
    // scripts (Khmer, Thai, Indic…). With Identity CID→GID, the embedded
    // font's own cmap + GSUB tables tell us what each glyph really is, so
    // prefer them and fall back to ToUnicode only when they cannot help.
    let glyphMap: Map<number, string> | undefined;
    const cidToGid = cid?.lookup(n("CIDToGIDMap"));
    const identityGids = !cidToGid || nameOf(cidToGid) === "Identity";
    const bytes = identityGids ? fontFileBytes(cid?.lookupMaybe(n("FontDescriptor"), PDFDict)) : undefined;
    if (bytes) {
      try {
        const fromSubset = buildGlyphUnicodeMap(bytes);
        // Subset fonts often lack cmap entries for glyphs only reached via
        // shaping. A reference table built from the complete font (same
        // glyph ids) fills those gaps.
        const reference = referenceGlyphMap(baseFont, fromSubset.numGlyphs);
        glyphMap = reference ? new Map([...fromSubset.map, ...reference]) : fromSubset.map;
      } catch {
        glyphMap = undefined;
      }
    }
    const usable = (s: string | undefined) => !!s && !/[\uE000-\uF8FF]/.test(s);
    return {
      name: baseFont,
      decode(bytes) {
        const out: DecodedChar[] = [];
        for (let i = 0; i + 1 < bytes.length; i += 2) {
          const code = (bytes[i] << 8) | bytes[i + 1];
          const fromFont = glyphMap?.get(code);
          const text = usable(fromFont) ? fromFont! : (toUnicode?.get(code) ?? fromFont ?? "");
          out.push({ code, width: widths.get(code) ?? defaultWidth, text, isSpace: false });
        }
        return out;
      },
    };
  }

  // Simple fonts (Type1, TrueType, Type3)
  const firstChar = num(dict.lookup(n("FirstChar")), 0);
  const widthsArr = dict.lookupMaybe(n("Widths"), PDFArray);
  const widthList = widthsArr ? arrayItems(widthsArr).map((o) => num(o)) : [];
  const descriptor = dict.lookupMaybe(n("FontDescriptor"), PDFDict);
  const missingWidth = num(descriptor?.lookup(n("MissingWidth")), 500);

  const differences = new Map<number, string>();
  const enc = dict.lookup(n("Encoding"));
  if (enc instanceof PDFDict) {
    const diffs = enc.lookupMaybe(n("Differences"), PDFArray);
    if (diffs) {
      let code = 0;
      for (const v of arrayItems(diffs)) {
        if (v instanceof PDFNumber) code = v.asNumber();
        else if (v instanceof PDFName) {
          const u = glyphNameToUnicode(v.decodeText());
          if (u !== undefined) differences.set(code, u);
          code++;
        }
      }
    }
  }

  return {
    name: baseFont,
    decode(bytes) {
      const out: DecodedChar[] = [];
      for (const code of bytes) {
        const text = toUnicode?.get(code) ?? differences.get(code) ?? decodeWinAnsi(code);
        const w = widthList[code - firstChar];
        out.push({ code, width: w ?? missingWidth, text, isSpace: code === 32 });
      }
      return out;
    },
  };
}
