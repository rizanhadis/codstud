import Link from "next/link";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { PublicHeader } from "@/components/PublicHeader";
import { PublicFooter } from "@/components/PublicFooter";

export const metadata = {
  title: "Kebijakan Privasi (UU PDP)",
};

export default function PrivacyPolicyPage() {
  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <PublicHeader />
      <main className="flex-1 py-8 sm:py-12">
        <div className="mx-auto max-w-3xl px-4 sm:px-6">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-blue-600 hover:text-blue-700"
          >
            <ArrowLeft className="h-4 w-4" />
            Kembali ke Beranda
          </Link>

          <article className="mt-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
            <div className="inline-flex items-center gap-2 rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
              <ShieldCheck className="h-4 w-4" />
              Kepatuhan UU No. 27 Tahun 2022 (UU PDP)
            </div>

            <h1 className="mt-4 text-2xl font-extrabold text-slate-900 sm:text-3xl">
              Kebijakan Privasi &amp; Pelindungan Data Anak CodStud
            </h1>
            <p className="mt-2 text-xs text-slate-500">
              Terakhir diperbarui: 14 Desember 2026 &bull; Zona Waktu WIB
            </p>

            <div className="mt-6 space-y-5 text-sm leading-relaxed text-slate-700">
              <section>
                <h2 className="text-base font-bold text-slate-900">
                  1. Persetujuan Orang Tua / Wali (Pasal 25 UU PDP)
                </h2>
                <p className="mt-1.5">
                  Seluruh pendaftaran kelas coding dan AI untuk anak di CodStud wajib dilakukan atau disetujui secara eksplisit oleh <strong>orang tua atau wali yang sah</strong>. Dengan mencentang persetujuan pada formulir pendaftaran, Anda menyatakan memiliki kewenangan hukum sebagai orang tua/wali atas pemrosesan data pribadi anak.
                </p>
              </section>

              <section>
                <h2 className="text-base font-bold text-slate-900">
                  2. Data Pribadi yang Dikumpulkan
                </h2>
                <ul className="mt-1.5 list-disc space-y-1 pl-5">
                  <li>
                    <strong>Data Orang Tua/Wali</strong>: nama lengkap, nomor WhatsApp, alamat email, dan domisili.
                  </li>
                  <li>
                    <strong>Data Anak (Peserta)</strong>: nama anak, rentang usia, nama sekolah, nomor WhatsApp anak (jika diisi secara sukarela), serta kesiapan dasar penggunaan komputer/coding.
                  </li>
                  <li>
                    <strong>Data Transaksi &amp; Kehadiran</strong>: pilihan jadwal sesi, status pembayaran, catatan tindak lanjut (follow-up), dan riwayat kehadiran kelas.
                  </li>
                  <li>
                    <strong>Data Analitik Non-Pribadi</strong>: parameter kampanye (UTM) dan ID sesi kunjungan anonim untuk mengukur efektivitas halaman pendaftaran tanpa mengirimkan data pribadi (PII) ke pelacak iklan pihak ketiga.
                  </li>
                </ul>
              </section>

              <section>
                <h2 className="text-base font-bold text-slate-900">
                  3. Tujuan Pemrosesan Data
                </h2>
                <p className="mt-1.5">
                  Data digunakan secara terbatas untuk verifikasi kuota sesi, pengiriman konfirmasi pendaftaran dan pengingat jadwal H-1 melalui WhatsApp atau email, pelaksanaan kelas &amp; absensi, serta pemrosesan pembayaran kelas berbayar.
                </p>
              </section>

              <section>
                <h2 className="text-base font-bold text-slate-900">
                  4. Keamanan, Penyimpanan, &amp; Akses Terbatas
                </h2>
                <p className="mt-1.5">
                  Data peserta disimpan pada basis data terenkripsi dengan kontrol akses baris (<em>Row Level Security</em>). Pengunjung publik tidak dapat membaca data pendaftaran peserta lain, dan setiap persetujuan orang tua dicatat waktu serta versinya sebagai jejak audit.
                </p>
              </section>

              <section>
                <h2 className="text-base font-bold text-slate-900">
                  5. Hak Subjek Data Orang Tua / Wali
                </h2>
                <p className="mt-1.5">
                  Sesuai UU PDP, orang tua/wali berhak mengakses, memperbaiki, menarik persetujuan, atau meminta penghapusan data pribadi anak dengan menghubungi tim admin CodStud melalui tautan WhatsApp resmi yang tertera pada konfirmasi pendaftaran Anda.
                </p>
              </section>
            </div>
          </article>
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}
