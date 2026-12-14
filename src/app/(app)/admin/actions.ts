"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { requireStaff } from "@/lib/auth";
import { importQuestionsFromPdf, type ParseResult } from "@/lib/pdf-import";
import { createClient } from "@/lib/supabase/server";
import {
  fingerprint,
  importPayloadSchema,
  lessonSchema,
  questionSchema,
  type ImportPayload,
} from "@/lib/validation";

/*
 * Every action starts with requireStaff(): the role is checked on the
 * server, and RLS policies check it again in the database.
 */

export interface FormState {
  error?: string;
  fieldErrors?: Record<string, string>;
  message?: string;
}

const FK_VIOLATION = "23503";

function firstErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "form";
    out[key] ??= issue.message;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Lessons

function lessonFromForm(formData: FormData) {
  return lessonSchema.safeParse({
    title: formData.get("title"),
    description: formData.get("description") ?? "",
    position: formData.get("position") || 0,
    isPublished: formData.get("isPublished") === "on",
    allowStudy: formData.get("allowStudy") === "on",
  });
}

export async function createLesson(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireStaff();
  const parsed = lessonFromForm(formData);
  if (!parsed.success) return { fieldErrors: firstErrors(parsed.error) };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("lessons")
    .insert({
      title: parsed.data.title,
      description: parsed.data.description,
      position: parsed.data.position,
      is_published: parsed.data.isPublished,
      allow_study: parsed.data.allowStudy,
    })
    .select("id")
    .single();
  if (error) return { error: error.message };
  redirect(`/admin/lessons/${data.id}`);
}

export async function updateLesson(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireStaff();
  const id = z.string().uuid().safeParse(formData.get("id"));
  const parsed = lessonFromForm(formData);
  if (!id.success) return { error: "Unknown lesson." };
  if (!parsed.success) return { fieldErrors: firstErrors(parsed.error) };

  const supabase = await createClient();
  const { error } = await supabase
    .from("lessons")
    .update({
      title: parsed.data.title,
      description: parsed.data.description,
      position: parsed.data.position,
      is_published: parsed.data.isPublished,
      allow_study: parsed.data.allowStudy,
    })
    .eq("id", id.data);
  if (error) return { error: error.message };
  return { message: "Lesson saved." };
}

export async function deleteLesson(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireStaff();
  const id = z.string().uuid().safeParse(formData.get("id"));
  if (!id.success) return { error: "Unknown lesson." };

  const supabase = await createClient();
  const { error } = await supabase.from("lessons").delete().eq("id", id.data);
  if (error?.code === FK_VIOLATION) {
    return {
      error:
        "Students have taken quizzes from this lesson, so it cannot be deleted. Untick “Visible to students” to hide it instead.",
    };
  }
  if (error) return { error: error.message };
  redirect("/admin");
}

// ---------------------------------------------------------------------------
// Questions

function questionFromForm(formData: FormData) {
  return questionSchema.safeParse({
    lessonId: formData.get("lessonId"),
    prompt: formData.get("prompt"),
    choices: formData.getAll("choices").map(String),
    correctIndex: formData.get("correctIndex") ?? -1,
    explanation: formData.get("explanation") ?? undefined,
    isActive: formData.get("isActive") === "on",
  });
}

export async function saveQuestion(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireStaff();
  const parsed = questionFromForm(formData);
  if (!parsed.success) return { fieldErrors: firstErrors(parsed.error) };
  const q = parsed.data;
  const idRaw = formData.get("id");
  const supabase = await createClient();

  const row = {
    lesson_id: q.lessonId,
    prompt: q.prompt,
    choices: q.choices,
    correct_choice: q.correctChoice,
    explanation: q.explanation,
    is_active: q.isActive,
  };

  if (idRaw) {
    const id = z.string().uuid().safeParse(idRaw);
    if (!id.success) return { error: "Unknown question." };
    const { error } = await supabase.from("questions").update(row).eq("id", id.data);
    if (error) return { error: error.message };
  } else {
    const { error } = await supabase.from("questions").insert(row);
    if (error) return { error: error.message };
  }

  const next = formData.get("next") === "new" ? `/admin/lessons/${q.lessonId}/questions/new?saved=1` : `/admin/lessons/${q.lessonId}?saved=1`;
  redirect(next);
}

