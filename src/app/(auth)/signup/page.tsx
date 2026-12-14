import type { Metadata } from "next";
import { AuthForm } from "../auth-form";

export const metadata: Metadata = { title: "Create account" };

export default function SignUpPage() {
  return (
    <>
      <h1 className="mb-6 text-2xl font-bold">Create your account</h1>
      <AuthForm mode="signup" />
    </>
  );
}
