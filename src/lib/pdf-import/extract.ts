import { PDFArray, PDFDict, PDFDocument, PDFName, PDFNumber, PDFStream } from "pdf-lib";
import { isName, isString, parseContentStream, type Operand } from "./content-stream.ts";
import { arrayItems, loadFont, streamBytes, type PdfFont } from "./fonts.ts";

/** A single drawn glyph, in PDF user space (origin bottom-left). */
export interface Glyph {
  page: number;
  x: number;
  y: number;
  /** Advance width in user space. */
  width: number;
  /** Effective font size in user space. */
  size: number;
  text: string;
  /** Raw character code (glyph id for Identity-H fonts). */
  code: number;
  font: string;
  /** Draw order on the page. */
  seq: number;
}

/** A filled rectangle (e.g. a highlight behind a correct answer). */
export interface FilledRect {
  page: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  /** RGB in 0..1 */
  color: [number, number, number];
}

export interface ExtractedPage {
  page: number;
  width: number;
  height: number;
  glyphs: Glyph[];
  rects: FilledRect[];
}

type Matrix = [number, number, number, number, number, number];
const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];

function mul(m1: Matrix, m2: Matrix): Matrix {
  return [
    m1[0] * m2[0] + m1[1] * m2[2],
    m1[0] * m2[1] + m1[1] * m2[3],
    m1[2] * m2[0] + m1[3] * m2[2],
    m1[2] * m2[1] + m1[3] * m2[3],
    m1[4] * m2[0] + m1[5] * m2[2] + m2[4],
    m1[4] * m2[1] + m1[5] * m2[3] + m2[5],
  ];
}

function apply(m: Matrix, x: number, y: number): [number, number] {
  return [x * m[0] + y * m[2] + m[4], x * m[1] + y * m[3] + m[5]];
}

function nums(args: Operand[]): number[] {
  return args.filter((a): a is number => typeof a === "number");
}

function toRgb(values: number[]): [number, number, number] | null {
  if (values.length === 1) return [values[0], values[0], values[0]];
  if (values.length === 3) return [values[0], values[1], values[2]];
  if (values.length === 4) {
    const [c, m, y, k] = values;
    return [(1 - c) * (1 - k), (1 - m) * (1 - k), (1 - y) * (1 - k)];
  }
  return null;
}

const n = (s: string) => PDFName.of(s);

interface GraphicsState {
  ctm: Matrix;
  fill: [number, number, number];
}

class PageInterpreter {
  glyphs: Glyph[] = [];
  rects: FilledRect[] = [];
  private seq = 0;
  private readonly page: number;
  private readonly fontCache: Map<string, PdfFont>;

  constructor(page: number, fontCache: Map<string, PdfFont>) {
    this.page = page;
    this.fontCache = fontCache;
  }

  private getFont(resources: PDFDict | undefined, name: string): PdfFont | undefined {
    const fonts = resources?.lookupMaybe(n("Font"), PDFDict);
    const ref = fonts?.get(n(name));
    const key = ref ? ref.toString() : `missing:${name}`;
    if (this.fontCache.has(key)) return this.fontCache.get(key);
    const dict = fonts?.lookupMaybe(n(name), PDFDict);
    if (!dict) return undefined;
    const font = loadFont(dict, name);
    this.fontCache.set(key, font);
    return font;
  }

