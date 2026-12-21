import Link from "next/link";
import { BarChart3 } from "lucide-react";
import { AdminShell } from "@/components/AdminShell";
import { requireAdminPage } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

export default async function AdminAnalyticsPlaceholderPage() {
  const admin = await requireAdminPage();
  return (
    <AdminShell admin={admin}>
      <div className="rounded-2xl border border-slate-800 bg-slate-900 p-8 text-center">
        <BarChart3 className="mx-auto h-10 w-10 text-blue-500" />
        <h1 className="mt-4 text-xl font-bold text-white">Analitik &amp; Tracker (Tahap 4)</h1>
        <p className="mx-auto mt-2 max-w-md text-sm text-slate-400">
          Funnel Sales Page View &gt; Checkout Page View &gt; Order &gt; Paid, tabel per checkout page, serta modal Embed &amp; Install Tracker akan dibangun pada Tahap 4 setelah Anda menyetujui Tahap 3.
        </p>
        <Link
          href="/admin/order"
          className="mt-5 inline-flex rounded-xl bg-blue-600 px-4 py-2 text-sm font-bold text-white hover:bg-blue-500"
        >
          Kembali ke Manajemen Order
        </Link>
      </div>
    </AdminShell>
  );
}
