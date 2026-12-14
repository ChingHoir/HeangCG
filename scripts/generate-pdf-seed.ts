/**
 * Build one SQL file that creates the five supplied PDF lessons and imports
 * every question whose highlighted answer was detected.
 *
 * Run: npm run pdf:seed
 * Then paste supabase/seed_pdf_questions.sql into Supabase SQL Editor.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { importQuestionsFromPdf } from "../src/lib/pdf-import/index.ts";

const banks = [
  ["215(1).pdf", "Basic Sciences", "Review questions from 215(1).pdf", 1],
  ["78(2).pdf", "Health Care System", "Review questions from 78(2).pdf", 2],
  ["40(3).pdf", "Nursing Process", "Review questions from 40(3).pdf", 3],
  ["291(4).pdf", "Maternal, Neonatal & Child Health", "Review questions from 291(4).pdf", 4],
  ["840qcm.pdf", "Adults Medicine/Surgical Nursing", "Review questions from 840qcm.pdf", 5],
] as const;

function sql(value: string): string {
  return `'${value.replaceAll("'", "''")}'`;
}

const statements = [
  "-- Generated from the supplied PDFs. Run after all migrations.",
  "-- Questions without a highlighted answer are intentionally skipped for admin review.",
  "begin;",
];
let imported = 0;
let skipped = 0;

for (const [file, title, description, position] of banks) {
  const result = await importQuestionsFromPdf(new Uint8Array(readFileSync(resolve("..", file))));
  statements.push(
    `insert into public.lessons (title, description, position, is_published, allow_study)\n` +
      `select ${sql(title)}, ${sql(description)}, ${position}, true, true\n` +
      `where not exists (select 1 from public.lessons where title = ${sql(title)});`,
  );

  const rows: string[] = [];
  for (const question of result.questions) {
    if (!question.correct || question.choices.length < 2) {
      skipped++;
      continue;
    }
    const choices = JSON.stringify(question.choices);
    const source = `${file} #${question.number}`;
    rows.push(
      `((select id from public.lessons where title = ${sql(title)} order by created_at limit 1), ` +
        `${sql(question.prompt)}, ${sql(choices)}::jsonb, ${sql(question.correct)}, null, ${sql(source)}, ${question.number}, true)`,
    );
    imported++;
  }
  statements.push(
    "insert into public.questions (lesson_id, prompt, choices, correct_choice, explanation, source, source_number, is_active)\n" +
      `select row.* from (values\n${rows.join(",\n")}) as row(lesson_id, prompt, choices, correct_choice, explanation, source, source_number, is_active)\n` +
      "where not exists (select 1 from public.questions q where q.source = row.source);",
  );
}

statements.push("commit;", "");
const target = resolve("supabase", "seed_pdf_questions.sql");
writeFileSync(target, statements.join("\n\n"), "utf8");
console.log(`Wrote ${target}`);
console.log(`Questions ready to import: ${imported}. Skipped for review: ${skipped}.`);
