import Link from "next/link";
import { LayoutDashboard } from "lucide-react";
import { CodStudLogo } from "@/components/CodStudLogo";

export function PublicHeader() {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-6">
        <CodStudLogo variant="light" href="/" />
        <nav className="flex items-center gap-3 sm:gap-5 text-sm font-medium text-slate-600">
          <Link href="/" className="hover:text-blue-600 transition-colors">
            Program Kelas
          </Link>
          <Link
            href="/kebijakan-privasi"
            className="hidden sm:inline hover:text-blue-600 transition-colors"
          >
            Kebijakan Privasi
          </Link>
          <Link
            href="/admin/order"
            className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-bold text-blue-700 transition-colors hover:bg-blue-600 hover:text-white sm:text-sm"
          >
            <LayoutDashboard className="h-4 w-4" />
            <span>Dashboard</span>
          </Link>
        </nav>
      </div>
    </header>
  );
}
