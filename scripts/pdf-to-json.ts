/**
 * Convert a question PDF to JSON (the same format the admin import accepts).
 *
 *   npm run pdf:json -- path/to/file.pdf [out.json]
 *
 * Prints a summary and any questions that need review.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { importQuestionsFromPdf } from "../src/lib/pdf-import/index.ts";

const [file, outFile] = process.argv.slice(2);
if (!file) {
  console.error("Usage: npm run pdf:json -- file.pdf [out.json]");
  process.exit(1);
}

const result = await importQuestionsFromPdf(new Uint8Array(readFileSync(file)));
const withAnswer = result.questions.filter((q) => q.correct).length;
const flagged = result.questions.filter((q) => q.warnings.length);

console.log(`Title:     ${result.title ?? "(none)"}`);
console.log(`Questions: ${result.questions.length} (${withAnswer} with a highlighted answer)`);
for (const w of result.warnings) console.log(`Warning:   ${w}`);
for (const q of flagged.slice(0, 30)) console.log(`  #${q.number} (p.${q.page}): ${q.warnings.join(" ")}`);
if (flagged.length > 30) console.log(`  … and ${flagged.length - 30} more`);

if (outFile) {
  writeFileSync(outFile, JSON.stringify(result, null, 2));
  console.log(`Wrote ${outFile}`);
}
