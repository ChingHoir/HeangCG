"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireStaff } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";

type ActionResult = { error?: string; message?: string };
const idSchema = z.string().uuid();

async function targetId(value: string, currentId: string): Promise<string | null> {
  const parsed = idSchema.safeParse(value);
  if (!parsed.success) return null;
  if (parsed.data === currentId) return null;
  return parsed.data;
}

export async function setStudentDisabled(id: string, disabled: boolean): Promise<ActionResult> {
  const admin = await requireStaff();
  const userId = await targetId(id, admin.id);
  if (!userId) return { error: "You cannot change your own account here." };
  const { error } = await createAdminClient().auth.admin.updateUserById(userId, { ban_duration: disabled ? "876000h" : "none" });
  if (error) return { error: error.message };
  revalidatePath("/admin/students");
  return { message: disabled ? "Student account disabled." : "Student account enabled." };
}

export async function sendStudentPasswordReset(email: string): Promise<ActionResult> {
  await requireStaff();
  const origin = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "") ?? (() => "")();
  const fallback = await headers();
  const base = origin || `${fallback.get("x-forwarded-proto") ?? "http"}://${fallback.get("x-forwarded-host") ?? fallback.get("host")}`;
  const { error } = await createAdminClient().auth.resetPasswordForEmail(email, {
    redirectTo: `${base}/auth/confirm?next=/account/update-password`,
  });
  if (error) return { error: error.message };
  return { message: "Password reset email sent." };
}

export async function deleteStudent(id: string): Promise<ActionResult> {
  const admin = await requireStaff();
  const userId = await targetId(id, admin.id);
  if (!userId) return { error: "You cannot delete your own account here." };
  const { error } = await createAdminClient().auth.admin.deleteUser(userId);
  if (error) return { error: error.message };
  revalidatePath("/admin/students");
  return { message: "Student account deleted." };
}
