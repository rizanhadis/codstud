-- supabase/tests/db_tests.sql
-- Uji otomatis logika database. Dijalankan dalam transaksi dan di-ROLLBACK (tidak meninggalkan data).
--   psql -v ON_ERROR_STOP=1 -d <db> -f supabase/tests/db_tests.sql
BEGIN;

DO $$
DECLARE
  v_ai bigint; v_py bigint; v_cp bigint; v_s1 bigint; v_res jsonb; v_res2 jsonb; v_full bigint;
  v_err text; v_cnt int; v_paid_prod bigint; v_ord jsonb;
  base jsonb;
BEGIN
  SELECT id INTO v_ai FROM products WHERE slug = 'ai-day';
  SELECT id INTO v_py FROM products WHERE slug = 'intro-to-python';
  SELECT id INTO v_cp FROM checkout_pages WHERE slug = 'ai-day';
  SELECT id INTO v_s1 FROM sessions WHERE product_id = v_ai ORDER BY session_date, start_time LIMIT 1;

  base := jsonb_build_object(
    'product_id', v_ai, 'checkout_page_id', v_cp, 'session_id', v_s1, 'source', 'checkout',
    'customer', jsonb_build_object('name', 'Uji Orang Tua', 'whatsapp', '+62 812-3456-7890', 'email', 'Uji@Contoh.id', 'address', 'Gading Serpong, Tangerang', 'city', 'Tangerang'),
    'participant', jsonb_build_object('name', 'Anak Pertama', 'age_label', '9 tahun', 'school_name', 'SD Uji'),
    'form_answers', jsonb_build_object('child_age', '9 tahun'),
    'consent', jsonb_build_object('version', 'test', 'text', 'setuju'),
    'receipt_token_hash', repeat('a', 64));

  -- T1: order gratis -> confirmed/free, kuota +1, payment free
  v_res := create_registration_order(base);
  ASSERT v_res->>'order_status' = 'confirmed' AND v_res->>'payment_status' = 'free', 'T1 status gratis salah';
  ASSERT (SELECT booked_count FROM sessions WHERE id = v_s1) = 1, 'T1 kuota tidak bertambah';
  ASSERT (SELECT status FROM payments WHERE order_id = (v_res->>'order_id')::bigint) = 'free', 'T1 payment bukan free';
  ASSERT (SELECT whatsapp FROM customers WHERE email = 'uji@contoh.id') = '6281234567890', 'T1 WA tidak dinormalisasi';
  ASSERT (SELECT count(*) FROM consent_records WHERE order_id = (v_res->>'order_id')::bigint) = 1, 'T1 consent tidak tercatat';
  RAISE NOTICE 'T1 OK: order gratis %', v_res->>'order_number';

  -- T2: orang tua sama, anak kedua -> customer sama, participant baru
  v_res2 := create_registration_order(jsonb_set(base, '{participant,name}', '"Anak Kedua"'));
  ASSERT v_res2->>'customer_id' = v_res->>'customer_id', 'T2 customer harus sama';
  ASSERT v_res2->>'participant_id' <> v_res->>'participant_id', 'T2 participant harus beda';
  RAISE NOTICE 'T2 OK: satu orang tua, dua anak';

  -- T3: daftar ulang anak yang sama -> ditandai duplikat
  v_res2 := create_registration_order(base);
  ASSERT (v_res2->>'is_duplicate')::boolean, 'T3 duplikat tidak terdeteksi';
  ASSERT (SELECT bool_and(is_duplicate) FROM orders WHERE duplicate_key = (SELECT duplicate_key FROM orders WHERE id = (v_res->>'order_id')::bigint)), 'T3 order lama tidak ditandai';
  RAISE NOTICE 'T3 OK: penanda duplikat';

  -- T4: sesi milik produk lain ditolak
  BEGIN
    PERFORM create_registration_order(jsonb_set(base, '{product_id}', to_jsonb(v_py)) - 'checkout_page_id');
    RAISE EXCEPTION 'T4 seharusnya gagal';
  EXCEPTION WHEN OTHERS THEN
    v_err := SQLERRM;
    ASSERT v_err = 'SESSION_PRODUCT_MISMATCH', 'T4 error salah: ' || v_err;
  END;
  RAISE NOTICE 'T4 OK: SESSION_PRODUCT_MISMATCH';

  -- T5: sesi penuh ditolak
  INSERT INTO sessions (product_id, session_date, start_time, end_time, location, quota)
  VALUES (v_ai, current_date + 30, '10:00', '12:00', 'Uji Lokasi', 1) RETURNING id INTO v_full;
  PERFORM create_registration_order(jsonb_set(base, '{session_id}', to_jsonb(v_full)));
  BEGIN
    PERFORM create_registration_order(jsonb_set(jsonb_set(base, '{session_id}', to_jsonb(v_full)), '{participant,name}', '"Anak Lain"'));
    RAISE EXCEPTION 'T5 seharusnya gagal';
  EXCEPTION WHEN OTHERS THEN
    ASSERT SQLERRM = 'SESSION_FULL', 'T5 error salah: ' || SQLERRM;
  END;
  RAISE NOTICE 'T5 OK: SESSION_FULL';

  -- T6: tanpa sesi padahal ada sesi tersedia -> ditolak; tanpa consent -> ditolak
  BEGIN
    PERFORM create_registration_order(base - 'session_id');
    RAISE EXCEPTION 'T6a seharusnya gagal';
  EXCEPTION WHEN OTHERS THEN
    ASSERT SQLERRM = 'SESSION_REQUIRED', 'T6a error salah: ' || SQLERRM;
  END;
  BEGIN
    PERFORM create_registration_order(base - 'consent');
    RAISE EXCEPTION 'T6b seharusnya gagal';
  EXCEPTION WHEN OTHERS THEN
    ASSERT SQLERRM = 'CONSENT_REQUIRED', 'T6b error salah: ' || SQLERRM;
  END;
  BEGIN
    PERFORM create_registration_order(jsonb_set(base, '{customer,whatsapp}', '"12345"'));
    RAISE EXCEPTION 'T6c seharusnya gagal';
  EXCEPTION WHEN OTHERS THEN
    ASSERT SQLERRM = 'INVALID_CUSTOMER_WHATSAPP', 'T6c error salah: ' || SQLERRM;
  END;
  RAISE NOTICE 'T6 OK: SESSION_REQUIRED / CONSENT_REQUIRED / WA invalid';

  -- T7: batalkan order -> kuota dilepas
  SELECT booked_count INTO v_cnt FROM sessions WHERE id = v_s1;
  PERFORM transition_order_status((v_res->>'order_id')::bigint, 'cancelled');
  ASSERT (SELECT booked_count FROM sessions WHERE id = v_s1) = v_cnt - 1, 'T7 kuota tidak dilepas';
  RAISE NOTICE 'T7 OK: pembatalan melepas kuota';

  -- T8: produk berbayar + webhook idempoten
  INSERT INTO products (name, slug, price, cogs) VALUES ('Kelas Uji Berbayar', 'kelas-uji-berbayar', 150000, 50000) RETURNING id INTO v_paid_prod;
  v_ord := create_registration_order(jsonb_build_object(
    'product_id', v_paid_prod, 'source', 'checkout',
    'customer', base->'customer', 'consent', base->'consent'));
  ASSERT v_ord->>'order_status' = 'pending' AND v_ord->>'payment_status' = 'unpaid', 'T8 status berbayar salah';
  v_res2 := process_midtrans_webhook(jsonb_build_object(
    'event_hash', repeat('b', 64), 'order_id', v_ord->>'order_number', 'transaction_status', 'settlement',
    'gross_amount', '150000.00', 'payment_type', 'qris', 'transaction_id', 'tx-1', 'raw', '{}'::jsonb));
  ASSERT (v_res2->>'changed')::boolean, 'T8 webhook pertama harus mengubah status';
  v_res2 := process_midtrans_webhook(jsonb_build_object(
    'event_hash', repeat('b', 64), 'order_id', v_ord->>'order_number', 'transaction_status', 'settlement',
    'gross_amount', '150000.00', 'raw', '{}'::jsonb));
  ASSERT (v_res2->>'duplicate')::boolean, 'T8 webhook kedua harus terdeteksi duplikat';
  v_res2 := process_midtrans_webhook(jsonb_build_object(
    'event_hash', repeat('c', 64), 'order_id', v_ord->>'order_number', 'transaction_status', 'expire', 'raw', '{}'::jsonb));
  ASSERT NOT (v_res2->>'changed')::boolean, 'T8 status paid tidak boleh turun';
  ASSERT (SELECT payment_status || '/' || order_status FROM orders WHERE id = (v_ord->>'order_id')::bigint) = 'paid/confirmed', 'T8 status akhir salah';
  ASSERT (SELECT total_paid FROM product_sales_summary WHERE id = v_paid_prod) = 1, 'T8 summary salah';
  RAISE NOTICE 'T8 OK: webhook idempoten & ringkasan produk';
