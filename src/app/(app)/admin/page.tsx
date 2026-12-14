import type { Metadata } from "next";
import Link from "next/link";
import { LessonForm } from "@/components/admin/lesson-form";
import { Badge, ButtonLink, Card, EmptyState, PageHeader } from "@/components/ui";
import { requireStaff } from "@/lib/auth";
import { listLessons } from "@/lib/data";

export const metadata: Metadata = { title: "Manage lessons" };

export default async function AdminPage() {
  await requireStaff();
  const lessons = await listLessons();

  return (
    <>
      <PageHeader
        title="Lessons & questions"
        description="Create lessons, add or edit questions, and import question banks from PDF files."
        actions={<ButtonLink href="/admin/import">Import from PDF</ButtonLink>}
      />
      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <section aria-labelledby="lessons-heading">
          <h2 id="lessons-heading" className="sr-only">
            Lessons
          </h2>
          {lessons.length === 0 ? (
            <EmptyState title="No lessons yet">Create your first lesson, or import a PDF.</EmptyState>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-line bg-surface">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-line text-muted">
                  <tr>
                    <th scope="col" className="px-4 py-3 font-semibold">Order</th>
                    <th scope="col" className="px-4 py-3 font-semibold">Lesson</th>
                    <th scope="col" className="px-4 py-3 font-semibold">Questions</th>
                    <th scope="col" className="px-4 py-3 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {lessons.map((l) => (
                    <tr key={l.id} className="border-b border-line last:border-0">
                      <td className="px-4 py-3 text-muted">{l.position}</td>
                      <td className="px-4 py-3">
                        <Link href={`/admin/lessons/${l.id}`} className="font-semibold text-brand hover:underline">
                          {l.title}
                        </Link>
                      </td>
                      <td className="px-4 py-3">{l.questionCount}</td>
                      <td className="px-4 py-3">
                        {l.isPublished ? <Badge tone="good">Visible</Badge> : <Badge tone="neutral">Hidden</Badge>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
        <aside>
          <Card>
            <h2 className="mb-4 font-bold">New lesson</h2>
            <LessonForm />
          </Card>
        </aside>
      </div>
    </>
  );
}