  run(content: Uint8Array, resources: PDFDict | undefined, baseCtm: Matrix, depth = 0): void {
    if (depth > 6) return;
    const ops = parseContentStream(content);
    const stack: GraphicsState[] = [];
    let gs: GraphicsState = { ctm: baseCtm, fill: [0, 0, 0] };
    let path: { x0: number; y0: number; x1: number; y1: number }[] = [];

    // text state
    let tm: Matrix = IDENTITY;
    let tlm: Matrix = IDENTITY;
    let font: PdfFont | undefined;
    let fontSize = 0;
    let charSpacing = 0;
    let wordSpacing = 0;
    let hScale = 1;
    let leading = 0;
    let rise = 0;

    const show = (bytes: Uint8Array) => {
      if (!font) return;
      for (const ch of font.decode(bytes)) {
        const trm = mul(mul([fontSize * hScale, 0, 0, fontSize, 0, rise], tm), gs.ctm);
        const size = Math.hypot(trm[2], trm[3]);
        const advance = ((ch.width / 1000) * fontSize + charSpacing + (ch.isSpace ? wordSpacing : 0)) * hScale;
        const [x1] = apply(mul(tm, gs.ctm), advance, 0);
        const [x0, y0] = apply(trm, 0, 0);
        this.glyphs.push({
          page: this.page,
          x: x0,
          y: y0,
          width: Math.abs(x1 - x0),
          size,
          text: ch.text,
          code: ch.code,
          font: font.name,
          seq: this.seq++,
        });
        tm = mul([1, 0, 0, 1, advance, 0], tm);
      }
    };

    const moveLine = (tx: number, ty: number) => {
      tlm = mul([1, 0, 0, 1, tx, ty], tlm);
      tm = tlm;
    };

    for (const { op, args } of ops) {
      switch (op) {
        case "q":
          stack.push({ ctm: gs.ctm, fill: gs.fill });
          break;
        case "Q":
          gs = stack.pop() ?? gs;
          break;
        case "cm": {
          const v = nums(args);
          if (v.length === 6) gs = { ...gs, ctm: mul(v as Matrix, gs.ctm) };
          break;
        }
        case "rg": case "g": case "k": case "sc": case "scn": {
          const rgb = toRgb(nums(args));
          if (rgb) gs = { ...gs, fill: rgb };
          break;
        }
        case "re": {
          const [x, y, w, h] = nums(args);
          const corners = [apply(gs.ctm, x, y), apply(gs.ctm, x + w, y + h)];
          path.push({
            x0: Math.min(corners[0][0], corners[1][0]),
            y0: Math.min(corners[0][1], corners[1][1]),
            x1: Math.max(corners[0][0], corners[1][0]),
            y1: Math.max(corners[0][1], corners[1][1]),
          });
          break;
        }
        case "f": case "F": case "f*": case "B": case "B*": case "b": case "b*":
          for (const r of path) this.rects.push({ page: this.page, ...r, color: gs.fill });
          path = [];
          break;
        case "n": case "S": case "s":
          path = [];
          break;
        case "BT":
          tm = IDENTITY;
          tlm = IDENTITY;
          break;
        case "Tf": {
          const [nameArg, sizeArg] = args;
          if (isName(nameArg)) font = this.getFont(resources, nameArg.value);
          fontSize = typeof sizeArg === "number" ? sizeArg : fontSize;
          break;
        }
        case "Tc": charSpacing = nums(args)[0] ?? 0; break;
        case "Tw": wordSpacing = nums(args)[0] ?? 0; break;
        case "Tz": hScale = (nums(args)[0] ?? 100) / 100; break;
        case "TL": leading = nums(args)[0] ?? 0; break;
        case "Ts": rise = nums(args)[0] ?? 0; break;
        case "Td": {
          const [tx, ty] = nums(args);
          moveLine(tx ?? 0, ty ?? 0);
          break;
        }
        case "TD": {
          const [tx, ty] = nums(args);
          leading = -(ty ?? 0);
          moveLine(tx ?? 0, ty ?? 0);
          break;
        }
        case "Tm": {
          const v = nums(args);
          if (v.length === 6) {
            tlm = v as Matrix;
            tm = tlm;
          }
          break;
        }
        case "T*":
          moveLine(0, -leading);
          break;
        case "Tj":
          if (isString(args[0])) show(args[0].bytes);
          break;
        case "'":
          moveLine(0, -leading);
          if (isString(args[0])) show(args[0].bytes);
          break;
        case '"': {
          const [aw, ac] = nums(args);
          wordSpacing = aw ?? wordSpacing;
          charSpacing = ac ?? charSpacing;
          moveLine(0, -leading);
          const s = args[2];
          if (isString(s)) show(s.bytes);
          break;
        }
        case "TJ": {
          const arr = args[0];
          if (!Array.isArray(arr)) break;
          for (const item of arr) {
            if (typeof item === "number") {
              tm = mul([1, 0, 0, 1, (-item / 1000) * fontSize * hScale, 0], tm);
            } else if (isString(item)) {
              show(item.bytes);
            }
          }
          break;
        }
        case "Do": {
          const nameArg = args[0];
          if (!isName(nameArg)) break;
          const xobjects = resources?.lookupMaybe(n("XObject"), PDFDict);
          const xobj = xobjects?.lookupMaybe(n(nameArg.value), PDFStream);
          if (!xobj) break;
          const subtype = xobj.dict.lookup(n("Subtype"));
          if (!(subtype instanceof PDFName) || subtype.decodeText() !== "Form") break;
          const matrixArr = xobj.dict.lookupMaybe(n("Matrix"), PDFArray);
          const matrix = matrixArr
            ? (arrayItems(matrixArr).map((v) => (v instanceof PDFNumber ? v.asNumber() : 0)) as Matrix)
            : IDENTITY;
          const xres = xobj.dict.lookupMaybe(n("Resources"), PDFDict) ?? resources;
          this.run(streamBytes(xobj), xres, mul(matrix, gs.ctm), depth + 1);
          break;
        }
        default:
          break;
      }
    }
  }
}

/** Read every page's glyphs and filled rectangles. */
export async function extractPdf(bytes: Uint8Array): Promise<ExtractedPage[]> {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
  const fontCache = new Map<string, PdfFont>();
  const pages: ExtractedPage[] = [];

  doc.getPages().forEach((page, index) => {
    const { width, height } = page.getSize();
    const interp = new PageInterpreter(index, fontCache);
    const contents = page.node.Contents();
    const streams: PDFStream[] = [];
    if (contents instanceof PDFStream) streams.push(contents);
    else if (contents instanceof PDFArray) {
      for (let i = 0; i < contents.size(); i++) {
        const s = contents.lookupMaybe(i, PDFStream);
        if (s) streams.push(s);
      }
    }
    // Concatenate content streams (they may split operators across streams).
    const parts = streams.map(streamBytes);
    const total = parts.reduce((sum, p) => sum + p.length + 1, 0);
    const merged = new Uint8Array(total);
    let offset = 0;
    for (const p of parts) {
      merged.set(p, offset);
      merged[offset + p.length] = 0x0a;
      offset += p.length + 1;
    }
    interp.run(merged, page.node.Resources(), IDENTITY);
    pages.push({ page: index, width, height, glyphs: interp.glyphs, rects: interp.rects });
  });

  return pages;
}
