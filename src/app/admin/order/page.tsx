import { AdminShell } from "@/components/AdminShell";
import { OrdersManager } from "@/components/admin/OrdersManager";
import { requireAdminPage } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

export default async function AdminOrdersPage() {
  const admin = await requireAdminPage();
  return (
    <AdminShell admin={admin}>
      <OrdersManager />
    </AdminShell>
  );
}
