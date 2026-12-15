import type { Metadata } from "next";
import { UpdatePasswordForm } from "@/components/account/update-password-form";
import { requireUser } from "@/lib/auth";

export const metadata: Metadata = { title: "Set new password" };

export default async function UpdatePasswordPage() {
  await requireUser("/account/update-password");
  return <div className="mx-auto max-w-md"><h1 className="text-2xl font-bold">Set a new password</h1><p className="mb-6 mt-2 text-muted">Choose a new password for your account.</p><UpdatePasswordForm /></div>;
}
