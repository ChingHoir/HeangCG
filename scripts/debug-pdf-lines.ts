/** Debug helper for new PDF layouts: prints text segments and highlight boxes.
 *   npm run pdf:debug -- file.pdf [zero-based page] */
import { readFileSync } from "node:fs";
import { extractPdf } from "../src/lib/pdf-import/extract.ts";
import { buildSegments } from "../src/lib/pdf-import/layout.ts";

const [file, pageArg] = process.argv.slice(2);
const pages = await extractPdf(new Uint8Array(readFileSync(file)));
const wanted = pageArg ? [Number(pageArg)] : pages.map((p) => p.page);
for (const p of pages.filter((pg) => wanted.includes(pg.page))) {
  console.log(`--- page ${p.page} (${p.glyphs.length} glyphs, ${p.rects.length} rects)`);
  for (const r of p.rects.filter((r) => r.color.join() !== "0,0,0" && r.color.join() !== "1,1,1")) {
    console.log(`RECT ${r.x0.toFixed(1)}-${r.x1.toFixed(1)} y ${r.y0.toFixed(1)}-${r.y1.toFixed(1)} ${r.color.join(",")}`);
  }
  for (const s of buildSegments(p)) console.log(`${s.x.toFixed(1).padStart(6)} ${s.y.toFixed(1).padStart(6)}  ${s.text}`);
}
