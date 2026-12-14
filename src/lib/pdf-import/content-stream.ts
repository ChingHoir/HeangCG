/**
 * Minimal PDF content-stream tokenizer.
 *
 * Only what is needed to read text positions and filled rectangles:
 * numbers, names, strings, arrays, dictionaries and operators. Inline images
 * (BI … ID … EI) are skipped.
 */

export type Operand =
  | number
  | boolean
  | null
  | { kind: "name"; value: string }
  | { kind: "string"; bytes: Uint8Array }
  | Operand[]
  | { kind: "dict"; value: Record<string, Operand> };

export interface Operation {
  op: string;
  args: Operand[];
}

const WHITESPACE = new Set([0x00, 0x09, 0x0a, 0x0c, 0x0d, 0x20]);
const DELIMITERS = new Set([0x28, 0x29, 0x3c, 0x3e, 0x5b, 0x5d, 0x7b, 0x7d, 0x2f, 0x25]);

function isRegular(c: number): boolean {
  return !WHITESPACE.has(c) && !DELIMITERS.has(c);
}

type Token =
  | { t: "num"; v: number }
  | { t: "name"; v: string }
  | { t: "str"; v: Uint8Array }
  | { t: "kw"; v: string }
  | { t: "["; }
  | { t: "]"; }
  | { t: "<<"; }
  | { t: ">>"; };

class Lexer {
  pos = 0;
  private readonly src: Uint8Array;
  constructor(src: Uint8Array) {
    this.src = src;
  }

  private skipSpace(): void {
    const s = this.src;
    while (this.pos < s.length) {
      const c = s[this.pos];
      if (WHITESPACE.has(c)) {
        this.pos++;
      } else if (c === 0x25) {
        // comment until EOL
        while (this.pos < s.length && s[this.pos] !== 0x0a && s[this.pos] !== 0x0d) this.pos++;
      } else {
        break;
      }
    }
  }

  next(): Token | null {
    this.skipSpace();
    const s = this.src;
    if (this.pos >= s.length) return null;
    const c = s[this.pos];

    if (c === 0x5b) { this.pos++; return { t: "[" }; }
    if (c === 0x5d) { this.pos++; return { t: "]" }; }
    if (c === 0x3c && s[this.pos + 1] === 0x3c) { this.pos += 2; return { t: "<<" }; }
    if (c === 0x3e && s[this.pos + 1] === 0x3e) { this.pos += 2; return { t: ">>" }; }
    if (c === 0x28) return { t: "str", v: this.readLiteralString() };
    if (c === 0x3c) return { t: "str", v: this.readHexString() };
    if (c === 0x2f) {
      this.pos++;
      const start = this.pos;
      while (this.pos < s.length && isRegular(s[this.pos])) this.pos++;
      const raw = latin1(s.subarray(start, this.pos));
      return { t: "name", v: raw.replace(/#([0-9a-fA-F]{2})/g, (_, h: string) => String.fromCharCode(parseInt(h, 16))) };
    }
    if (c === 0x7b || c === 0x7d || c === 0x29 || c === 0x3e) {
      // stray delimiter; skip it
      this.pos++;
      return this.next();
    }

    const start = this.pos;
    while (this.pos < s.length && isRegular(s[this.pos])) this.pos++;
    const word = latin1(s.subarray(start, this.pos));
    if (/^[+-]?(\d+\.?\d*|\.\d+)$/.test(word)) return { t: "num", v: parseFloat(word) };
    return { t: "kw", v: word };
  }

  private readLiteralString(): Uint8Array {
    const s = this.src;
    this.pos++; // (
    const out: number[] = [];
    let depth = 1;
    while (this.pos < s.length) {
      const c = s[this.pos++];
      if (c === 0x5c) {
        const n = s[this.pos++];
        switch (n) {
          case 0x6e: out.push(0x0a); break; // n
          case 0x72: out.push(0x0d); break; // r
          case 0x74: out.push(0x09); break; // t
          case 0x62: out.push(0x08); break; // b
          case 0x66: out.push(0x0c); break; // f
          case 0x0d:
            if (s[this.pos] === 0x0a) this.pos++;
            break;
          case 0x0a: break;
          default:
            if (n >= 0x30 && n <= 0x37) {
              let oct = n - 0x30;
              for (let i = 0; i < 2 && s[this.pos] >= 0x30 && s[this.pos] <= 0x37; i++) {
                oct = oct * 8 + (s[this.pos++] - 0x30);
              }
              out.push(oct & 0xff);
            } else {
              out.push(n);
            }
        }
      } else if (c === 0x28) {
        depth++;
        out.push(c);
      } else if (c === 0x29) {
        depth--;
        if (depth === 0) break;
        out.push(c);
      } else {
        out.push(c);
      }
    }
    return Uint8Array.from(out);
  }

  private readHexString(): Uint8Array {
    const s = this.src;
    this.pos++; // <
    let hex = "";
    while (this.pos < s.length && s[this.pos] !== 0x3e) {
      const c = s[this.pos++];
      if (!WHITESPACE.has(c)) hex += String.fromCharCode(c);
    }
    this.pos++; // >
    if (hex.length % 2) hex += "0";
    const out = new Uint8Array(hex.length / 2);
    for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.substr(i * 2, 2), 16);
    return out;
  }

  /** Skip inline image data after the ID operator, up to and including EI. */
  skipInlineImage(): void {
    const s = this.src;
    this.pos++; // single whitespace after ID
    while (this.pos < s.length - 1) {
      if (
        s[this.pos] === 0x45 &&
        s[this.pos + 1] === 0x49 &&
        WHITESPACE.has(s[this.pos - 1]) &&
        (this.pos + 2 >= s.length || WHITESPACE.has(s[this.pos + 2]))
      ) {
        this.pos += 2;
        return;
      }
      this.pos++;
    }
    this.pos = s.length;
  }
}

function latin1(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i++) out += String.fromCharCode(bytes[i]);
  return out;
}

