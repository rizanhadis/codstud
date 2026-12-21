BEGIN;
CREATE TABLE occupations (
    id          SMALLSERIAL PRIMARY KEY,
    name        VARCHAR(100) NOT NULL UNIQUE,  
    is_active   BOOLEAN NOT NULL DEFAULT TRUE
);


CREATE TABLE learning_schemes (
    id          SMALLSERIAL PRIMARY KEY,
    name        VARCHAR(100) NOT NULL UNIQUE,
    description TEXT,
    is_active   BOOLEAN NOT NULL DEFAULT TRUE
);


CREATE TABLE learning_methods (
    id          SMALLSERIAL PRIMARY KEY,
    name        VARCHAR(100) NOT NULL UNIQUE,
    location    VARCHAR(150),                   
    is_active   BOOLEAN NOT NULL DEFAULT TRUE
);


CREATE TABLE customers (
    id              BIGSERIAL PRIMARY KEY,
    name            VARCHAR(150) NOT NULL,          
    whatsapp        VARCHAR(20)  NOT NULL,          
    email           VARCHAR(150) NOT NULL,          
    address         TEXT,                           
    occupation_id   SMALLINT REFERENCES occupations(id), 
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_customers_email UNIQUE (email),
    CONSTRAINT chk_customers_email_format
        CHECK (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
    CONSTRAINT chk_customers_whatsapp_format
        CHECK (whatsapp ~ '^(\+62|62|0)8[0-9]{8,12}$')
);
CREATE INDEX idx_customers_whatsapp ON customers(whatsapp);

CREATE TABLE products (
    id              BIGSERIAL PRIMARY KEY,
    name            VARCHAR(255) NOT NULL,          
    slug            VARCHAR(150) NOT NULL UNIQUE,   
    description     TEXT,
    image_url       TEXT,                           
    price           NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (price >= 0),  
    cogs            NUMERIC(14,2) CHECK (cogs >= 0),                      
    track_inventory BOOLEAN NOT NULL DEFAULT FALSE,
    stock           INTEGER CHECK (stock >= 0),                           
    form_url        TEXT,                           
    session_count   SMALLINT,                      
    session_minutes_min SMALLINT,                  
    session_minutes_max SMALLINT,                  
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

CREATE TABLE product_benefits (
    id          BIGSERIAL PRIMARY KEY,
    product_id  BIGINT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    benefit     VARCHAR(255) NOT NULL,   -- mis. "Bebas Konsultasi Dengan Mentor"
    sort_order  SMALLINT NOT NULL DEFAULT 0
);
CREATE INDEX idx_product_benefits_product ON product_benefits(product_id);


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


CREATE OR REPLACE FUNCTION public.normalize_id_phone(raw_phone text)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  d text;
BEGIN
  IF raw_phone IS NULL THEN
    RETURN NULL;
  END IF;
  IF btrim(raw_phone) !~ '^[+0-9 ()-]+$' THEN
    RETURN NULL;
  END IF;
  d := regexp_replace(raw_phone, '[^0-9]', '', 'g');
  IF d LIKE '08%' THEN
    d := '62' || substr(d, 2);
  ELSIF d LIKE '8%' THEN
    d := '62' || d;
  END IF;
  IF d ~ '^628[0-9]{8,12}$' THEN
    RETURN d;
  END IF;
  RETURN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION public.generate_order_number()
RETURNS text
LANGUAGE plpgsql
AS $$
DECLARE
  v_candidate text;
BEGIN
  LOOP
    v_candidate := 'CS-' || to_char(now() AT TIME ZONE 'Asia/Jakarta', 'YYMMDD') || '-' ||
                   upper(substr(md5(random()::text || clock_timestamp()::text), 1, 6));
    EXIT WHEN NOT EXISTS (SELECT 1 FROM public.orders WHERE order_number = v_candidate);
  END LOOP;
  RETURN v_candidate;
END;
$$;


CREATE OR REPLACE FUNCTION public.calc_order_total()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.unit_price IS NULL THEN
    SELECT price INTO NEW.unit_price FROM public.products WHERE id = NEW.product_id;
  END IF;
  NEW.total_amount := NEW.unit_price * NEW.quantity;
  RETURN NEW;
END;
$$;


CREATE TABLE IF NOT EXISTS public.admin_users (
  id          uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email       varchar(150) NOT NULL UNIQUE,
  full_name   varchar(150) NOT NULL,
  role        varchar(20) NOT NULL DEFAULT 'admin' CHECK (role IN ('owner', 'admin', 'staff')),
  is_active   boolean NOT NULL DEFAULT true,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER trg_admin_users_updated_at
  BEFORE UPDATE ON public.admin_users
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.is_active_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.admin_users
    WHERE id = auth.uid() AND is_active = true
  );
$$;

ALTER TABLE public.customers
  ADD COLUMN IF NOT EXISTS city varchar(100);

ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS tagline             varchar(255),
  ADD COLUMN IF NOT EXISTS whatsapp_admin      varchar(20),
  ADD COLUMN IF NOT EXISTS meta_pixel_id       varchar(50),
  ADD COLUMN IF NOT EXISTS ga_measurement_id   varchar(50);

ALTER TABLE public.products
  DROP CONSTRAINT IF EXISTS chk_products_whatsapp_admin,
  ADD CONSTRAINT chk_products_whatsapp_admin
    CHECK (whatsapp_admin IS NULL OR whatsapp_admin ~ '^628[0-9]{8,12}$');


ALTER TABLE public.cohorts
  ADD COLUMN IF NOT EXISTS booked_count integer NOT NULL DEFAULT 0 CHECK (booked_count >= 0);
ALTER TABLE public.cohorts
  DROP CONSTRAINT IF EXISTS uq_cohorts_id_product,
  ADD CONSTRAINT uq_cohorts_id_product UNIQUE (id, product_id);


CREATE TABLE IF NOT EXISTS public.participants (
  id           BIGSERIAL PRIMARY KEY,
  customer_id  BIGINT NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  name         varchar(150) NOT NULL,
  name_key     text GENERATED ALWAYS AS (lower(regexp_replace(btrim(name), '\s+', ' ', 'g'))) STORED,
  whatsapp     varchar(20),
  age_label    varchar(50),
  school_name  varchar(150),
  is_self      boolean NOT NULL DEFAULT false,  -- true jika peserta adalah pelanggan itu sendiri (kelas dewasa)
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_participants_customer_name UNIQUE (customer_id, name_key),
  CONSTRAINT chk_participants_whatsapp_format
    CHECK (whatsapp IS NULL OR whatsapp ~ '^628[0-9]{8,12}$')
);
CREATE INDEX IF NOT EXISTS idx_participants_customer ON public.participants(customer_id);
CREATE TRIGGER trg_participants_updated_at
  BEFORE UPDATE ON public.participants
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.sessions (
  id            BIGSERIAL PRIMARY KEY,
  product_id    BIGINT NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  session_date  date NOT NULL,
  start_time    time NOT NULL,
  end_time      time NOT NULL,
  location      varchar(200) NOT NULL,
  quota         integer NOT NULL CHECK (quota >= 0),
  booked_count  integer NOT NULL DEFAULT 0 CHECK (booked_count >= 0),
  is_active     boolean NOT NULL DEFAULT true,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_sessions_id_product UNIQUE (id, product_id),
  CONSTRAINT uq_sessions_slot UNIQUE (product_id, session_date, start_time, location),
  CONSTRAINT chk_sessions_time CHECK (end_time > start_time),
  CONSTRAINT chk_sessions_quota CHECK (booked_count <= quota)
);
CREATE INDEX IF NOT EXISTS idx_sessions_product_date ON public.sessions(product_id, session_date, start_time);
CREATE TRIGGER trg_sessions_updated_at
  BEFORE UPDATE ON public.sessions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();


CREATE TABLE IF NOT EXISTS public.product_form_fields (
  id              BIGSERIAL PRIMARY KEY,
  product_id      BIGINT NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  field_key       varchar(60) NOT NULL CHECK (field_key ~ '^[a-z][a-z0-9_]*$'),
  label           varchar(255) NOT NULL,
  field_type      varchar(20) NOT NULL CHECK (field_type IN
                    ('text', 'textarea', 'tel', 'email', 'select', 'radio', 'checkbox',
                     'session_date', 'session_time', 'cohort')),
  placeholder     varchar(255),
  helper_text     varchar(500),
  is_required     boolean NOT NULL DEFAULT true,
  is_active       boolean NOT NULL DEFAULT true,
  sort_order      smallint NOT NULL DEFAULT 0,
  options         jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(options) = 'array'),
  options_source  varchar(30) CHECK (options_source IN ('occupations', 'learning_schemes', 'learning_methods')),
  maps_to         varchar(40) CHECK (maps_to IN (
                    'customer.name', 'customer.whatsapp', 'customer.email', 'customer.address',
                    'customer.occupation_id',
                    'participant.name', 'participant.whatsapp', 'participant.age_label',
                    'participant.school_name',
                    'order.learning_scheme_id', 'order.learning_method_id',
                    'order.cohort_id', 'order.session_id')),
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_product_form_fields_key UNIQUE (product_id, field_key)
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_product_form_fields_maps_to
  ON public.product_form_fields(product_id, maps_to) WHERE maps_to IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_product_form_fields_order ON public.product_form_fields(product_id, sort_order);
CREATE TRIGGER trg_product_form_fields_updated_at
  BEFORE UPDATE ON public.product_form_fields
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();


CREATE TABLE IF NOT EXISTS public.checkout_pages (
  id           BIGSERIAL PRIMARY KEY,
  product_id   BIGINT NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  slug         varchar(150) NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9][a-z0-9-]*$'),
  name         varchar(150) NOT NULL,
  headline     varchar(255),
  subheadline  varchar(500),
  is_default   boolean NOT NULL DEFAULT false,
  is_active    boolean NOT NULL DEFAULT true,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_checkout_pages_id_product UNIQUE (id, product_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_checkout_pages_default
  ON public.checkout_pages(product_id) WHERE is_default;
CREATE TRIGGER trg_checkout_pages_updated_at
  BEFORE UPDATE ON public.checkout_pages
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.page_views (
  id                  BIGSERIAL PRIMARY KEY,
  product_id          BIGINT NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  checkout_page_id    BIGINT REFERENCES public.checkout_pages(id) ON DELETE SET NULL,
  event_type          varchar(30) NOT NULL CHECK (event_type IN ('sales_page_view', 'checkout_page_view')),
  visitor_session_id  varchar(120) NOT NULL,
  page_url            text,
  referrer            text,
  utm_source          varchar(150),
  utm_medium          varchar(150),
  utm_campaign        varchar(150),
  utm_content         varchar(150),
  utm_term            varchar(150),
  created_at          timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_page_views_product_event ON public.page_views(product_id, event_type, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_page_views_checkout ON public.page_views(checkout_page_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_page_views_visitor ON public.page_views(visitor_session_id);


DROP VIEW IF EXISTS public.product_sales_summary;

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS participant_id      BIGINT REFERENCES public.participants(id) ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS session_id          BIGINT,
  ADD COLUMN IF NOT EXISTS checkout_page_id    BIGINT,
  ADD COLUMN IF NOT EXISTS order_status        varchar(20) NOT NULL DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS payment_status      varchar(20) NOT NULL DEFAULT 'unpaid',
  ADD COLUMN IF NOT EXISTS is_free             boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS cogs_snapshot       numeric(14,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS form_answers        jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS city                varchar(100),
  ADD COLUMN IF NOT EXISTS source              varchar(20) NOT NULL DEFAULT 'checkout',
  ADD COLUMN IF NOT EXISTS visitor_session_id  varchar(120),
  ADD COLUMN IF NOT EXISTS utm_source          varchar(150),
  ADD COLUMN IF NOT EXISTS utm_medium          varchar(150),
  ADD COLUMN IF NOT EXISTS utm_campaign        varchar(150),
  ADD COLUMN IF NOT EXISTS utm_content         varchar(150),
  ADD COLUMN IF NOT EXISTS utm_term            varchar(150),
  ADD COLUMN IF NOT EXISTS receipt_token_hash  char(64),
  ADD COLUMN IF NOT EXISTS duplicate_key       char(32),
  ADD COLUMN IF NOT EXISTS is_duplicate        boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS attendance_status   varchar(20) NOT NULL DEFAULT 'registered',
  ADD COLUMN IF NOT EXISTS attendance_marked_at timestamptz,
  ADD COLUMN IF NOT EXISTS attendance_marked_by uuid REFERENCES public.admin_users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS sheet_sync_status   varchar(20) NOT NULL DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS sheet_synced_at     timestamptz,
  ADD COLUMN IF NOT EXISTS sheet_sync_error    text,
  ADD COLUMN IF NOT EXISTS notes               text,
  ADD COLUMN IF NOT EXISTS created_by          uuid REFERENCES public.admin_users(id) ON DELETE SET NULL;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'status'
  ) THEN
    UPDATE public.orders o
    SET
      is_free = (o.total_amount = 0),
      order_status = CASE
        WHEN o.status = 'paid' THEN 'confirmed'
        WHEN o.status IN ('cancelled', 'refunded') THEN 'cancelled'
        WHEN o.total_amount = 0 THEN 'confirmed'
        ELSE 'pending'
      END,
      payment_status = CASE
        WHEN o.status = 'paid' THEN 'paid'
        WHEN o.status = 'refunded' THEN 'refunded'
        WHEN o.total_amount = 0 THEN 'free'
        ELSE 'unpaid'
      END;
    ALTER TABLE public.orders DROP COLUMN status;
  END IF;
END $$;

ALTER TABLE public.orders
  DROP CONSTRAINT IF EXISTS chk_orders_order_status,
  ADD CONSTRAINT chk_orders_order_status
    CHECK (order_status IN ('pending', 'confirmed', 'completed', 'cancelled')),
  DROP CONSTRAINT IF EXISTS chk_orders_payment_status,
  ADD CONSTRAINT chk_orders_payment_status
    CHECK (payment_status IN ('free', 'unpaid', 'pending', 'paid', 'failed', 'expired', 'refunded')),
  DROP CONSTRAINT IF EXISTS chk_orders_attendance_status,
  ADD CONSTRAINT chk_orders_attendance_status
    CHECK (attendance_status IN ('registered', 'present', 'absent')),
  DROP CONSTRAINT IF EXISTS chk_orders_source,
  ADD CONSTRAINT chk_orders_source
    CHECK (source IN ('checkout', 'embed', 'manual', 'bulk_import')),
  DROP CONSTRAINT IF EXISTS chk_orders_sheet_sync_status,
  ADD CONSTRAINT chk_orders_sheet_sync_status
    CHECK (sheet_sync_status IN ('pending', 'synced', 'failed')),
  -- Validasi DB: sesi / cohort / checkout page wajib milik produk yang sama
  DROP CONSTRAINT IF EXISTS fk_orders_session_product,
  ADD CONSTRAINT fk_orders_session_product
    FOREIGN KEY (session_id, product_id) REFERENCES public.sessions(id, product_id) ON DELETE RESTRICT,
  DROP CONSTRAINT IF EXISTS fk_orders_cohort_product,
  ADD CONSTRAINT fk_orders_cohort_product
    FOREIGN KEY (cohort_id, product_id) REFERENCES public.cohorts(id, product_id) ON DELETE RESTRICT,
  DROP CONSTRAINT IF EXISTS fk_orders_checkout_product,
  ADD CONSTRAINT fk_orders_checkout_product
    FOREIGN KEY (checkout_page_id, product_id) REFERENCES public.checkout_pages(id, product_id) ON DELETE RESTRICT;

CREATE INDEX IF NOT EXISTS idx_orders_created     ON public.orders(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_statuses    ON public.orders(order_status, payment_status);
CREATE INDEX IF NOT EXISTS idx_orders_session     ON public.orders(session_id);
CREATE INDEX IF NOT EXISTS idx_orders_cohort      ON public.orders(cohort_id);
CREATE INDEX IF NOT EXISTS idx_orders_checkout    ON public.orders(checkout_page_id);
CREATE INDEX IF NOT EXISTS idx_orders_participant ON public.orders(participant_id);
CREATE INDEX IF NOT EXISTS idx_orders_duplicate   ON public.orders(duplicate_key);

ALTER TABLE public.payments
  ADD COLUMN IF NOT EXISTS provider                 varchar(20) NOT NULL DEFAULT 'midtrans',
  ADD COLUMN IF NOT EXISTS provider_ref             varchar(60),
  ADD COLUMN IF NOT EXISTS provider_transaction_id  varchar(100),
  ADD COLUMN IF NOT EXISTS snap_token               varchar(255),
  ADD COLUMN IF NOT EXISTS snap_redirect_url        text,
  ADD COLUMN IF NOT EXISTS raw_payload              jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS updated_at               timestamptz NOT NULL DEFAULT now();

ALTER TABLE public.payments
  DROP CONSTRAINT IF EXISTS payments_status_check,
  ADD CONSTRAINT payments_status_check
    CHECK (status IN ('pending', 'success', 'failed', 'expired', 'refunded', 'free')),
  DROP CONSTRAINT IF EXISTS chk_payments_provider,
  ADD CONSTRAINT chk_payments_provider
    CHECK (provider IN ('free', 'midtrans', 'manual'));

CREATE UNIQUE INDEX IF NOT EXISTS uq_payments_provider_ref
  ON public.payments(provider, provider_ref) WHERE provider_ref IS NOT NULL;

DROP TRIGGER IF EXISTS trg_payments_updated_at ON public.payments;
CREATE TRIGGER trg_payments_updated_at
  BEFORE UPDATE ON public.payments
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.payment_events (
  id                  BIGSERIAL PRIMARY KEY,
  provider            varchar(20) NOT NULL,
  event_hash          char(64) NOT NULL UNIQUE,
  provider_ref        varchar(60) NOT NULL,
  transaction_status  varchar(30),
  payload             jsonb NOT NULL,
  received_at         timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_payment_events_ref ON public.payment_events(provider_ref);


CREATE TABLE IF NOT EXISTS public.consent_records (
  id               BIGSERIAL PRIMARY KEY,
  order_id         BIGINT NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  customer_id      BIGINT NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  participant_id   BIGINT REFERENCES public.participants(id) ON DELETE SET NULL,
  consent_version  varchar(30) NOT NULL,
  consent_text     text NOT NULL,
  ip_hash          char(64),
  user_agent       varchar(300),
  agreed_at        timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_consent_records_order ON public.consent_records(order_id);

CREATE TABLE IF NOT EXISTS public.follow_ups (
  id             BIGSERIAL PRIMARY KEY,
  order_id       BIGINT NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  admin_user_id  uuid REFERENCES public.admin_users(id) ON DELETE SET NULL,
  admin_name     varchar(150) NOT NULL,
  channel        varchar(20) NOT NULL DEFAULT 'whatsapp' CHECK (channel IN ('whatsapp', 'phone', 'email', 'other')),
  message        text,
  created_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_follow_ups_order ON public.follow_ups(order_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.notification_logs (
  id                   BIGSERIAL PRIMARY KEY,
  order_id             BIGINT NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  channel              varchar(20) NOT NULL CHECK (channel IN ('whatsapp', 'email')),
  kind                 varchar(30) NOT NULL CHECK (kind IN
                         ('confirmation', 'admin_new_order', 'payment_success', 'reminder_h1')),
  recipient            varchar(150) NOT NULL,
  status               varchar(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'failed')),
  attempts             integer NOT NULL DEFAULT 0,
  last_error           text,
  provider_message_id  varchar(150),
  sent_at              timestamptz,
  created_at           timestamptz NOT NULL DEFAULT now(),
  updated_at           timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_notification_logs UNIQUE (order_id, channel, kind, recipient)
);
CREATE TRIGGER trg_notification_logs_updated_at
  BEFORE UPDATE ON public.notification_logs
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.rate_limit_buckets (
  key            varchar(200) PRIMARY KEY,
  window_start   timestamptz NOT NULL,
  request_count  integer NOT NULL DEFAULT 1
);

CREATE VIEW public.product_sales_summary
WITH (security_invoker = true) AS
SELECT
  p.id,
  p.name,
  p.slug,
  p.image_url,
  p.price,
  p.cogs,
  p.track_inventory,
  p.stock,
  p.form_url,
  p.is_active,
  COUNT(o.id)::int AS total_order,
  COUNT(o.id) FILTER (WHERE o.payment_status = 'paid')::int AS total_paid,
  COUNT(o.id) FILTER (WHERE o.is_free AND o.order_status <> 'cancelled')::int AS total_free_confirmed,
  COALESCE(ROUND(
    100.0 * COUNT(o.id) FILTER (WHERE o.payment_status = 'paid')
    / NULLIF(COUNT(o.id) FILTER (WHERE NOT o.is_free), 0), 2), 0) AS paid_ratio_percent,
  COALESCE(SUM(o.quantity) FILTER (
    WHERE o.payment_status = 'paid' OR (o.is_free AND o.order_status <> 'cancelled')), 0)::int AS total_sold,
  COALESCE(SUM(o.total_amount) FILTER (WHERE o.payment_status = 'paid'), 0) AS gross_revenue,
  COALESCE(SUM(o.total_amount - o.cogs_snapshot * o.quantity) FILTER (WHERE o.payment_status = 'paid'), 0) AS net_revenue
FROM public.products p
LEFT JOIN public.orders o ON o.product_id = p.id
GROUP BY p.id;

CREATE OR REPLACE VIEW public.public_products AS
SELECT
  id, name, slug, tagline, description, image_url, price, track_inventory, stock,
  session_count, session_minutes_min, session_minutes_max, practice_percent,
  whatsapp_admin, meta_pixel_id, ga_measurement_id, created_at
FROM public.products
WHERE is_active = true;

CREATE OR REPLACE FUNCTION public.check_rate_limit(p_key text, p_max integer, p_window_seconds integer)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count integer;
BEGIN
  INSERT INTO public.rate_limit_buckets AS b (key, window_start, request_count)
  VALUES (p_key, now(), 1)
  ON CONFLICT (key) DO UPDATE SET
    request_count = CASE WHEN b.window_start + make_interval(secs => p_window_seconds) <= now()
                         THEN 1 ELSE b.request_count + 1 END,
    window_start  = CASE WHEN b.window_start + make_interval(secs => p_window_seconds) <= now()
                         THEN now() ELSE b.window_start END
  RETURNING request_count INTO v_count;
  RETURN v_count <= p_max;
END;
$$;

CREATE OR REPLACE FUNCTION public.create_registration_order(p jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_product        public.products%ROWTYPE;
  v_session        public.sessions%ROWTYPE;
  v_cohort         public.cohorts%ROWTYPE;
  v_product_id     bigint   := NULLIF(p->>'product_id', '')::bigint;
  v_session_id     bigint   := NULLIF(p->>'session_id', '')::bigint;
  v_cohort_id      bigint   := NULLIF(p->>'cohort_id', '')::bigint;
  v_checkout_id    bigint   := NULLIF(p->>'checkout_page_id', '')::bigint;
  v_scheme_id      smallint := NULLIF(p->>'learning_scheme_id', '')::smallint;
  v_method_id      smallint := NULLIF(p->>'learning_method_id', '')::smallint;
  v_occupation_id  smallint := NULLIF(p#>>'{customer,occupation_id}', '')::smallint;
  v_source         text     := COALESCE(NULLIF(p->>'source', ''), 'checkout');
  v_admin_entry    boolean;
  v_cust_name      text     := NULLIF(btrim(COALESCE(p#>>'{customer,name}', '')), '');
  v_cust_wa        text     := public.normalize_id_phone(p#>>'{customer,whatsapp}');
  v_cust_email     text     := NULLIF(lower(btrim(COALESCE(p#>>'{customer,email}', ''))), '');
  v_part_name      text     := NULLIF(btrim(COALESCE(p#>>'{participant,name}', '')), '');
  v_part_wa_raw    text     := NULLIF(btrim(COALESCE(p#>>'{participant,whatsapp}', '')), '');
  v_part_wa        text;
  v_qty            integer  := 1;
  v_unit_price     numeric(14,2);
  v_is_free        boolean;
  v_order_status   text;
  v_payment_status text;
  v_customer_id    bigint;
  v_participant_id bigint;
  v_order_id       bigint;
  v_payment_id     bigint;
  v_order_number   text;
  v_dup_key        text;
  v_is_dup         boolean := false;
  v_now_wib        timestamp := now() AT TIME ZONE 'Asia/Jakarta';
BEGIN
  IF v_source NOT IN ('checkout', 'embed', 'manual', 'bulk_import') THEN
    RAISE EXCEPTION 'INVALID_SOURCE';
  END IF;
  v_admin_entry := v_source IN ('manual', 'bulk_import');

  IF v_cust_name IS NULL THEN RAISE EXCEPTION 'CUSTOMER_NAME_REQUIRED'; END IF;
  IF v_cust_wa IS NULL THEN RAISE EXCEPTION 'INVALID_CUSTOMER_WHATSAPP'; END IF;
  IF v_cust_email IS NULL OR v_cust_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN
    RAISE EXCEPTION 'INVALID_CUSTOMER_EMAIL';
  END IF;
  IF v_part_wa_raw IS NOT NULL THEN
    v_part_wa := public.normalize_id_phone(v_part_wa_raw);
    IF v_part_wa IS NULL THEN RAISE EXCEPTION 'INVALID_PARTICIPANT_WHATSAPP'; END IF;
  END IF;
  IF NOT v_admin_entry AND NOT (p ? 'consent') THEN
    RAISE EXCEPTION 'CONSENT_REQUIRED';
  END IF;

  -- Produk
  SELECT * INTO v_product FROM public.products WHERE id = v_product_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'PRODUCT_NOT_FOUND'; END IF;
  IF NOT v_product.is_active AND NOT v_admin_entry THEN RAISE EXCEPTION 'PRODUCT_INACTIVE'; END IF;


  IF v_checkout_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.checkout_pages WHERE id = v_checkout_id AND product_id = v_product_id
  ) THEN
    RAISE EXCEPTION 'CHECKOUT_PAGE_PRODUCT_MISMATCH';
  END IF;

  IF v_session_id IS NOT NULL THEN
    SELECT * INTO v_session FROM public.sessions WHERE id = v_session_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'SESSION_NOT_FOUND'; END IF;
    IF v_session.product_id <> v_product_id THEN RAISE EXCEPTION 'SESSION_PRODUCT_MISMATCH'; END IF;
    IF NOT v_session.is_active THEN RAISE EXCEPTION 'SESSION_INACTIVE'; END IF;
    IF NOT v_admin_entry AND (v_session.session_date + v_session.start_time) <= v_now_wib THEN
      RAISE EXCEPTION 'SESSION_PAST';
    END IF;
    IF v_session.booked_count + v_qty > v_session.quota THEN RAISE EXCEPTION 'SESSION_FULL'; END IF;
    UPDATE public.sessions SET booked_count = booked_count + v_qty WHERE id = v_session_id;
  ELSIF NOT v_admin_entry AND EXISTS (
    SELECT 1 FROM public.sessions
    WHERE product_id = v_product_id AND is_active
      AND (session_date + start_time) > v_now_wib
  ) THEN
    RAISE EXCEPTION 'SESSION_REQUIRED';
  END IF;

  -- Cohort: row lock + validasi milik produk + kuota (NULL = tanpa batas)
  IF v_cohort_id IS NOT NULL THEN
    SELECT * INTO v_cohort FROM public.cohorts WHERE id = v_cohort_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'COHORT_NOT_FOUND'; END IF;
    IF v_cohort.product_id <> v_product_id THEN RAISE EXCEPTION 'COHORT_PRODUCT_MISMATCH'; END IF;
    IF NOT v_cohort.is_active THEN RAISE EXCEPTION 'COHORT_INACTIVE'; END IF;
    IF v_cohort.quota IS NOT NULL AND v_cohort.booked_count + v_qty > v_cohort.quota THEN
      RAISE EXCEPTION 'COHORT_FULL';
    END IF;
    UPDATE public.cohorts SET booked_count = booked_count + v_qty WHERE id = v_cohort_id;
  END IF;

  -- Lookup
  IF v_scheme_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.learning_schemes WHERE id = v_scheme_id AND is_active) THEN
    RAISE EXCEPTION 'INVALID_LEARNING_SCHEME';
  END IF;
  IF v_method_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.learning_methods WHERE id = v_method_id AND is_active) THEN
    RAISE EXCEPTION 'INVALID_LEARNING_METHOD';
  END IF;
  IF v_occupation_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.occupations WHERE id = v_occupation_id AND is_active) THEN
    RAISE EXCEPTION 'INVALID_OCCUPATION';
  END IF;

  -- Inventaris produk (opsional)
  IF v_product.track_inventory THEN
    SELECT * INTO v_product FROM public.products WHERE id = v_product_id FOR UPDATE;
    IF COALESCE(v_product.stock, 0) < v_qty THEN RAISE EXCEPTION 'OUT_OF_STOCK'; END IF;
    UPDATE public.products SET stock = stock - v_qty WHERE id = v_product_id;
  END IF;

  -- Customer (orang tua): buat atau perbarui berdasarkan email
  INSERT INTO public.customers (name, whatsapp, email, address, occupation_id, city)
  VALUES (
    v_cust_name, v_cust_wa, v_cust_email,
    NULLIF(btrim(COALESCE(p#>>'{customer,address}', '')), ''),
    v_occupation_id,
    NULLIF(btrim(COALESCE(p#>>'{customer,city}', '')), '')
  )
  ON CONFLICT ON CONSTRAINT uq_customers_email DO UPDATE SET
    name          = EXCLUDED.name,
    whatsapp      = EXCLUDED.whatsapp,
    address       = COALESCE(EXCLUDED.address, public.customers.address),
    occupation_id = COALESCE(EXCLUDED.occupation_id, public.customers.occupation_id),
    city          = COALESCE(EXCLUDED.city, public.customers.city)
  RETURNING id INTO v_customer_id;

  -- Participant (anak). Jika form tanpa data anak, peserta = pelanggan itu sendiri.
  INSERT INTO public.participants (customer_id, name, whatsapp, age_label, school_name, is_self)
  VALUES (
    v_customer_id,
    COALESCE(v_part_name, v_cust_name),
    v_part_wa,
    NULLIF(btrim(COALESCE(p#>>'{participant,age_label}', '')), ''),
    NULLIF(btrim(COALESCE(p#>>'{participant,school_name}', '')), ''),
    v_part_name IS NULL
  )
  ON CONFLICT ON CONSTRAINT uq_participants_customer_name DO UPDATE SET
    name        = EXCLUDED.name,
    whatsapp    = COALESCE(EXCLUDED.whatsapp, public.participants.whatsapp),
    age_label   = COALESCE(EXCLUDED.age_label, public.participants.age_label),
    school_name = COALESCE(EXCLUDED.school_name, public.participants.school_name)
  RETURNING id INTO v_participant_id;

  -- Penanda duplikat: produk + sesi + cohort + WA orang tua + nama anak
  v_dup_key := md5(concat_ws('|',
    v_product_id, COALESCE(v_session_id, 0), COALESCE(v_cohort_id, 0), v_cust_wa,
    lower(regexp_replace(btrim(COALESCE(v_part_name, v_cust_name)), '\s+', ' ', 'g'))));
  IF EXISTS (SELECT 1 FROM public.orders WHERE duplicate_key = v_dup_key AND order_status <> 'cancelled') THEN
    v_is_dup := true;
    UPDATE public.orders SET is_duplicate = true
    WHERE duplicate_key = v_dup_key AND order_status <> 'cancelled' AND NOT is_duplicate;
  END IF;

  -- Harga & status
  v_unit_price := v_product.price;
  IF v_admin_entry AND NULLIF(p->>'unit_price', '') IS NOT NULL THEN
    v_unit_price := (p->>'unit_price')::numeric;
    IF v_unit_price < 0 THEN RAISE EXCEPTION 'INVALID_PRICE'; END IF;
  END IF;
  v_is_free := (v_unit_price = 0);

  IF v_is_free THEN
    v_order_status := 'confirmed';
    v_payment_status := 'free';
  ELSIF v_admin_entry AND p->>'manual_payment_status' = 'paid' THEN
    v_order_status := 'confirmed';
    v_payment_status := 'paid';
  ELSE
    v_order_status := 'pending';
    v_payment_status := 'unpaid';
  END IF;

  v_order_number := public.generate_order_number();

  INSERT INTO public.orders (
    order_number, customer_id, product_id, participant_id, session_id, cohort_id, checkout_page_id,
    learning_scheme_id, learning_method_id, quantity, unit_price, cogs_snapshot,
    order_status, payment_status, is_free, form_answers, city, source, visitor_session_id,
    utm_source, utm_medium, utm_campaign, utm_content, utm_term,
    receipt_token_hash, duplicate_key, is_duplicate, notes, created_by
  ) VALUES (
    v_order_number, v_customer_id, v_product_id, v_participant_id, v_session_id, v_cohort_id, v_checkout_id,
    v_scheme_id, v_method_id, v_qty, v_unit_price, COALESCE(v_product.cogs, 0),
    v_order_status, v_payment_status, v_is_free,
    COALESCE(p->'form_answers', '{}'::jsonb),
    NULLIF(btrim(COALESCE(p#>>'{customer,city}', '')), ''),
    v_source,
    NULLIF(p#>>'{tracking,visitor_session_id}', ''),
    NULLIF(p#>>'{tracking,utm_source}', ''),
    NULLIF(p#>>'{tracking,utm_medium}', ''),
    NULLIF(p#>>'{tracking,utm_campaign}', ''),
    NULLIF(p#>>'{tracking,utm_content}', ''),
    NULLIF(p#>>'{tracking,utm_term}', ''),
    NULLIF(p->>'receipt_token_hash', ''),
    v_dup_key, v_is_dup,
    NULLIF(p->>'notes', ''),
    NULLIF(p->>'created_by', '')::uuid
  )
  RETURNING id INTO v_order_id;

  -- Payment
  INSERT INTO public.payments (order_id, amount, method, status, paid_at, provider, provider_ref)
  VALUES (
    v_order_id,
    v_unit_price * v_qty,
    CASE WHEN v_is_free THEN 'free' WHEN v_payment_status = 'paid' THEN 'manual' ELSE NULL END,
    CASE WHEN v_is_free THEN 'free' WHEN v_payment_status = 'paid' THEN 'success' ELSE 'pending' END,
    CASE WHEN v_is_free OR v_payment_status = 'paid' THEN now() ELSE NULL END,
    CASE WHEN v_is_free THEN 'free' WHEN v_admin_entry AND v_payment_status = 'paid' THEN 'manual' ELSE 'midtrans' END,
    CASE WHEN v_is_free OR v_payment_status = 'paid' THEN NULL ELSE v_order_number END
  )
  RETURNING id INTO v_payment_id;

  -- Catatan persetujuan orang tua/wali (UU PDP)
  IF p ? 'consent' THEN
    INSERT INTO public.consent_records (order_id, customer_id, participant_id, consent_version, consent_text, ip_hash, user_agent)
    VALUES (
      v_order_id, v_customer_id, v_participant_id,
      COALESCE(NULLIF(p#>>'{consent,version}', ''), 'v1'),
      COALESCE(NULLIF(p#>>'{consent,text}', ''), 'Persetujuan orang tua/wali atas pemrosesan data anak.'),
      NULLIF(p#>>'{consent,ip_hash}', ''),
      left(NULLIF(p#>>'{consent,user_agent}', ''), 300)
    );
  END IF;

  RETURN jsonb_build_object(
    'order_id', v_order_id,
    'order_number', v_order_number,
    'customer_id', v_customer_id,
    'participant_id', v_participant_id,
    'payment_id', v_payment_id,
    'order_status', v_order_status,
    'payment_status', v_payment_status,
    'is_free', v_is_free,
    'total_amount', v_unit_price * v_qty,
    'is_duplicate', v_is_dup
  );
END;
$$;

-- Ubah status order (dipakai Mark As / pembatalan); melepas / mengambil ulang kuota secara atomik.
CREATE OR REPLACE FUNCTION public.transition_order_status(p_order_id bigint, p_new_status text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order   public.orders%ROWTYPE;
  v_session public.sessions%ROWTYPE;
  v_cohort  public.cohorts%ROWTYPE;
  v_product public.products%ROWTYPE;
BEGIN
  IF p_new_status NOT IN ('pending', 'confirmed', 'completed', 'cancelled') THEN
    RAISE EXCEPTION 'INVALID_ORDER_STATUS';
  END IF;

  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'ORDER_NOT_FOUND'; END IF;
  IF v_order.order_status = p_new_status THEN RETURN; END IF;

  SELECT * INTO v_product FROM public.products WHERE id = v_order.product_id FOR UPDATE;

  IF p_new_status = 'cancelled' THEN
    -- Lepas kuota
    IF v_order.session_id IS NOT NULL THEN
      UPDATE public.sessions SET booked_count = GREATEST(0, booked_count - v_order.quantity)
      WHERE id = v_order.session_id;
    END IF;
    IF v_order.cohort_id IS NOT NULL THEN
      UPDATE public.cohorts SET booked_count = GREATEST(0, booked_count - v_order.quantity)
      WHERE id = v_order.cohort_id;
    END IF;
    IF v_product.track_inventory THEN
      UPDATE public.products SET stock = COALESCE(stock, 0) + v_order.quantity WHERE id = v_product.id;
    END IF;
  ELSIF v_order.order_status = 'cancelled' THEN
    -- Ambil ulang kuota (dengan lock & cek)
    IF v_order.session_id IS NOT NULL THEN
      SELECT * INTO v_session FROM public.sessions WHERE id = v_order.session_id FOR UPDATE;
      IF v_session.booked_count + v_order.quantity > v_session.quota THEN RAISE EXCEPTION 'SESSION_FULL'; END IF;
      UPDATE public.sessions SET booked_count = booked_count + v_order.quantity WHERE id = v_order.session_id;
    END IF;
    IF v_order.cohort_id IS NOT NULL THEN
      SELECT * INTO v_cohort FROM public.cohorts WHERE id = v_order.cohort_id FOR UPDATE;
      IF v_cohort.quota IS NOT NULL AND v_cohort.booked_count + v_order.quantity > v_cohort.quota THEN
        RAISE EXCEPTION 'COHORT_FULL';
      END IF;
      UPDATE public.cohorts SET booked_count = booked_count + v_order.quantity WHERE id = v_order.cohort_id;
    END IF;
    IF v_product.track_inventory THEN
      IF COALESCE(v_product.stock, 0) < v_order.quantity THEN RAISE EXCEPTION 'OUT_OF_STOCK'; END IF;
      UPDATE public.products SET stock = stock - v_order.quantity WHERE id = v_product.id;
    END IF;
  END IF;

  UPDATE public.orders SET order_status = p_new_status WHERE id = p_order_id;
END;
$$;

-- Webhook Midtrans: idempoten (event identik diabaikan) & tidak pernah menurunkan status 'success'.
-- Verifikasi tanda tangan SHA-512 dilakukan di server sebelum memanggil fungsi ini.
CREATE OR REPLACE FUNCTION public.process_midtrans_webhook(p jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_payment   public.payments%ROWTYPE;
  v_order     public.orders%ROWTYPE;
  v_ref       text := p->>'order_id';
  v_tx_status text := p->>'transaction_status';
  v_fraud     text := COALESCE(p->>'fraud_status', 'accept');
  v_target    text;
  v_order_pay text;
  v_inserted  bigint;
BEGIN
  INSERT INTO public.payment_events (provider, event_hash, provider_ref, transaction_status, payload)
  VALUES ('midtrans', p->>'event_hash', v_ref, v_tx_status, p->'raw')
  ON CONFLICT (event_hash) DO NOTHING
  RETURNING id INTO v_inserted;

  IF v_inserted IS NULL THEN
    RETURN jsonb_build_object('duplicate', true, 'changed', false);
  END IF;

  SELECT * INTO v_payment FROM public.payments
  WHERE provider = 'midtrans' AND provider_ref = v_ref
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'PAYMENT_NOT_FOUND'; END IF;

  SELECT * INTO v_order FROM public.orders WHERE id = v_payment.order_id FOR UPDATE;

  IF NULLIF(p->>'gross_amount', '') IS NOT NULL
     AND (p->>'gross_amount')::numeric <> v_payment.amount THEN
    RAISE EXCEPTION 'AMOUNT_MISMATCH';
  END IF;

  v_target := CASE
    WHEN v_tx_status = 'settlement' THEN 'success'
    WHEN v_tx_status = 'capture' AND v_fraud = 'accept' THEN 'success'
    WHEN v_tx_status IN ('capture', 'pending') THEN 'pending'
    WHEN v_tx_status = 'expire' THEN 'expired'
    WHEN v_tx_status IN ('deny', 'cancel', 'failure') THEN 'failed'
    WHEN v_tx_status IN ('refund', 'partial_refund') THEN 'refunded'
    ELSE v_payment.status
  END;

  -- Jangan turunkan status yang sudah 'success' kecuali refund
  IF v_payment.status = 'success' AND v_target NOT IN ('success', 'refunded') THEN
    RETURN jsonb_build_object('duplicate', false, 'changed', false, 'order_id', v_order.id);
  END IF;
  IF v_payment.status = v_target THEN
    RETURN jsonb_build_object('duplicate', false, 'changed', false, 'order_id', v_order.id);
  END IF;

  v_order_pay := CASE v_target
    WHEN 'success' THEN 'paid'
    WHEN 'pending' THEN 'pending'
    WHEN 'expired' THEN 'expired'
    WHEN 'failed' THEN 'failed'
    WHEN 'refunded' THEN 'refunded'
    ELSE v_order.payment_status
  END;

  UPDATE public.payments SET
    status = v_target,
    method = COALESCE(NULLIF(p->>'payment_type', ''), method),
    provider_transaction_id = COALESCE(NULLIF(p->>'transaction_id', ''), provider_transaction_id),
    raw_payload = COALESCE(p->'raw', raw_payload),
    paid_at = CASE WHEN v_target = 'success' THEN COALESCE(paid_at, now()) ELSE paid_at END
  WHERE id = v_payment.id;

  UPDATE public.orders SET payment_status = v_order_pay WHERE id = v_order.id;

  IF v_target = 'success' AND v_order.order_status IN ('pending', 'cancelled') THEN
    PERFORM public.transition_order_status(v_order.id, 'confirmed');
  ELSIF v_target IN ('expired', 'failed', 'refunded') AND v_order.order_status IN ('pending', 'confirmed') THEN
    PERFORM public.transition_order_status(v_order.id, 'cancelled');
  END IF;

  RETURN jsonb_build_object(
    'duplicate', false,
    'changed', true,
    'order_id', v_order.id,
    'order_number', v_order.order_number,
    'payment_status', v_order_pay
  );
END;
$$;

-- =====================================================
-- 13. ROW LEVEL SECURITY
-- Publik (anon) TIDAK bisa membaca customers, participants, orders, payments, dll.
-- Order hanya ditulis oleh server (koneksi database server / service_role).
-- =====================================================
ALTER TABLE public.occupations          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.learning_schemes     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.learning_methods     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customers            ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products             ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_benefits     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cohorts              ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders               ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments             ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_users          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.participants         ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sessions             ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_form_fields  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.checkout_pages       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.page_views           ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_events       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.consent_records      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.follow_ups           ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_logs    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rate_limit_buckets   ENABLE ROW LEVEL SECURITY;

-- Dipakai policy publik (anon tidak bisa membaca tabel products secara langsung)
CREATE OR REPLACE FUNCTION public.is_product_active(p_product_id bigint)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM public.products WHERE id = p_product_id AND is_active);
$$;

-- Admin: akses penuh untuk admin aktif (dipakai dashboard + realtime)
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'occupations', 'learning_schemes', 'learning_methods', 'customers', 'products',
    'product_benefits', 'cohorts', 'orders', 'payments', 'participants', 'sessions',
    'product_form_fields', 'checkout_pages', 'follow_ups', 'notification_logs'
  ] LOOP
    EXECUTE format('DROP POLICY IF EXISTS admin_all ON public.%I', t);
    EXECUTE format(
      'CREATE POLICY admin_all ON public.%I FOR ALL TO authenticated USING (public.is_active_admin()) WITH CHECK (public.is_active_admin())',
      t
    );
  END LOOP;

  FOREACH t IN ARRAY ARRAY['page_views', 'payment_events', 'consent_records'] LOOP
    EXECUTE format('DROP POLICY IF EXISTS admin_read ON public.%I', t);
    EXECUTE format(
      'CREATE POLICY admin_read ON public.%I FOR SELECT TO authenticated USING (public.is_active_admin())',
      t
    );
  END LOOP;
END $$;

DROP POLICY IF EXISTS admin_users_read ON public.admin_users;
CREATE POLICY admin_users_read ON public.admin_users
  FOR SELECT TO authenticated
  USING (id = auth.uid() OR public.is_active_admin());

-- Publik: hanya konfigurasi non-pribadi dari produk aktif
DROP POLICY IF EXISTS public_read ON public.occupations;
CREATE POLICY public_read ON public.occupations FOR SELECT TO anon, authenticated USING (is_active);
DROP POLICY IF EXISTS public_read ON public.learning_schemes;
CREATE POLICY public_read ON public.learning_schemes FOR SELECT TO anon, authenticated USING (is_active);
DROP POLICY IF EXISTS public_read ON public.learning_methods;
CREATE POLICY public_read ON public.learning_methods FOR SELECT TO anon, authenticated USING (is_active);

DROP POLICY IF EXISTS public_read ON public.product_benefits;
CREATE POLICY public_read ON public.product_benefits FOR SELECT TO anon, authenticated
  USING (public.is_product_active(product_id));
DROP POLICY IF EXISTS public_read ON public.cohorts;
CREATE POLICY public_read ON public.cohorts FOR SELECT TO anon, authenticated
  USING (is_active AND public.is_product_active(product_id));
DROP POLICY IF EXISTS public_read ON public.sessions;
CREATE POLICY public_read ON public.sessions FOR SELECT TO anon, authenticated
  USING (is_active AND public.is_product_active(product_id));
DROP POLICY IF EXISTS public_read ON public.product_form_fields;
CREATE POLICY public_read ON public.product_form_fields FOR SELECT TO anon, authenticated
  USING (is_active AND public.is_product_active(product_id));
DROP POLICY IF EXISTS public_read ON public.checkout_pages;
CREATE POLICY public_read ON public.checkout_pages FOR SELECT TO anon, authenticated
  USING (is_active AND public.is_product_active(product_id));

-- Hak akses view & fungsi
REVOKE ALL ON public.product_sales_summary FROM anon;
GRANT SELECT ON public.product_sales_summary TO authenticated;
GRANT SELECT ON public.public_products TO anon, authenticated;

REVOKE ALL ON FUNCTION public.create_registration_order(jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.transition_order_status(bigint, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.process_midtrans_webhook(jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.check_rate_limit(text, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_registration_order(jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.transition_order_status(bigint, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.process_midtrans_webhook(jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.check_rate_limit(text, integer, integer) TO service_role;

-- Realtime untuk dashboard (tetap dibatasi RLS)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.orders, public.sessions, public.payments, public.follow_ups;
  END IF;
END $$;


-- =============================================================================
-- BAGIAN 3: SEED KONFIGURASI PRODUK & FORM (seed.sql)
-- =============================================================================

-- supabase/seed.sql
-- Konfigurasi awal (bukan data transaksi): produk AI Day, 15 field form sesuai urutan,
-- benefit, dan checkout page default. Aman dijalankan berulang (idempoten).
-- Jadwal sesi TIDAK diisi di sini: tambahkan dari Dashboard Admin (Tahap 3) atau
-- sementara lewat supabase/sessions_ai_day.sql.


-- 1. Produk AI Day (sudah ada di seed schema dasar; dilengkapi di sini)
INSERT INTO public.products (name, slug, price, is_active)
VALUES ('AI Day: Code & build simple project using AI', 'ai-day', 0, true)
ON CONFLICT (slug) DO NOTHING;

UPDATE public.products SET
  tagline = 'Kelas offline seru: anak belajar AI & coding lalu membangun project sederhana',
  description = COALESCE(description,
    'AI Day adalah kelas pengenalan kecerdasan buatan (AI) dan dasar coding Python untuk anak. '
    || 'Anak akan mencoba langsung membangun project sederhana dengan bantuan AI, didampingi mentor, '
    || 'secara offline di Kodiokids Gading Serpong.'),
  form_url = '/checkout/ai-day',
  whatsapp_admin = '6287776059620'
WHERE slug = 'ai-day';

UPDATE public.products SET
  form_url = COALESCE(form_url, '/checkout/intro-to-python'),
  whatsapp_admin = COALESCE(whatsapp_admin, '6287776059620')
WHERE slug = 'intro-to-python';

-- 2. Benefit AI Day (hanya jika belum ada)
INSERT INTO public.product_benefits (product_id, benefit, sort_order)
SELECT p.id, b.benefit, b.ord
FROM public.products p,
     (VALUES
       ('Belajar konsep dasar AI dengan cara yang mudah dipahami anak', 1),
       ('Praktik langsung membangun project sederhana menggunakan AI', 2),
       ('Didampingi mentor secara offline di Kodiokids Gading Serpong', 3),
       ('Gratis (Rp0) dengan kuota terbatas per sesi', 4)
     ) AS b(benefit, ord)
WHERE p.slug = 'ai-day'
  AND NOT EXISTS (SELECT 1 FROM public.product_benefits pb WHERE pb.product_id = p.id);

-- 3. Checkout page default
INSERT INTO public.checkout_pages (product_id, slug, name, headline, subheadline, is_default)
SELECT id, 'ai-day', 'Checkout Utama AI Day', 'Formulir Pendaftaran AI Day',
       'Lengkapi data orang tua dan anak, lalu pilih jadwal sesi (WIB).', true
FROM public.products WHERE slug = 'ai-day'
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.checkout_pages (product_id, slug, name, headline, subheadline, is_default)
SELECT id, 'intro-to-python', 'Checkout Utama Intro to Python', 'Pendaftaran Intro to Python Programming Fast Track',
       'Lengkapi data diri Anda untuk mendaftar.', true
FROM public.products WHERE slug = 'intro-to-python'
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.product_form_fields
  (product_id, field_key, label, field_type, placeholder, helper_text, is_required, sort_order, options, options_source, maps_to)
SELECT p.id, f.field_key, f.label, f.field_type, f.placeholder, f.helper_text, f.is_required, f.sort_order, f.options::jsonb, NULL, f.maps_to
FROM public.products p,
(VALUES
  ('parent_name', 'Nama Orang Tua', 'text', 'Nama lengkap orang tua', NULL, true, 1, '[]', 'customer.name'),
  ('parent_whatsapp', 'Nomor WhatsApp Orang Tua', 'tel', '08xxxxxxxxxx', 'Format 08..., 62..., atau +62...', true, 2, '[]', 'customer.whatsapp'),
  ('parent_email', 'Email Orang Tua/Wali', 'email', 'nama@email.com', 'Konfirmasi pendaftaran dikirim ke email ini', true, 3, '[]', 'customer.email'),
  ('child_name', 'Nama Anak', 'text', 'Nama lengkap anak', NULL, true, 4, '[]', 'participant.name'),
  ('child_whatsapp', 'Nomor WhatsApp Anak (opsional)', 'tel', '08xxxxxxxxxx', 'Boleh dikosongkan', false, 5, '[]', 'participant.whatsapp'),
  ('child_age', 'Pilih Usia Anak Anda', 'select', 'Pilih usia', NULL, true, 6,
     '["7 tahun","8 tahun","9 tahun","10 tahun","11 tahun","12 tahun","13 tahun","14 tahun","15 tahun"]', 'participant.age_label'),
  ('school_name', 'Nama Sekolah', 'text', 'Nama sekolah anak', NULL, true, 7, '[]', 'participant.school_name'),
  ('domicile', 'Domisili Saat Ini', 'textarea', 'Contoh: Gading Serpong, Tangerang', 'Tuliskan kecamatan dan kota', true, 8, '[]', 'customer.address'),
  ('can_operate_computer', 'Apakah sudah bisa mengoperasikan Laptop/Komputer?', 'select', 'Pilih jawaban', NULL, true, 9,
     '["Sudah bisa","Masih belajar","Belum bisa"]', NULL),
  ('python_experience', 'Apakah sudah pernah belajar coding python sebelumnya?', 'select', 'Pilih jawaban', NULL, true, 10,
     '["Belum pernah","Sudah pernah"]', NULL),
  ('known_languages', 'Bahasa Pemrograman yang sudah pernah dipelajari?', 'text', '-', 'Isi "-" jika belum pernah', true, 11, '[]', NULL),
  ('session_date', 'Pilih tanggal untuk mengikuti AI Day', 'session_date', 'Pilih tanggal', 'Jadwal dalam WIB', true, 12, '[]', NULL),
  ('session_time', 'Pilih waktu untuk mengikuti AI Day', 'session_time', 'Pilih waktu', 'Pilihan waktu mengikuti tanggal', true, 13, '[]', 'order.session_id'),
  ('can_attend_offline', 'Apakah pasti bisa hadir offline di Kodiokids Gading Serpong?', 'select', 'Pilih jawaban', NULL, true, 14,
     '["Ya, pasti bisa hadir","Belum pasti"]', NULL),
  ('joined_full_program', 'Apakah sudah pernah mengikuti full program di Kodiokids?', 'select', 'Pilih jawaban', NULL, true, 15,
     '["Belum pernah","Sudah pernah"]', NULL)
) AS f(field_key, label, field_type, placeholder, helper_text, is_required, sort_order, options, maps_to)
WHERE p.slug = 'ai-day'
ON CONFLICT (product_id, field_key) DO NOTHING;

INSERT INTO public.product_form_fields
  (product_id, field_key, label, field_type, placeholder, helper_text, is_required, sort_order, options, options_source, maps_to)
SELECT p.id, f.field_key, f.label, f.field_type, f.placeholder, NULL, f.is_required, f.sort_order, '[]'::jsonb, f.options_source, f.maps_to
FROM public.products p,
(VALUES
  ('name', 'Nama', 'text', 'Nama lengkap', true, 1, NULL, 'customer.name'),
  ('whatsapp', 'No Handphone/WhatsApp', 'tel', '08xxxxxxxxxx', true, 2, NULL, 'customer.whatsapp'),
  ('email', 'Email', 'email', 'nama@email.com', true, 3, NULL, 'customer.email'),
  ('address', 'Alamat Saat Ini', 'textarea', 'Kecamatan dan kota', true, 4, NULL, 'customer.address'),
  ('occupation', 'Kesibukan Saat Ini', 'select', 'Pilih kesibukan', true, 5, 'occupations', 'customer.occupation_id'),
  ('learning_scheme', 'Skema Belajar', 'select', 'Pilih skema', true, 6, 'learning_schemes', 'order.learning_scheme_id'),
  ('learning_method', 'Metode Belajar', 'select', 'Pilih metode', true, 7, 'learning_methods', 'order.learning_method_id'),
  ('cohort', 'Rencana Ikut Cohort Berapa?', 'cohort', 'Pilih cohort', true, 8, NULL, 'order.cohort_id')
) AS f(field_key, label, field_type, placeholder, is_required, sort_order, options_source, maps_to)
WHERE p.slug = 'intro-to-python'
ON CONFLICT (product_id, field_key) DO NOTHING;

INSERT INTO public.sessions (product_id, session_date, start_time, end_time, location, quota)
SELECT p.id, s.session_date::date, s.start_time::time, s.end_time::time, s.location, s.quota
FROM public.products p,
(VALUES
  ('2026-12-20', '09:00', '11:00', 'Kodiokids Gading Serpong', 15),
  ('2026-12-20', '13:00', '15:00', 'Kodiokids Gading Serpong', 15),
  ('2026-12-27', '09:00', '11:00', 'Kodiokids Gading Serpong', 15)
) AS s(session_date, start_time, end_time, location, quota)
WHERE p.slug = 'ai-day'
ON CONFLICT ON CONSTRAINT uq_sessions_slot DO NOTHING;


COMMIT;