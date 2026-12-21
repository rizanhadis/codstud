# CodStud — Sistem Pendaftaran Kelas Coding Anak & Manajemen Order

Aplikasi web produksi berbasis **Next.js (App Router) + TypeScript**, **Tailwind CSS**, dan **Supabase (PostgreSQL, Auth, Row Level Security, Realtime)** untuk mengelola halaman penjualan kelas coding anak (`/ai-day`, dll.), formulir pendaftaran dinamis yang dapat di-embed, manajemen order & sesi dengan penguncian kuota transaksi, analitik funnel, serta integrasi pembayaran Midtrans, WhatsApp, Email, dan Google Sheets.

## Bahasa, Zona Waktu, & Mata Uang
- **Bahasa Antarmuka**: Bahasa Indonesia
- **Zona Waktu**: WIB (`Asia/Jakarta`)
- **Mata Uang**: Rupiah (`IDR` / `Rp`)

---

## Struktur Halaman & API (Rencana Arsitektur)

### 1. Halaman Publik
- `/` — Beranda CodStud, daftar kelas aktif dari database, dan tautan pendaftaran.
- `/[slug]` (contoh `/ai-day`) — Sales page per produk: poster, deskripsi, daftar benefit, daftar jadwal sesi beserta sisa kuota, tombol **"Daftar Sekarang"**, serta pencatatan `sales_page_view`.
- `/checkout/[checkoutSlug]` — Halaman checkout mobile-first berisi form pendaftaran dinamis dari database (`product_form_fields`), dukungan `?embed=1` untuk iframe, validasi nomor Indonesia (`08`/`62`/`+62`), persetujuan UU PDP, anti-spam, serta pelacakan `checkout_page_view`, UTM, Meta Pixel, dan GA4 (tanpa mengirim PII).
- `/embed/form/[checkoutSlug]` — Versi embed khusus form saja (dipakai tombol *Embed Form* di analitik).
- `/sukses/[orderNumber]` — Halaman sukses setelah daftar: nomor order, ringkasan jadwal (WIB), status pembayaran (atau tombol bayar Midtrans Snap untuk produk berbayar), dan tombol chat WhatsApp admin. Dilindungi `receipt_token` tervalidasi server sehingga publik tidak bisa mengintip order orang lain.
- `/kebijakan-privasi` — Kebijakan Privasi sesuai UU No. 27 Tahun 2022 tentang Pelindungan Data Pribadi (UU PDP), khususnya pemrosesan data anak dengan persetujuan orang tua/wali.

### 2. Dashboard Admin (Tema Gelap, Wajib Login)
- `/admin/login` — Login admin via Supabase Auth.
- `/admin/produk` — Tambah, ubah, nonaktifkan produk; kelola harga, HPP, inventaris/kuota, sesi jadwal (`sessions`), konfigurasi pilihan & field form (`product_form_fields`), serta link/checkout page (`checkout_pages`).
- `/admin/analitik` — Analitik funnel per produk (`Sales Page View > Checkout Page View > Order > Paid`), filter tanggal (default 30 Hari Terakhir), tabel performa per checkout page, dan modal **Lihat Order**, **Lihat Halaman**, **Embed Checkout Page**, **Embed Form**, **Install Tracker**.
- `/admin/order` — KPI Cards (`Total Order`, `Total Bayar`, `Rasio Bayar`, `Order Belum Dibayar`), tabel order realtime, pencarian, filter, pemilih kolom, deteksi order duplikat, bulk `Mark As`, input order manual, import bulk CSV, ekspor CSV/XLSX, detail order, dan tombol Follow-Up WhatsApp (`wa.me` + audit log `follow_ups`).
- `/admin/peserta` — Daftar peserta per sesi, sisa kuota, dan tombol tandai **Hadir** / **Tidak Hadir**.

### 3. API Routes (Server-Side)
- `POST /api/orders` — Validasi input, rate limit, anti-spam, memanggil RPC transaksi `create_registration_order` (dengan `FOR UPDATE` row lock pada `sessions`), memicu token Midtrans jika berbayar, serta memicu notifikasi & sinkronisasi Google Sheets secara non-blocking.
- `POST /api/track` & `GET /api/tracker.js` — Pelacakan `page_views` tanpa PII dan snippet tracker eksternal.
- `POST /api/webhooks/midtrans` — Webhook Midtrans dengan verifikasi signature SHA-512 dan proses idempoten (`process_midtrans_webhook`).
- `POST /api/cron/h1-reminders` — Pengingat otomatis H-1 (WIB) untuk peserta terkonfirmasi.
- `POST /api/admin/...` — Endpoint terproteksi sesi admin untuk CRUD produk/sesi/form fields, follow-up, absensi, bulk Mark As, import CSV, ekspor CSV/XLSX, dan retry notifikasi/Google Sheets.