export async function deleteQuestion(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireStaff();
  const id = z.string().uuid().safeParse(formData.get("id"));
  const lessonId = z.string().uuid().safeParse(formData.get("lessonId"));
  if (!id.success || !lessonId.success) return { error: "Unknown question." };

  const supabase = await createClient();
  const { error } = await supabase.from("questions").delete().eq("id", id.data);
  if (error?.code === FK_VIOLATION) {
    const { error: hideError } = await supabase.from("questions").update({ is_active: false }).eq("id", id.data);
    if (hideError) return { error: hideError.message };
    redirect(`/admin/lessons/${lessonId.data}?hidden=1`);
  }
  if (error) return { error: error.message };
  redirect(`/admin/lessons/${lessonId.data}?deleted=1`);
}

const bulkSchema = z.object({
  lessonId: z.string().uuid(),
  ids: z.array(z.string().uuid()).min(1, "Select at least one question."),
  operation: z.enum(["move", "hide", "show", "delete"]),
  targetLessonId: z.string().uuid().optional(),
});

export async function bulkQuestions(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireStaff();
  const parsed = bulkSchema.safeParse({
    lessonId: formData.get("lessonId"),
    ids: formData.getAll("ids").map(String),
    operation: formData.get("operation"),
    targetLessonId: formData.get("targetLessonId") || undefined,
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { ids, operation, targetLessonId } = parsed.data;
  const supabase = await createClient();

  if (operation === "move") {
    if (!targetLessonId) return { error: "Choose the lesson to move the questions to." };
    const { error } = await supabase.from("questions").update({ lesson_id: targetLessonId }).in("id", ids);
    if (error) return { error: error.message };
    return { message: `Moved ${ids.length} question${ids.length === 1 ? "" : "s"}.` };
  }
  if (operation === "hide" || operation === "show") {
    const { error } = await supabase.from("questions").update({ is_active: operation === "show" }).in("id", ids);
    if (error) return { error: error.message };
    return { message: `${operation === "show" ? "Showed" : "Hid"} ${ids.length} question${ids.length === 1 ? "" : "s"}.` };
  }

  // delete: questions already used in quizzes are hidden instead
  let deleted = 0;
  let hidden = 0;
  for (const id of ids) {
    const { error } = await supabase.from("questions").delete().eq("id", id);
    if (!error) deleted++;
    else if (error.code === FK_VIOLATION) {
      const { error: hideError } = await supabase.from("questions").update({ is_active: false }).eq("id", id);
      if (hideError) return { error: hideError.message };
      hidden++;
    } else return { error: error.message };
  }
  return {
    message:
      `Deleted ${deleted} question${deleted === 1 ? "" : "s"}.` +
      (hidden ? ` ${hidden} already used in quizzes ${hidden === 1 ? "was" : "were"} hidden instead.` : ""),
  };
}

// ---------------------------------------------------------------------------
// Import

const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;

export type ParseState =
  | { status: "idle" }
  | { status: "error"; error: string }
  | { status: "parsed"; fileName: string; result: ParseResult };

const jsonImportSchema = z.object({
  title: z.string().nullable().optional(),
  questions: z.array(
    z.object({
      number: z.number().nullable().optional(),
      prompt: z.string(),
      choices: z.array(z.object({ key: z.string(), text: z.string() })),
      correct: z.string().nullable().optional(),
      explanation: z.string().nullable().optional(),
      warnings: z.array(z.string()).optional(),
    }),
  ),
});

/** Step 1 of the import: read a PDF (or JSON from `npm run pdf:json`). */
export async function parseImportFile(_prev: ParseState, formData: FormData): Promise<ParseState> {
  await requireStaff();
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { status: "error", error: "Choose a PDF file to import." };
  if (file.size > MAX_UPLOAD_BYTES) return { status: "error", error: "The file is larger than 8 MB." };

  const bytes = new Uint8Array(await file.arrayBuffer());
  const isPdf = String.fromCharCode(...bytes.subarray(0, 5)) === "%PDF-";
  const isJson = /\.json$/i.test(file.name) || file.type === "application/json";

  try {
    if (isPdf) {
      const result = await importQuestionsFromPdf(bytes);
      if (result.questions.length === 0) {
        return {
          status: "error",
          error:
            result.warnings[0] ??
            "No questions were found. The importer expects numbered questions with choices labelled A, B, C, D.",
        };
      }
      return { status: "parsed", fileName: file.name, result };
    }
    if (isJson) {
      const data = jsonImportSchema.parse(JSON.parse(new TextDecoder().decode(bytes)));
      const result: ParseResult = {
        title: data.title ?? null,
        warnings: [],
        questions: data.questions.map((q, i) => ({
          number: q.number ?? i + 1,
          prompt: q.prompt,
          choices: q.choices.map((c) => ({ key: c.key as ParseResult["questions"][number]["choices"][number]["key"], text: c.text })),
          correct: (q.correct ?? null) as ParseResult["questions"][number]["correct"],
          explanation: q.explanation ?? null,
          page: 0,
          warnings: q.warnings ?? [],
        })),
      };
      return { status: "parsed", fileName: file.name, result };
    }
    return { status: "error", error: "That file is not a PDF." };
  } catch (err) {
    console.error("Import parse failed", err);
    return { status: "error", error: "This file could not be read. Is it a valid, unencrypted PDF?" };
  }
}

export interface ImportResult {
  error?: string;
  lessonId?: string;
  inserted?: number;
  skipped?: number;
}

/** Step 2 of the import: save the reviewed questions. */
export async function saveImport(payload: ImportPayload): Promise<ImportResult> {
  await requireStaff();
  const parsed = importPayloadSchema.safeParse(payload);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { target, questions, sourceName } = parsed.data;
  const supabase = await createClient();

  let lessonId: string;
  if (target.mode === "new") {
    const { data, error } = await supabase
      .from("lessons")
      .insert({ title: target.title, description: target.description, is_published: false })
      .select("id")
      .single();
    if (error) return { error: error.message };
    lessonId = data.id;
  } else {
    lessonId = target.lessonId;
  }

  // Skip questions that are already in the lesson (e.g. a file imported twice).
  const existing = new Set<string>();
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase
      .from("questions")
      .select("prompt, choices")
      .eq("lesson_id", lessonId)
      .range(from, from + 999);
    if (error) return { error: error.message, lessonId };
    for (const q of data ?? []) existing.add(fingerprint(q.prompt, (q.choices as { text: string }[]) ?? []));
    if (!data || data.length < 1000) break;
  }

  const rows = [];
  let skipped = 0;
  for (const q of questions) {
    const fp = fingerprint(q.prompt, q.choices);
    if (existing.has(fp)) {
      skipped++;
      continue;
    }
    existing.add(fp);
    rows.push({
      lesson_id: lessonId,
      prompt: q.prompt,
      choices: q.choices,
      correct_choice: q.correctChoice,
      explanation: q.explanation,
      source: sourceName ? `${sourceName}${q.number !== null ? ` #${q.number}` : ""}` : null,
      source_number: q.number,
    });
  }

  for (let i = 0; i < rows.length; i += 250) {
    const { error } = await supabase.from("questions").insert(rows.slice(i, i + 250));
    if (error) return { error: `Saved ${i} questions, then failed: ${error.message}`, lessonId, inserted: i, skipped };
  }
  return { lessonId, inserted: rows.length, skipped };
}
