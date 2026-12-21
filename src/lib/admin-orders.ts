export function buildOrderWhereClause(searchParams: URLSearchParams) {
  const conditions: string[] = [];
  const params: unknown[] = [];

  const q = searchParams.get("q")?.trim();
  if (q) {
    params.push(`%${q}%`);
    const idx = params.length;
    conditions.push(
      `(o.order_number ILIKE $${idx} OR c.name ILIKE $${idx} OR c.whatsapp ILIKE $${idx} OR c.email ILIKE $${idx} OR COALESCE(pt.name,'') ILIKE $${idx} OR COALESCE(o.city,'') ILIKE $${idx})`
    );
  }

  const productId = searchParams.get("product_id");
  if (productId && /^\d+$/.test(productId)) {
    params.push(productId);
    conditions.push(`o.product_id = $${params.length}`);
  }

  const orderStatus = searchParams.get("order_status");
  if (orderStatus && ["pending", "confirmed", "completed", "cancelled"].includes(orderStatus)) {
    params.push(orderStatus);
    conditions.push(`o.order_status = $${params.length}`);
  }

  const paymentStatus = searchParams.get("payment_status");
  if (
    paymentStatus &&
    ["free", "unpaid", "pending", "paid", "failed", "expired", "refunded"].includes(paymentStatus)
  ) {
    params.push(paymentStatus);
    conditions.push(`o.payment_status = $${params.length}`);
  }

  if (searchParams.get("duplicates_only") === "1") {
    conditions.push("o.is_duplicate = true");
  }

  const from = searchParams.get("from");
  if (from && /^\d{4}-\d{2}-\d{2}$/.test(from)) {
    params.push(from);
    conditions.push(`(o.created_at AT TIME ZONE 'Asia/Jakarta')::date >= $${params.length}::date`);
  }

  const to = searchParams.get("to");
  if (to && /^\d{4}-\d{2}-\d{2}$/.test(to)) {
    params.push(to);
    conditions.push(`(o.created_at AT TIME ZONE 'Asia/Jakarta')::date <= $${params.length}::date`);
  }

  const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
  return { whereSql, params };
}
