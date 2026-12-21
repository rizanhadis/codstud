import Link from "next/link";
import { CodStudLogo } from "@/components/CodStudLogo";

export function PublicFooter() {
  return (
    <footer className="border-t border-slate-200 bg-white">
      <div className="mx-auto flex max-w-5xl flex-col gap-4 px-4 py-8 text-sm text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="flex flex-col gap-1">
          <CodStudLogo variant="light" href="/" />
          <p className="text-xs text-slate-500">
            Kelas coding &amp; AI untuk anak dan remaja. Seluruh jadwal dalam zona waktu WIB.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-4 text-xs">
          <Link href="/admin/order" className="text-slate-600 hover:text-blue-600 hover:underline">
            Dashboard Admin
          </Link>
          <Link href="/kebijakan-privasi" className="text-blue-600 hover:underline">
            Kebijakan Privasi (UU PDP)
          </Link>
          <span>&copy; {new Date().getFullYear()} CodStud</span>
        </div>
      </div>
    </footer>
  );
}
