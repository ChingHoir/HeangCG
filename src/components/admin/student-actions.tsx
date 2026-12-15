"use client";

import { useState, useTransition } from "react";
import { deleteStudent, sendStudentPasswordReset, setStudentDisabled } from "@/app/(app)/admin/students/actions";
import { Button } from "@/components/ui";

export function StudentActions({ id, email, disabled }: { id: string; email: string; disabled: boolean }) {
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<string | null>(null);
  const run = (work: () => Promise<{ error?: string; message?: string }>) => {
    startTransition(async () => {
      const result = await work();
      setMessage(result.error ?? result.message ?? null);
    });
  };
  return (
    <div className="flex flex-wrap gap-2">
      <Button variant="secondary" disabled={pending} onClick={() => run(() => sendStudentPasswordReset(email))}>
        Reset password
      </Button>
      <Button
        variant={disabled ? "secondary" : "danger"}
        disabled={pending}
        onClick={() => {
          const label = disabled ? "enable" : "disable";
          if (window.confirm(`Do you want to ${label} this student account?`)) run(() => setStudentDisabled(id, !disabled));
        }}
      >
        {disabled ? "Enable" : "Disable"}
      </Button>
      <Button
        variant="danger"
        disabled={pending}
        onClick={() => {
          if (window.confirm("Delete this student permanently? Their quiz history will also be deleted.")) run(() => deleteStudent(id));
        }}
      >
        Delete
      </Button>
      {message && <p role="status" className="basis-full text-xs text-muted">{message}</p>}
    </div>
  );
}
