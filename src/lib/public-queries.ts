import { dbQuery, dbQueryOne, isDatabaseConfigured } from "@/lib/db";
import { hashReceiptToken } from "@/lib/security";
import type {
  CheckoutPage,
  OptionsSource,
  ProductCohort,
  ProductFormField,
  ProductSession,
  PublicOrderReceipt,
  PublicProduct,
  SelectOption,
} from "@/types/database";

const PRODUCT_COLUMNS = `
  id::text, name, slug, tagline, description, image_url, price,
  session_count, session_minutes_min, session_minutes_max, practice_percent,
  whatsapp_admin, meta_pixel_id, ga_measurement_id`;

// Sesi yang masih akan datang (WIB)
const UPCOMING_SESSION_FILTER = `
  is_active AND (session_date + start_time) > (now() AT TIME ZONE 'Asia/Jakarta')`;

export async function getActivePublicProducts(): Promise<PublicProduct[]> {
  if (!isDatabaseConfigured()) return [];
  return dbQuery<PublicProduct>(
    `SELECT ${PRODUCT_COLUMNS} FROM public.products WHERE is_active ORDER BY created_at DESC`
  );
}

export async function getUpcomingSessions(productId: string): Promise<ProductSession[]> {
  return dbQuery<ProductSession>(
    `SELECT id::text, product_id::text, session_date, start_time::text, end_time::text,
            location, quota, booked_count
       FROM public.sessions
      WHERE product_id = $1 AND ${UPCOMING_SESSION_FILTER}
      ORDER BY session_date, start_time`,
    [productId]
  );
}

export async function getActiveCohorts(productId: string): Promise<ProductCohort[]> {
  return dbQuery<ProductCohort>(
    `SELECT id::text, name, start_date, end_date, quota, booked_count
       FROM public.cohorts
      WHERE product_id = $1 AND is_active
      ORDER BY start_date NULLS LAST, name`,
    [productId]
  );
}

export async function getSalesPageData(slug: string): Promise<{
  product: PublicProduct;
  benefits: string[];
  sessions: ProductSession[];
  cohorts: ProductCohort[];
  defaultCheckout: CheckoutPage | null;
} | null> {
  if (!isDatabaseConfigured()) return null;

  const product = await dbQueryOne<PublicProduct>(
    `SELECT ${PRODUCT_COLUMNS} FROM public.products WHERE slug = $1 AND is_active`,
    [slug]
  );
  if (!product) return null;

  const [benefitRows, sessions, cohorts, defaultCheckout] = await Promise.all([
    dbQuery<{ benefit: string }>(
      "SELECT benefit FROM public.product_benefits WHERE product_id = $1 ORDER BY sort_order, id",
      [product.id]
    ),
    getUpcomingSessions(product.id),
    getActiveCohorts(product.id),
    dbQueryOne<CheckoutPage>(
      `SELECT id::text, product_id::text, slug, name, headline, subheadline
         FROM public.checkout_pages
        WHERE product_id = $1 AND is_active
        ORDER BY is_default DESC, created_at
        LIMIT 1`,
      [product.id]
    ),
  ]);

  return {
    product,
    benefits: benefitRows.map((b) => b.benefit),
    sessions,
    cohorts,
    defaultCheckout,
  };
}

async function loadLookupOptions(source: OptionsSource): Promise<SelectOption[]> {
  if (source === "learning_methods") {
    const rows = await dbQuery<{ id: string; name: string; location: string | null }>(
      "SELECT id::text, name, location FROM public.learning_methods WHERE is_active ORDER BY id"
    );
    return rows.map((r) => ({ value: r.id, label: r.location ? `${r.name} (${r.location})` : r.name }));
  }
  const table = source === "occupations" ? "occupations" : "learning_schemes";
  const rows = await dbQuery<{ id: string; name: string }>(
    `SELECT id::text, name FROM public.${table} WHERE is_active ORDER BY id`
  );
  return rows.map((r) => ({ value: r.id, label: r.name }));
}

export async function getFormFields(productId: string): Promise<ProductFormField[]> {
  const rows = await dbQuery<Omit<ProductFormField, "resolved_options">>(
    `SELECT id::text, field_key, label, field_type, placeholder, helper_text,
            is_required, sort_order, options, options_source, maps_to
       FROM public.product_form_fields
      WHERE product_id = $1 AND is_active
      ORDER BY sort_order, id`,
    [productId]
  );

  const sources = Array.from(
    new Set(rows.map((r) => r.options_source).filter((s): s is OptionsSource => Boolean(s)))
  );
  const lookupEntries = await Promise.all(
    sources.map(async (s) => [s, await loadLookupOptions(s)] as const)
  );
  const lookups = new Map<OptionsSource, SelectOption[]>(lookupEntries);

  return rows.map((r) => {
    const staticOptions = Array.isArray(r.options) ? r.options.map(String) : [];
    return {
      ...r,
      options: staticOptions,
      resolved_options: r.options_source
        ? lookups.get(r.options_source) || []
        : staticOptions.map((o) => ({ value: o, label: o })),
    };
  });
}

export async function getCheckoutPageData(checkoutSlug: string): Promise<{
  checkoutPage: CheckoutPage;
  product: PublicProduct;
  fields: ProductFormField[];
  sessions: ProductSession[];
  cohorts: ProductCohort[];
} | null> {
  if (!isDatabaseConfigured()) return null;

  const checkoutPage = await dbQueryOne<CheckoutPage>(
    `SELECT cp.id::text, cp.product_id::text, cp.slug, cp.name, cp.headline, cp.subheadline
       FROM public.checkout_pages cp
       JOIN public.products p ON p.id = cp.product_id
      WHERE cp.slug = $1 AND cp.is_active AND p.is_active`,
    [checkoutSlug]
  );
  if (!checkoutPage) return null;

  const [product, fields, sessions, cohorts] = await Promise.all([
    dbQueryOne<PublicProduct>(`SELECT ${PRODUCT_COLUMNS} FROM public.products WHERE id = $1`, [
      checkoutPage.product_id,
    ]),
    getFormFields(checkoutPage.product_id),
    getUpcomingSessions(checkoutPage.product_id),
    getActiveCohorts(checkoutPage.product_id),
  ]);
  if (!product) return null;

  return { checkoutPage, product, fields, sessions, cohorts };
}

export async function getPublicOrderReceipt(
  orderNumber: string,
  rawToken: string
): Promise<PublicOrderReceipt | null> {
  if (!rawToken || !orderNumber || !isDatabaseConfigured()) return null;

  return dbQueryOne<PublicOrderReceipt>(
    `SELECT o.order_number, p.name AS product_name, p.slug AS product_slug,
            o.is_free, o.total_amount, o.order_status, o.payment_status,
            c.name AS customer_name, COALESCE(pt.name, c.name) AS participant_name,
            s.session_date, s.start_time::text, s.end_time::text, s.location,
            co.name AS cohort_name, p.whatsapp_admin,
            p.meta_pixel_id, p.ga_measurement_id
       FROM public.orders o
       JOIN public.products p ON p.id = o.product_id
       JOIN public.customers c ON c.id = o.customer_id
       LEFT JOIN public.participants pt ON pt.id = o.participant_id
       LEFT JOIN public.sessions s ON s.id = o.session_id
       LEFT JOIN public.cohorts co ON co.id = o.cohort_id
      WHERE o.order_number = $1 AND o.receipt_token_hash = $2`,
    [orderNumber, hashReceiptToken(rawToken)]
  );
}