---

## Tahap 1: Setup & Verifikasi Migrasi Database

### Kredensial yang Diperlukan untuk Tahap 1
1. **Project Supabase** (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`) atau akses SQL Editor di dashboard Supabase.

### Cara Menjalankan Migrasi Database
Jalankan file migrasi secara berurutan di **Supabase Dashboard → SQL Editor** (atau menggunakan `psql` / Supabase CLI):
1. `supabase/migrations/0001_base_schema.sql`
2. `supabase/migrations/0002_codstud_extensions.sql`
3. *(Opsional untuk sekali jalan di Supabase SQL Editor)* `supabase/codstud_supabase_all.sql` (gabungan skema + ekstensi + seed `/ai-day`)

Jika menggunakan `psql` dengan Connection String dari Supabase:
```bash
psql "$DATABASE_URL" -f supabase/migrations/0001_base_schema.sql
psql "$DATABASE_URL" -f supabase/migrations/0002_codstud_extensions.sql
```

### Cara Mengetes Tahap 1
1. **Verifikasi Tabel & Relasi**: Pastikan 14 tabel (`admin_users`, `products`, `customers`, `participants`, `sessions`, `product_form_fields`, `checkout_pages`, `page_views`, `orders`, `payments`, `consent_records`, `follow_ups`, `notification_logs`, `rate_limit_buckets`) dan view `public_products` terbuat tanpa error.
2. **Verifikasi Validasi Produk-Sesi & Row Lock Kuota**:
   - Coba panggil `create_registration_order` dengan `p_session_id` milik produk lain → harus ditolak (`SESSION_PRODUCT_MISMATCH` + constraint `orders_session_belongs_to_product_fkey`).
   - Buat sesi berkuota `1`, panggil `create_registration_order` 2 kali → panggilan ke-2 harus ditolak (`SESSION_FULL`).
3. **Verifikasi RLS**:
   - Query `SELECT * FROM orders;` atau `SELECT * FROM customers;` atau `SELECT * FROM participants;` menggunakan role `anon` → harus mengembalikan 0 baris / error izin ditolak.
   - Query `SELECT * FROM public_products;` menggunakan role `anon` → hanya menampilkan produk aktif tanpa kolom `cost_price` (HPP).


---

## Tahap 2: Menjalankan Aplikasi Secara Lokal & Verifikasi

```bash
cp .env.example .env.local
# Isi NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY, APP_SECRET
npm install
npm run dev
```

### Cara Mengetes Tahap 2
1. Buka `http://localhost:3000/ai-day` di browser (atau mode mobile dev tools).
2. Klik **Daftar Sekarang** → masuk ke `/checkout/ai-day`.
3. Cek urutan 15 field form sesuai konfigurasi di database (`product_form_fields`), termasuk dropdown tanggal dan waktu sesi WIB yang mengikuti tanggal terpilih.
4. Uji validasi: coba masukkan nomor WA bukan format Indonesia (mis. `12345`) atau tidak mencentang persetujuan UU PDP → harus ditolak di klien & server.
5. Submit form valid → masuk ke `/sukses/CS-...` berisi nomor order, ringkasan jadwal WIB, dan tombol `Chat WhatsApp Admin CodStud`.
6. Uji keamanan: buka `/sukses/CS-...` tanpa `?token=...` atau dengan token salah → harus ditolak; uji sesi berkuota penuh → opsi sesi tidak bisa dipilih (`disabled`) dan ditolak server (`409 SESSION_FULL`).


---

## Tahap 3: Dashboard Admin (Tema Gelap, Wajib Login)

### Membuat Akun Admin Lokal (PostgreSQL Lokal)
```bash
node scripts/create-local-admin.mjs admin@codstud.id CodStudAdmin2026! "Admin CodStud"
```
*(Jika menggunakan Supabase Auth, buat user di Supabase Auth → Users lalu masukkan UUID-nya ke tabel `public.admin_users` dengan `is_active = true`.)*

### Rute Dashboard Admin
- `/admin/login` — Login admin (mendukung Supabase Auth maupun PostgreSQL lokal).
- `/admin/order` — KPI cards, tabel order live/realtime, pencarian, filter, pilihan kolom, penanda duplikat, bulk *Mark As*, input order manual, import bulk CSV, ekspor CSV/XLSX, serta Follow-Up `wa.me` + audit log.
- `/admin/produk` — Tambah/ubah/nonaktifkan produk, atur harga & HPP, jadwal sesi & kuota, serta konfigurasi field & pilihan dropdown form.
- `/admin/peserta` — Daftar peserta per sesi, sisa kuota, dan tombol tandai Hadir / Tidak Hadir.
