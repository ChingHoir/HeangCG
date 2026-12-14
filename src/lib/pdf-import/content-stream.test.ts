import { describe, expect, it } from "vitest";
import { isName, isString, parseContentStream } from "./content-stream.ts";
import { parseToUnicodeCMap } from "./fonts.ts";

const enc = (s: string) => new TextEncoder().encode(s);

describe("parseContentStream", () => {
  it("reads operators with their operands", () => {
    const ops = parseContentStream(enc("BT /F4 12 Tf 1 0 0 1 87.8 297.9 Tm <0273>Tj [(A) -250 (B)] TJ ET"));
    expect(ops.map((o) => o.op)).toEqual(["BT", "Tf", "Tm", "Tj", "TJ", "ET"]);
    const [font, size] = ops[1].args;
    expect(isName(font) && font.value).toBe("F4");
    expect(size).toBe(12);
    expect(ops[2].args).toEqual([1, 0, 0, 1, 87.8, 297.9]);
    const hex = ops[3].args[0];
    expect(isString(hex) && [...hex.bytes]).toEqual([0x02, 0x73]);
    const arr = ops[4].args[0] as unknown[];
    expect(arr).toHaveLength(3);
  });

  it("handles escapes, nested parentheses, dictionaries and comments", () => {
    const ops = parseContentStream(enc("/P <</MCID 3>> BDC % comment\n(a\\(b\\)c \\101) Tj EMC"));
    expect(ops.map((o) => o.op)).toEqual(["BDC", "Tj", "EMC"]);
    const s = ops[1].args[0];
    expect(isString(s) && new TextDecoder().decode(s.bytes)).toBe("a(b)c A");
  });

  it("skips inline images", () => {
    const ops = parseContentStream(enc("q BI /W 1 /H 1 ID \x00\xff EI Q"));
    expect(ops.map((o) => o.op)).toEqual(["q", "Q"]);
  });
});

describe("parseToUnicodeCMap", () => {
  it("reads bfchar and bfrange entries", () => {
    const map = parseToUnicodeCMap(`
      2 beginbfchar <0003> <0020> <0273> <17C1> endbfchar
      1 beginbfrange <0041> <0043> <0061> endbfrange
      1 beginbfrange <0100> <0101> [<00660066> <00660069>] endbfrange`);
    expect(map.get(0x03)).toBe(" ");
    expect(map.get(0x273)).toBe("េ");
    expect(map.get(0x42)).toBe("b");
    expect(map.get(0x101)).toBe("fi");
  });
});
