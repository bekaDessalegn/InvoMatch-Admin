import { supabase } from "./supabase";

const apiUrl = import.meta.env.VITE_API_URL;

export class ApiError extends Error {
  constructor(message: string) {
    super(message);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  const response = await fetch(`${apiUrl}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...init?.headers,
    },
  });
  const body = (await response.json().catch(() => null)) as { data?: T; error?: string } | null;
  if (!response.ok) throw new ApiError(body?.error ?? `Request failed (${response.status})`);
  return body?.data as T;
}

export interface PlatformSettings {
  subscription_mode: boolean;
  trial_mode: boolean;
}

export interface PlanCount {
  id: string;
  name: string;
  scans: number;
  price_cents: number;
  accounts: number;
}

export interface Overview extends PlatformSettings {
  plans: PlanCount[];
  monthly_revenue_cents: number;
  topups_30_days: { count: number; cents: number };
  past_due: number;
  accounts: number;
  on_trial: number;
  stores: number;
  paying: number;
  scans_this_month: number;
  users: number;
  users_without_store: number;
  forced_on: number;
  forced_off: number;
}

export interface StoreRow {
  id: string;
  name: string;
  subscription_status: string;
  subscription_plan: string | null;
  grace_until: string | null;
  trial_ends_at: string | null;
  in_trial: boolean;
  created_at: string;
  owner_name: string | null;
  owner_email: string | null;
  subscription_override: "on" | "off" | null;
  subscription_enforced: boolean;
  plan_scans_remaining: number;
  topup_scans_remaining: number;
  trial_scans_remaining: number;
  scans_remaining: number;
  invoices: number;
  last_invoice_at: string | null;
  /** Other stores on the same account. They share its plan and scans. */
  other_stores: { id: string; name: string; archived: boolean }[];
}

export interface StoreDetail extends Omit<StoreRow, "invoices" | "last_invoice_at" | "other_stores"> {
  address: string | null;
  stats: { invoices: number; deliveries: number; vendors: number; items: number; invoice_value: number; last_invoice_at: string | null };
  stores: { id: string; name: string; address: string | null; archived: boolean; created_at: string; invoices: number }[];
  has_stripe: boolean;
  members: { user_id: string; role: string; full_name: string; email: string }[];
  ledger: { id: string; delta: number; reason: string; note: string | null; created_at: string }[];
}

export interface UserRow {
  id: string;
  email: string;
  full_name: string;
  created_at: string | null;
  last_sign_in_at: string | null;
  store_id: string | null;
  store_name: string | null;
  role: string | null;
}

/** Who a notification goes to. `account_id` limits it to one owner's stores. */
export interface Audience {
  role: "everyone" | "owners" | "managers" | "workers";
  plan: "any" | "paying" | "trial" | "none";
  account_id: string | null;
}

export interface AudiencePreview {
  recipients: number;
  phones: number;
  push_ready: boolean;
}

export interface Announcement {
  id: string;
  title: string;
  body: string;
  audience: Audience;
  screen: string | null;
  recipients: number;
  pushed: number;
  opened: number;
  created_at: string;
}

export type SubscriptionChoice = "on" | "off" | "platform";

export type DeliveryStatus = "pending" | "verified" | "discrepancy";

export interface Page<T> {
  total: number;
  page_size: number;
  rows: T[];
}

export interface Photo {
  url: string | null;
  pdf: boolean;
}

export interface InvoiceRow {
  id: string;
  store_id: string;
  store_name: string;
  account_id: string;
  vendor_name: string;
  invoice_number: string;
  invoice_date: string;
  status: "draft" | "confirmed";
  source_type: "photo" | "pdf";
  total: number;
  items: number;
  photos: number;
  delivery_status: DeliveryStatus | null;
  created_at: string;
  created_by_name: string | null;
}

export interface InvoiceDetail {
  id: string;
  store_id: string;
  store_name: string;
  account_id: string;
  vendor_name: string;
  vendor_contact: string | null;
  invoice_number: string;
  invoice_date: string;
  status: "draft" | "confirmed";
  source_type: "photo" | "pdf";
  subtotal: number;
  tax: number;
  total: number;
  created_at: string;
  created_by_name: string | null;
  photos: Photo[];
  lines: {
    id: string;
    name: string;
    matched_name: string | null;
    quantity: number;
    unit_price: number;
    total_price: number;
    pack_quantity: number | null;
    category: string | null;
    barcode: string | null;
    is_new_item: boolean;
  }[];
  deliveries: {
    id: string;
    status: DeliveryStatus;
    created_at: string;
    created_by_name: string | null;
    photos: Photo[];
    items: number;
    matched: number;
    short: number;
    counts: { line_id: string; detected: number | null; confirmed: number | null }[];
  }[];
  credits: {
    id: string;
    status: "open" | "requested" | "received" | "refused";
    amount: number;
    amount_received: number | null;
    lines: { name: string; quantity: number; unit_price: number; reason: "missing" | "damaged" }[];
  }[];
}

export interface DeliveryRow {
  id: string;
  store_id: string;
  store_name: string;
  account_id: string;
  invoice_id: string;
  invoice_number: string;
  vendor_name: string;
  status: DeliveryStatus;
  photos: Photo[];
  items: number;
  matched: number;
  short: number;
  created_at: string;
  created_by_name: string | null;
}

export interface ActivityEvent {
  id: string;
  kind: "invoice" | "delivery" | "account" | "store" | "credit";
  at: string;
  store_name: string;
  account_id: string | null;
  invoice_id: string | null;
  vendor_name: string | null;
  person: string | null;
  amount: number | null;
  status: DeliveryStatus | null;
}

export interface PeriodTotals {
  invoices: number;
  invoice_value: number;
  deliveries: number;
  discrepancies: number;
  active_stores: number;
  active_people: number;
  signups: number;
  recovered: number;
}

export interface Analytics {
  from: string;
  to: string;
  unit: "day" | "week" | "month";
  totals: PeriodTotals;
  previous: PeriodTotals;
  stores: number;
  accounts: number;
  series: { start: string; invoices: number; deliveries: number; value: number; signups: number; active: number }[];
  outcomes: { verified: number; discrepancy: number; pending: number };
  top_stores: { store_id: string; account_id: string; name: string; invoices: number; deliveries: number; value: number }[];
  top_vendors: { name: string; invoices: number; value: number; stores: number }[];
  categories: { name: string; value: number }[];
  features: { name: string; accounts: number }[];
}

export interface ListFilter {
  account?: string | undefined;
  store?: string | undefined;
  q?: string | undefined;
  status?: string | undefined;
  page?: number | undefined;
}

function queryString(values: Record<string, string | number | undefined>): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) if (value !== undefined && value !== "") params.set(key, String(value));
  const text = params.toString();
  return text ? `?${text}` : "";
}

const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;

export const adminApi = {
  overview: () => request<Overview>("/admin/overview"),
  stores: () => request<StoreRow[]>("/admin/stores"),
  store: (id: string) => request<StoreDetail>(`/admin/stores/${id}`),
  users: () => request<UserRow[]>("/admin/users"),
  invoices: (filter: ListFilter) => request<Page<InvoiceRow>>(`/admin/invoices${queryString({ ...filter })}`),
  invoice: (id: string) => request<InvoiceDetail>(`/admin/invoices/${id}`),
  deliveries: (filter: ListFilter) => request<Page<DeliveryRow>>(`/admin/deliveries${queryString({ ...filter })}`),
  activity: () => request<ActivityEvent[]>("/admin/activity"),
  analytics: (days: number, account?: string) => request<Analytics>(`/admin/analytics${queryString({ days, account, tz: timeZone })}`),
  endTrial: (id: string) => request<unknown>(`/admin/stores/${id}/end-trial`, { method: "POST" }),
  /** `freeUntil` gives free access until that moment. Without it, any free access with a date ends now. */
  setStoreSubscription: (id: string, override: SubscriptionChoice, freeUntil: string | null = null) =>
    request<{ subscription_override: "on" | "off" | null; grace_until: string | null; subscription_enforced: boolean }>(
      `/admin/stores/${id}/subscription`,
      { method: "PATCH", body: JSON.stringify({ override, free_until: freeUntil }) },
    ),
  adjustScans: (id: string, delta: number, note: string) =>
    request<{ scans_remaining: number }>(`/admin/stores/${id}/scans`, {
      method: "POST",
      body: JSON.stringify({ delta, note }),
    }),
  settings: () => request<PlatformSettings & { updated_at: string }>("/admin/settings"),
  announcements: () => request<{ announcements: Announcement[]; push_ready: boolean }>("/admin/announcements"),
  previewAnnouncement: (audience: Audience) =>
    request<AudiencePreview>("/admin/announcements/preview", { method: "POST", body: JSON.stringify(audience) }),
  sendAnnouncement: (message: { id: string; title: string; body: string; audience: Audience; screen: string | null }) =>
    request<Announcement>("/admin/announcements", { method: "POST", body: JSON.stringify(message) }),
  updateSettings: (change: Partial<PlatformSettings>) =>
    request<PlatformSettings>("/admin/settings", {
      method: "PATCH",
      body: JSON.stringify(change),
    }),
};
