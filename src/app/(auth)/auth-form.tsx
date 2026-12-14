"use client";

import Link from "next/link";
import { useActionState } from "react";
import { SubmitButton } from "@/components/submit-button";
import { Alert, Field, inputClass } from "@/components/ui";
import { signIn, signUp, type AuthFormState } from "./actions";

export function AuthForm({
  mode,
  next,
  notice,
  hideSignup = false,
}: {
  mode: "login" | "signup";
  next?: string;
  notice?: string;
  /** Used by the dedicated administrator login: only existing admins may use it. */
  hideSignup?: boolean;
}) {
  const [state, action] = useActionState<AuthFormState, FormData>(mode === "login" ? signIn : signUp, {});
  const errorId = state.error ? "auth-error" : undefined;

  if (state.message) {
    return (
      <div className="space-y-4">
        <Alert tone="good">
          <p className="font-semibold">Almost there!</p>
          <p className="mt-1">{state.message}</p>
        </Alert>
        <Link href="/login" className="block w-full rounded-lg bg-brand px-4 py-2.5 text-center text-sm font-semibold text-on-brand hover:bg-brand-strong">
          Go to sign in
        </Link>
      </div>
    );
  }

  return (
    <form action={action} className="space-y-4" noValidate aria-describedby={errorId}>
      {notice && <Alert tone="info">{notice}</Alert>}
      {state.error && (
        <div id="auth-error">
          <Alert tone="bad">{state.error}</Alert>
        </div>
      )}
      {next && <input type="hidden" name="next" value={next} />}
      {mode === "signup" && (
        <Field label="Full name" htmlFor="fullName">
          <input
            id="fullName"
            name="fullName"
            autoComplete="name"
            required
            defaultValue={state.fields?.fullName}
            className={inputClass}
          />
        </Field>
      )}
      <Field label="Email" htmlFor="email">
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          required
          defaultValue={state.fields?.email}
          className={inputClass}
        />
      </Field>
      <Field label="Password" htmlFor="password" hint={mode === "signup" ? "At least 8 characters." : undefined}>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete={mode === "login" ? "current-password" : "new-password"}
          required
          minLength={mode === "signup" ? 8 : undefined}
          className={inputClass}
        />
      </Field>
      <SubmitButton className="w-full" pendingLabel={mode === "login" ? "Signing in…" : "Creating account…"}>
        {mode === "login" ? "Sign in" : "Create account"}
      </SubmitButton>
      {!hideSignup && <p className="text-center text-sm text-muted">
        {mode === "login" ? (
          <>
            New here?{" "}
            <Link href="/signup" className="font-semibold text-brand hover:underline">
              Create an account
            </Link>
          </>
        ) : (
          <>
            Already have an account?{" "}
            <Link href="/login" className="font-semibold text-brand hover:underline">
              Sign in
            </Link>
          </>
        )}
      </p>}
    </form>
  );
}
