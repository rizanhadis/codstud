import { AdminShell } from "@/components/AdminShell";
import { AttendanceManager } from "@/components/admin/AttendanceManager";
import { requireAdminPage } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

export default async function AdminAttendancePage() {
  const admin = await requireAdminPage();
  return (
    <AdminShell admin={admin}>
      <AttendanceManager />
    </AdminShell>
  );
}
