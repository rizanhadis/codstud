// Tipe data mengikuti schema dasar (BIGSERIAL id dikirim sebagai string) + migrasi 0002.

export type OrderStatus = "pending" | "confirmed" | "completed" | "cancelled";
export type PaymentStatus =
  | "free"
  | "unpaid"
  | "pending"
  | "paid"
  | "failed"
  | "expired"
  | "refunded";

export type FormFieldType =
  | "text"
  | "textarea"
  | "tel"
  | "email"
  | "select"
  | "radio"
  | "checkbox"
  | "session_date"
  | "session_time"
  | "cohort";

export type FieldMapsTo =
  | "customer.name"
  | "customer.whatsapp"
  | "customer.email"
  | "customer.address"
  | "customer.occupation_id"
  | "participant.name"
  | "participant.whatsapp"
  | "participant.age_label"
  | "participant.school_name"
  | "order.learning_scheme_id"
  | "order.learning_method_id"
  | "order.cohort_id"
  | "order.session_id";

export type OptionsSource = "occupations" | "learning_schemes" | "learning_methods";

export interface PublicProduct {
  id: string;
  name: string;
  slug: string;
  tagline: string | null;
  description: string | null;
  image_url: string | null;
  price: number;
  session_count: number | null;
  session_minutes_min: number | null;
  session_minutes_max: number | null;
  practice_percent: number | null;
  whatsapp_admin: string | null;
  meta_pixel_id: string | null;
  ga_measurement_id: string | null;
}

export interface ProductSession {
  id: string;
  product_id: string;
  session_date: string; // YYYY-MM-DD (WIB)
  start_time: string; // HH:MM:SS (WIB)
  end_time: string;
  location: string;
  quota: number;
  booked_count: number;
}

export interface ProductCohort {
  id: string;
  name: string;
  start_date: string | null;
  end_date: string | null;
  quota: number | null;
  booked_count: number;
}

export interface SelectOption {
  value: string;
  label: string;
}

export interface ProductFormField {
  id: string;
  field_key: string;
  label: string;
  field_type: FormFieldType;
  placeholder: string | null;
  helper_text: string | null;
  is_required: boolean;
  sort_order: number;
  options: string[];
  options_source: OptionsSource | null;
  maps_to: FieldMapsTo | null;
  resolved_options: SelectOption[];
}

export interface CheckoutPage {
  id: string;
  product_id: string;
  slug: string;
  name: string;
  headline: string | null;
  subheadline: string | null;
}

export interface PublicOrderReceipt {
  order_number: string;
  product_name: string;
  product_slug: string;
  is_free: boolean;
  total_amount: number;
  order_status: OrderStatus;
  payment_status: PaymentStatus;
  customer_name: string;
  participant_name: string;
  session_date: string | null;
  start_time: string | null;
  end_time: string | null;
  location: string | null;
  cohort_name: string | null;
  whatsapp_admin: string | null;
  meta_pixel_id: string | null;
  ga_measurement_id: string | null;
}
