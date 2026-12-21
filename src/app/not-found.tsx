import Link from "next/link";
import { PublicHeader } from "@/components/PublicHeader";
import { PublicFooter } from "@/components/PublicFooter";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <PublicHeader />
      <main className="flex flex-1 flex-col items-center justify-center px-4 py-16 text-center">
        <p className="text-sm font-bold uppercase tracking-wider text-blue-600">404</p>
        <h1 className="mt-2 text-2xl font-extrabold text-slate-900">
          Halaman Tidak Ditemukan
        </h1>
        <p className="mt-2 max-w-md text-sm text-slate-600">
          Program atau halaman yang Anda cari mungkin sudah tidak aktif atau alamat URL salah.
        </p>
        <Link
          href="/"
          className="mt-6 inline-flex rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-blue-700"
        >
          Kembali ke Beranda CodStud
        </Link>
      </main>
      <PublicFooter />
    </div>
  );
}
