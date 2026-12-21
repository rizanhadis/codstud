import { AdminShell } from "@/components/AdminShell";
import { ProductsManager } from "@/components/admin/ProductsManager";
import { requireAdminPage } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

export default async function AdminProductsPage() {
  const admin = await requireAdminPage();
  return (
    <AdminShell admin={admin}>
      <ProductsManager />
    </AdminShell>
  );
}
