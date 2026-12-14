import { extractPdf } from "./extract.ts";
import { parseQuestions, type ParseResult } from "./parse-questions.ts";

export type { ParseResult, ParsedQuestion, ParsedChoice, ChoiceKey } from "./parse-questions.ts";

/** Extract multiple-choice questions (with highlighted answers) from a PDF. */
export async function importQuestionsFromPdf(bytes: Uint8Array): Promise<ParseResult> {
  const pages = await extractPdf(bytes);
  return parseQuestions(pages);
}
