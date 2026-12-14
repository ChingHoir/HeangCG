import { ButtonLink } from "@/components/ui";

export default function NotFound() {
  return (
    <main id="main" className="mx-auto flex max-w-md flex-1 flex-col items-center justify-center px-5 py-16 text-center">
      <p className="text-sm font-semibold uppercase tracking-widest text-brand">404</p>
      <h1 className="mt-2 text-2xl font-bold">Page not found</h1>
      <p className="mt-2 text-muted">It may have been removed, or the link is wrong.</p>
      <ButtonLink href="/dashboard" className="mt-6">
        Back to lessons
      </ButtonLink>
    </main>
  );
}