END $$;

-- T9: RLS - pengunjung anonim tidak bisa membaca data pribadi
SET LOCAL ROLE anon;
DO $$
DECLARE v_cnt int;
BEGIN
  SELECT count(*) INTO v_cnt FROM orders;        ASSERT v_cnt = 0, 'T9 anon bisa membaca orders';
  SELECT count(*) INTO v_cnt FROM customers;     ASSERT v_cnt = 0, 'T9 anon bisa membaca customers';
  SELECT count(*) INTO v_cnt FROM participants;  ASSERT v_cnt = 0, 'T9 anon bisa membaca participants';
  SELECT count(*) INTO v_cnt FROM payments;      ASSERT v_cnt = 0, 'T9 anon bisa membaca payments';
  SELECT count(*) INTO v_cnt FROM public_products; ASSERT v_cnt >= 1, 'T9 anon tidak bisa membaca produk publik';
  SELECT count(*) INTO v_cnt FROM sessions;      ASSERT v_cnt >= 1, 'T9 anon tidak bisa membaca jadwal';
  BEGIN
    INSERT INTO orders (order_number, customer_id, product_id) VALUES ('X', 1, 1);
    RAISE EXCEPTION 'T9 anon bisa menulis orders';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    PERFORM create_registration_order('{}'::jsonb);
    RAISE EXCEPTION 'T9 anon bisa memanggil RPC order';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  RAISE NOTICE 'T9 OK: RLS memblokir anon';
END $$;
RESET ROLE;

ROLLBACK;
