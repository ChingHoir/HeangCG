import type { Metadata } from "next";
import { Suspense } from "react";
import { safeNext } from "@/lib/safe-redirect";
import { AuthForm } from "../auth-form";

export const metadata: Metadata = { title: "Sign in" };

const notices: Record<string, string> = {
  confirmed: "Your email is confirmed. Sign in to continue.",
  "confirm-failed": "That confirmation link is invalid or has expired. Try signing in, or sign up again.",
};

async function LoginFormWithParams({ searchParams }: { searchParams: PageProps<"/login">["searchParams"] }) {
  const params = await searchParams;
  const next = typeof params.next === "string" ? safeNext(params.next) : undefined;
  const notice = typeof params.notice === "string" ? notices[params.notice] : undefined;
  return <AuthForm mode="login" next={next} notice={notice} />;
}

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <>
      <h1 className="mb-6 text-2xl font-bold">Sign in</h1>
      <Suspense fallback={<AuthForm mode="login" />}>
        <LoginFormWithParams searchParams={searchParams} />
      </Suspense>
    </>
  );
}
