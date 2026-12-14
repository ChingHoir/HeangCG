import type { Metadata } from "next";
import { ImportWizard } from "@/components/admin/import-wizard";
import { PageHeader } from "@/components/ui";
import { requireStaff } from "@/lib/auth";
import { listLessons } from "@/lib/data";

export const metadata: Metadata = { title: "Import questions" };

export default async function ImportPage({ searchParams }: PageProps<"/admin/import">) {
  await requireStaff();
  const [sp, lessons] = await Promise.all([searchParams, listLessons()]);
  const requested = typeof sp.lesson === "string" ? sp.lesson : undefined;
  const defaultLessonId = lessons.some((l) => l.id === requested) ? requested : undefined;

  return (
    <>
      <PageHeader
        title="Import questions"
        description="Upload a question bank, check what was found, then add it to a lesson."
        back={{ href: "/admin", label: "Lessons" }}
      />
      <ImportWizard lessons={lessons.map((l) => ({ id: l.id, title: l.title }))} defaultLessonId={defaultLessonId} />
    </>
  );
}
