import { z } from "zod";
import { CHOICE_KEYS } from "@/lib/quiz";

const text = (max: number, label: string) =>
  z
    .string()
    .trim()
    .max(max, `${label} is too long (max ${max} characters).`);

export const lessonSchema = z.object({
  title: text(200, "Title").min(1, "Enter a title."),
  description: text(2000, "Description").default(""),
  position: z.coerce.number().int().min(-100000).max(100000).default(0),
  isPublished: z.boolean().default(true),
  allowStudy: z.boolean().default(true),
});
export type LessonInput = z.infer<typeof lessonSchema>;

/** Choices are re-keyed A, B, C… in order; empty ones are dropped. */
export const questionSchema = z
  .object({
    lessonId: z.string().uuid("Choose a lesson."),
    prompt: text(5000, "Question").min(1, "Enter the question."),
    choices: z.array(text(2000, "Choice")).max(CHOICE_KEYS.length),
    /** index into the non-empty choices */
    correctIndex: z.coerce.number().int().min(0, "Choose the correct answer."),
    explanation: text(5000, "Explanation").optional(),
    isActive: z.boolean().default(true),
  })
  .transform((q, ctx) => {
    const filled = q.choices.map((c, i) => ({ text: c, i })).filter((c) => c.text.length > 0);
    if (filled.length < 2) {
      ctx.addIssue({ code: "custom", path: ["choices"], message: "Enter at least two choices." });
      return z.NEVER;
    }
    const correct = filled.findIndex((c) => c.i === q.correctIndex);
    if (correct < 0) {
      ctx.addIssue({ code: "custom", path: ["correctIndex"], message: "The correct answer must be one of the filled-in choices." });
      return z.NEVER;
    }
    const choices = filled.map((c, i) => ({ key: CHOICE_KEYS[i], text: c.text }));
    return {
      lessonId: q.lessonId,
      prompt: q.prompt,
      choices,
      correctChoice: choices[correct].key,
      explanation: q.explanation ? q.explanation : null,
      isActive: q.isActive,
    };
  });
export type QuestionInput = z.output<typeof questionSchema>;

export const importQuestionSchema = z
  .object({
    number: z.number().int().nullable().optional(),
    prompt: text(5000, "Question").min(1, "A question is empty."),
    choices: z
      .array(z.object({ key: z.string(), text: text(2000, "Choice") }))
      .min(2, "Each question needs at least two choices.")
      .max(CHOICE_KEYS.length),
    correct: z.string().min(1, "Every imported question needs a correct answer."),
    explanation: text(5000, "Explanation").nullable().optional(),
  })
  .transform((q, ctx) => {
    const choices = q.choices.map((c, i) => ({ key: CHOICE_KEYS[i], text: c.text, originalKey: c.key }));
    const correct = choices.find((c) => c.originalKey === q.correct);
    if (!correct) {
      ctx.addIssue({ code: "custom", message: `Question ${q.number ?? ""}: the correct answer is not one of its choices.` });
      return z.NEVER;
    }
    return {
      number: q.number ?? null,
      prompt: q.prompt,
      choices: choices.map(({ key, text }) => ({ key, text })),
      correctChoice: correct.key,
      explanation: q.explanation || null,
    };
  });

export const importPayloadSchema = z.object({
  target: z.discriminatedUnion("mode", [
    z.object({ mode: z.literal("existing"), lessonId: z.string().uuid("Choose a lesson.") }),
    z.object({ mode: z.literal("new"), title: text(200, "Title").min(1, "Enter a lesson title."), description: text(2000, "Description").default("") }),
  ]),
  sourceName: text(200, "File name").default(""),
  questions: z.array(importQuestionSchema).min(1, "Select at least one question to import.").max(5000),
});
export type ImportPayload = z.input<typeof importPayloadSchema>;

/** Normalised text used to spot duplicates. */
export function fingerprint(prompt: string, choices: { text: string }[]): string {
  const norm = (s: string) => s.normalize("NFC").replace(/\s+/g, " ").trim().toLowerCase();
  return [norm(prompt), ...choices.map((c) => norm(c.text))].join("␟");
}
