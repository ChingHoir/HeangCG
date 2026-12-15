"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Alert, Button, Field, inputClass } from "@/components/ui";

export function UpdatePasswordForm() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (password.length < 8) return setMessage("Use at least 8 characters.");
    if (password !== confirm) return setMessage("Passwords do not match.");
    setSaving(true); setMessage(null);
    const { error } = await createClient().auth.updateUser({ password });
    if (error) { setMessage(error.message); setSaving(false); return; }
    router.replace("/dashboard"); router.refresh();
  }
  return <form onSubmit={submit} className="space-y-4">
    {message && <Alert tone="bad">{message}</Alert>}
    <Field label="New password" htmlFor="password"><input id="password" type="password" autoComplete="new-password" className={inputClass} value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
    <Field label="Confirm password" htmlFor="confirm"><input id="confirm" type="password" autoComplete="new-password" className={inputClass} value={confirm} onChange={(e) => setConfirm(e.target.value)} /></Field>
    <Button className="w-full" disabled={saving}>{saving ? "Saving…" : "Set new password"}</Button>
  </form>;
}
