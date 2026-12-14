import type { Metadata } from "next";
import { Suspense } from "react";
import { safeNext } from "@/lib/safe-redirect";
import { AuthForm } from "../../auth-form";

export const metadata: Metadata = { title: "Administrator sign in" };

async function AdminLoginForm({ searchParams }: { searchParams: PageProps<"/admin/login">["searchParams"] }) {
  const params = await searchParams;
  const next = typeof params.next === "string" ? safeNext(params.next) : "/admin";
  return <AuthForm mode="login" next={next} hideSignup />;
}

export default function AdminLoginPage({ searchParams }: PageProps<"/admin/login">) {
  return (
    <>
      <p className="mb-2 text-sm font-bold uppercase tracking-widest text-brand">Restricted area</p>
      <h1 className="mb-2 text-2xl font-bold">Administrator sign in</h1>
      <p className="mb-6 text-sm text-muted">Use an existing administrator account to manage lessons and questions.</p>
      <Suspense fallback={<AuthForm mode="login" next="/admin" hideSignup />}>
        <AdminLoginForm searchParams={searchParams} />
      </Suspense>
    </>
  );
}
