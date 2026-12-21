-- 0001_base_schema.sql
-- Schema dasar dari pengguna (schema (1) (1).sql), TANPA blok DROP agar aman dijalankan di database produksi.
-- Jika schema ini SUDAH pernah dijalankan di Supabase Anda, lewati file ini dan langsung jalankan 0002.

-- =====================================================
-- LOOKUP TABLES (dropdown pada form pendaftaran)
-- =====================================================

-- Dropdown "Kesibukan Saat Ini"
CREATE TABLE occupations (
    id          SMALLSERIAL PRIMARY KEY,
    name        VARCHAR(100) NOT NULL UNIQUE,   -- mis. Mahasiswa, Karyawan, Freelancer
    is_active   BOOLEAN NOT NULL DEFAULT TRUE
);

-- Dropdown "Skema Belajar"
CREATE TABLE learning_schemes (
    id          SMALLSERIAL PRIMARY KEY,
    name        VARCHAR(100) NOT NULL UNIQUE,
    description TEXT,
    is_active   BOOLEAN NOT NULL DEFAULT TRUE
);

-- Dropdown "Metode Belajar" (Online / Offline @Bekasi)
CREATE TABLE learning_methods (
    id          SMALLSERIAL PRIMARY KEY,
    name        VARCHAR(100) NOT NULL UNIQUE,
    location    VARCHAR(150),                   -- mis. Bekasi (untuk offline)
    is_active   BOOLEAN NOT NULL DEFAULT TRUE
);

-- =====================================================
-- CUSTOMERS (field identitas pada form)
-- =====================================================
CREATE TABLE customers (
    id              BIGSERIAL PRIMARY KEY,
    name            VARCHAR(150) NOT NULL,          -- Nama
    whatsapp        VARCHAR(20)  NOT NULL,          -- No Handphone/WhatsApp
    email           VARCHAR(150) NOT NULL,          -- Email
    address         TEXT,                           -- Alamat Saat Ini
    occupation_id   SMALLINT REFERENCES occupations(id), -- Kesibukan Saat Ini
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_customers_email UNIQUE (email),
    CONSTRAINT chk_customers_email_format
        CHECK (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
    -- Format nomor Indonesia: 08xxxxxxxxxx / 628xxxxxxxxxx / +628xxxxxxxxxx
    CONSTRAINT chk_customers_whatsapp_format
        CHECK (whatsapp ~ '^(\+62|62|0)8[0-9]{8,12}$')
);
CREATE INDEX idx_customers_whatsapp ON customers(whatsapp);

-- =====================================================
-- PRODUCTS (daftar produk: Nama, Harga, HPP, Inventaris, Form, gambar)
-- =====================================================
CREATE TABLE products (
    id              BIGSERIAL PRIMARY KEY,
    name            VARCHAR(255) NOT NULL,          -- Nama
    slug            VARCHAR(150) NOT NULL UNIQUE,   -- mis. intro-to-python
    description     TEXT,
    image_url       TEXT,                           -- thumbnail/poster produk
    price           NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (price >= 0),  -- Harga (Rp0 = gratis)
    cogs            NUMERIC(14,2) CHECK (cogs >= 0),                      -- HPP (NULL = "-")
    track_inventory BOOLEAN NOT NULL DEFAULT FALSE,
    stock           INTEGER CHECK (stock >= 0),                           -- Inventaris (NULL = "-")
    form_url        TEXT,                           -- link "Form" pendaftaran
    session_count   SMALLINT,                       -- mis. 8x sesi belajar
    session_minutes_min SMALLINT,                   -- mis. 120 (2 jam)
    session_minutes_max SMALLINT,                   -- mis. 150 (2,5 jam)
    practice_percent SMALLINT CHECK (practice_percent BETWEEN 0 AND 100), -- mis. 80
    is_active       BOOLEAN NOT NULL DEFAULT TRUE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT chk_products_session_minutes
        CHECK (session_minutes_max IS NULL OR session_minutes_min IS NULL
               OR session_minutes_max >= session_minutes_min),
    CONSTRAINT chk_products_session_count
        CHECK (session_count IS NULL OR session_count > 0)
);

-- Daftar "Yang Kamu Dapatkan" pada landing page
CREATE TABLE product_benefits (
    id          BIGSERIAL PRIMARY KEY,
    product_id  BIGINT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    benefit     VARCHAR(255) NOT NULL,   -- mis. "Bebas Konsultasi Dengan Mentor"
    sort_order  SMALLINT NOT NULL DEFAULT 0
);
CREATE INDEX idx_product_benefits_product ON product_benefits(product_id);

-- Dropdown "Rencana Ikut Cohort Berapa?"
CREATE TABLE cohorts (
    id          BIGSERIAL PRIMARY KEY,
    product_id  BIGINT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    name        VARCHAR(100) NOT NULL,   -- mis. Cohort 1
    start_date  DATE,
    end_date    DATE,
    quota       INTEGER CHECK (quota >= 0),
    is_active   BOOLEAN NOT NULL DEFAULT TRUE,
    UNIQUE (product_id, name),
    CONSTRAINT chk_cohorts_dates
        CHECK (end_date IS NULL OR start_date IS NULL OR end_date >= start_date)
);

-- =====================================================
-- ORDERS (hasil submit "Daftar Sekarang")
-- =====================================================
CREATE TABLE orders (
    id                  BIGSERIAL PRIMARY KEY,
    order_number        VARCHAR(30) NOT NULL UNIQUE,
    customer_id         BIGINT NOT NULL REFERENCES customers(id),
    product_id          BIGINT NOT NULL REFERENCES products(id),
    learning_scheme_id  SMALLINT REFERENCES learning_schemes(id),  -- Skema Belajar
    learning_method_id  SMALLINT REFERENCES learning_methods(id),  -- Metode Belajar
    cohort_id           BIGINT REFERENCES cohorts(id),             -- Rencana Ikut Cohort
    quantity            INTEGER NOT NULL DEFAULT 1 CHECK (quantity > 0),
    unit_price          NUMERIC(14,2) NOT NULL DEFAULT 0,          -- snapshot harga saat order
    total_amount        NUMERIC(14,2) NOT NULL DEFAULT 0,
    status              VARCHAR(20) NOT NULL DEFAULT 'pending'
                        CHECK (status IN ('pending','paid','cancelled','refunded')),
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT chk_orders_amounts
        CHECK (unit_price >= 0 AND total_amount >= 0),
    CONSTRAINT chk_orders_total_consistent
        CHECK (total_amount = unit_price * quantity)
);
CREATE INDEX idx_orders_customer ON orders(customer_id);
CREATE INDEX idx_orders_product  ON orders(product_id);
CREATE INDEX idx_orders_status   ON orders(status);

-- =====================================================
-- PAYMENTS
-- =====================================================
CREATE TABLE payments (
    id          BIGSERIAL PRIMARY KEY,
    order_id    BIGINT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    amount      NUMERIC(14,2) NOT NULL CHECK (amount >= 0),
    method      VARCHAR(50),                    -- transfer, e-wallet, VA, dll
    status      VARCHAR(20) NOT NULL DEFAULT 'pending'
                CHECK (status IN ('pending','success','failed')),
    paid_at     TIMESTAMPTZ,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_payments_order ON payments(order_id);

-- =====================================================
-- TRIGGERS
-- =====================================================

-- 1) Otomatis isi updated_at setiap UPDATE
CREATE FUNCTION set_updated_at() RETURNS trigger AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_customers_updated_at
    BEFORE UPDATE ON customers
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER trg_products_updated_at
    BEFORE UPDATE ON products
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER trg_orders_updated_at
    BEFORE UPDATE ON orders
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 2) Otomatis hitung unit_price (snapshot dari produk) dan total_amount
CREATE FUNCTION calc_order_total() RETURNS trigger AS $$
BEGIN
    IF NEW.unit_price IS NULL OR (TG_OP = 'INSERT' AND NEW.unit_price = 0) THEN
        SELECT price INTO NEW.unit_price FROM products WHERE id = NEW.product_id;
    END IF;
    NEW.total_amount := NEW.unit_price * NEW.quantity;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_orders_calc_total
    BEFORE INSERT OR UPDATE OF unit_price, quantity, product_id ON orders
    FOR EACH ROW EXECUTE FUNCTION calc_order_total();