/** Parse a content stream into a flat list of operations. */
export function parseContentStream(src: Uint8Array): Operation[] {
  const lexer = new Lexer(src);
  const ops: Operation[] = [];
  const stack: Operand[] = [];

  const readValue = (tok: Token): Operand => {
    switch (tok.t) {
      case "num": return tok.v;
      case "name": return { kind: "name", value: tok.v };
      case "str": return { kind: "string", bytes: tok.v };
      case "kw":
        if (tok.v === "true") return true;
        if (tok.v === "false") return false;
        return null;
      case "[": {
        const arr: Operand[] = [];
        for (let t = lexer.next(); t && t.t !== "]"; t = lexer.next()) arr.push(readValue(t));
        return arr;
      }
      case "<<": {
        const dict: Record<string, Operand> = {};
        for (let t = lexer.next(); t && t.t !== ">>"; t = lexer.next()) {
          if (t.t !== "name") continue;
          const valTok = lexer.next();
          if (!valTok) break;
          dict[t.v] = readValue(valTok);
        }
        return { kind: "dict", value: dict };
      }
      default:
        return null;
    }
  };

  for (let tok = lexer.next(); tok; tok = lexer.next()) {
    if (tok.t === "kw" && tok.v !== "true" && tok.v !== "false" && tok.v !== "null") {
      if (tok.v === "BI") {
        // inline image dictionary follows until ID
        for (let t = lexer.next(); t && !(t.t === "kw" && t.v === "ID"); t = lexer.next()) { /* skip */ }
        lexer.skipInlineImage();
        stack.length = 0;
        continue;
      }
      ops.push({ op: tok.v, args: stack.splice(0) });
    } else {
      stack.push(readValue(tok));
    }
  }
  return ops;
}

export function isName(v: Operand | undefined): v is { kind: "name"; value: string } {
  return typeof v === "object" && v !== null && !Array.isArray(v) && v.kind === "name";
}

export function isString(v: Operand | undefined): v is { kind: "string"; bytes: Uint8Array } {
  return typeof v === "object" && v !== null && !Array.isArray(v) && v.kind === "string";
}
