"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export interface StartQuizState {
  error?: string;
}

const schema = z.object({
  lessonId: z.string().uuid(),
  length: z.union([z.literal("all"), z.coerce.number().int().min(1).max(10000)]),
  replace: z.enum(["true", "false"]).default("false"),
});

export async function startQuiz(_prev: StartQuizState, formData: FormData): Promise<StartQuizState> {
  await requireUser();
  const parsed = schema.safeParse({
    lessonId: formData.get("lessonId"),
    length: formData.get("length"),
    replace: formData.get("replace") ?? undefined,
  });
  if (!parsed.success) return { error: "Choose how many questions you want." };

  const supabase = await createClient();
  const { data: attemptId, error } = await supabase.rpc("start_attempt", {
    p_lesson_id: parsed.data.lessonId,
    p_count: parsed.data.length === "all" ? null : parsed.data.length,
    p_replace: parsed.data.replace === "true",
  });
  if (error || !attemptId) return { error: error?.message ?? "Could not start the quiz. Please try again." };
  redirect(`/quiz/${attemptId}`);
}