-- =====================================================
-- VIEW: kolom turunan pada daftar produk
-- (Order, Sudah Dibayar, Rasio Bayar, Jumlah Terjual)
-- =====================================================
CREATE VIEW product_sales_summary AS
SELECT
    p.id,
    p.name,
    p.price,
    p.cogs,
    p.stock,
    COUNT(o.id)                                         AS total_order,
    COUNT(o.id) FILTER (WHERE o.status = 'paid')        AS total_paid,
    COALESCE(ROUND(
        100.0 * COUNT(o.id) FILTER (WHERE o.status = 'paid')
        / NULLIF(COUNT(o.id), 0), 2), 0)                AS paid_ratio_percent,
    COALESCE(SUM(o.quantity) FILTER (WHERE o.status = 'paid'), 0) AS total_sold
FROM products p
LEFT JOIN orders o ON o.product_id = p.id
GROUP BY p.id;

-- =====================================================
-- SEED DATA (contoh dari screenshot)
-- =====================================================
INSERT INTO learning_methods (name, location) VALUES
    ('Online', NULL),
    ('Offline', 'Bekasi');

INSERT INTO products (name, slug, price, form_url, is_active) VALUES
    ('AI Day: Code & build simple project using AI', 'ai-day', 0, NULL, TRUE);

INSERT INTO products
    (name, slug, description, price, session_count, session_minutes_min, session_minutes_max, practice_percent)
VALUES
    ('Intro to Python Programming Fast Track', 'intro-to-python',
     'Memahami programming menggunakan bahasa Python dari awal sampai paham. Cocok untuk pemula yang ingin menjadi Data Analyst/Data Scientist.',
     0, 8, 120, 150, 80);

INSERT INTO product_benefits (product_id, benefit, sort_order)
SELECT id, b.benefit, b.ord FROM products,
     (VALUES
        ('8x Sesi Belajar (2-2,5 Jam)', 1),
        ('Hybrid-Interactive Learning (Online/Offline @Bekasi)', 2),
        ('Practical Class Method (80% Praktik, 20% Teori)', 3),
        ('Bebas Konsultasi Dengan Mentor', 4),
        ('Materi & Silabus Sesuai Industri', 5)
     ) AS b(benefit, ord)
WHERE slug = 'intro-to-python';
