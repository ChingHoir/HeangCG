import Link from "next/link";

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <div>
      <nav aria-label="Manage" className="mb-6 flex flex-wrap gap-x-4 gap-y-1 border-b border-line pb-3 text-sm">
        <span className="font-bold text-muted">Manage:</span>
        <Link href="/admin" className="font-semibold text-brand hover:underline">
          Lessons &amp; questions
        </Link>
        <Link href="/admin/import" className="font-semibold text-brand hover:underline">
          Import from PDF
        </Link>
        <Link href="/admin/students" className="font-semibold text-brand hover:underline">
          Students
        </Link>
      </nav>
      {children}
    </div>
  );
}
