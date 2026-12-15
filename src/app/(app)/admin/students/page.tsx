import type { Metadata } from "next";
import { StudentActions } from "@/components/admin/student-actions";
import { Badge, EmptyState, PageHeader } from "@/components/ui";
import { listAdminStudents } from "@/lib/admin-students";
import { requireStaff } from "@/lib/auth";

export const metadata: Metadata = { title: "Manage students" };

export default async function AdminStudentsPage() {
  await requireStaff();
  const students = await listAdminStudents();
  return (
    <>
      <PageHeader title="Students" description="View student progress, send password resets, and manage account access." />
      {students.length === 0 ? <EmptyState title="No student accounts yet." /> : (
        <div className="overflow-x-auto rounded-2xl border border-line bg-surface">
          <table className="w-full min-w-[58rem] text-left text-sm">
            <thead className="border-b border-line text-muted"><tr>
              <th className="px-4 py-3 font-semibold">Student</th><th className="px-4 py-3 font-semibold">Progress</th><th className="px-4 py-3 font-semibold">Best score</th><th className="px-4 py-3 font-semibold">Status</th><th className="px-4 py-3 font-semibold">Actions</th>
            </tr></thead>
            <tbody>{students.map((student) => <tr key={student.id} className="border-b border-line align-top last:border-0">
              <td className="px-4 py-4"><p className="font-semibold">{student.name}</p><p className="text-xs text-muted">{student.email}</p></td>
              <td className="px-4 py-4">{student.completed} completed <span className="text-muted">/ {student.quizzes} started</span></td>
              <td className="px-4 py-4">{student.bestScore === null ? "—" : `${student.bestScore}%`}</td>
              <td className="px-4 py-4"><Badge tone={student.disabled ? "bad" : "good"}>{student.disabled ? "Disabled" : "Active"}</Badge></td>
              <td className="px-4 py-4"><StudentActions id={student.id} email={student.email} disabled={student.disabled} /></td>
            </tr>)}</tbody>
          </table>
        </div>
      )}
    </>
  );
}
