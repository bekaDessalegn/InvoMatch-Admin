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
  /** Stores on this plan. */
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
  /** The owner's first store. The same as `id` on that one. */
  account_id: string;
  name: string;
  archived_at: string | null;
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
  /** Sales, voids and more from the store's register. Off until turned on here. */
  register_features: boolean;
  plan_scans_remaining: number;
  topup_scans_remaining: number;
  trial_scans_remaining: number;
  scans_remaining: number;
  invoices: number;
  last_invoice_at: string | null;
  /** Other stores of the same owner. Each has its own plan and scans. */
  other_stores: { id: string; name: string; archived: boolean }[];
}

export interface StoreDetail extends Omit<StoreRow, "invoices" | "last_invoice_at" | "other_stores"> {
  address: string | null;
  stats: { invoices: number; deliveries: number; vendors: number; items: number; last_invoice_at: string | null };
  /** Every store of this owner, this one included. */
  stores: ({ id: string; name: string; address: string | null; archived: boolean; created_at: string; invoices: number } & Pick<
    StoreRow,
    "subscription_status" | "subscription_plan" | "subscription_override" | "subscription_enforced" | "grace_until" | "in_trial" | "trial_ends_at"
  >)[];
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

export type LegalDocumentId = "terms" | "privacy";

export type LegalVersion = { version: number } & Record<LegalDocumentId, { title: string; body: string; updated_at: string }>;

export type LegalState = LegalVersion & {
  history: { id: number; ask_again: boolean; published_at: string; published_by_name: string | null; changed: LegalDocumentId[]; agreed: number }[];
};

export type SubscriptionChoice = "on" | "off" | "platform";

export type DeliveryStatus = "pending" | "verified" | "discrepancy";

export interface Page<T> {
  total: number;
  page_size: number;
  rows: T[];
}

/** Stores' records are private: who and when, never suppliers, items or prices. */
export interface InvoiceRow {
  id: string;
  store_name: string;
  store_id: string;
  account_id: string;
  status: "draft" | "confirmed";
  source_type: "photo" | "pdf";
  delivery_status: DeliveryStatus | null;
  created_at: string;
  created_by_name: string | null;
}

export interface DeliveryRow {
  id: string;
  store_name: string;
  store_id: string;
  account_id: string;
  status: DeliveryStatus;
  created_at: string;
  created_by_name: string | null;
}

export interface ActivityEvent {
  id: string;
  kind: "invoice" | "delivery" | "account" | "store" | "credit";
  at: string;
  store_name: string;
  store_id: string | null;
  account_id: string | null;
  person: string | null;
  status: DeliveryStatus | null;
}

export interface PeriodTotals {
  invoices: number;
  deliveries: number;
  discrepancies: number;
  active_stores: number;
  active_people: number;
  signups: number;
}

export interface Analytics {
  from: string;
  to: string;
  unit: "day" | "week" | "month";
  totals: PeriodTotals;
  previous: PeriodTotals;
  stores: number;
  accounts: number;
  series: { start: string; invoices: number; deliveries: number; signups: number; active: number }[];
  outcomes: { verified: number; discrepancy: number; pending: number };
  top_stores: { store_id: string; account_id: string; name: string; invoices: number; deliveries: number }[];
  features: { name: string; accounts: number }[];
}

export interface ListFilter {
  store?: string | undefined;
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
  setRegisterFeatures: (id: string, enabled: boolean) =>
    request<{ register_features: boolean }>(`/admin/stores/${id}/registers`, { method: "PATCH", body: JSON.stringify({ enabled }) }),
  adjustScans: (id: string, delta: number, note: string) =>
    request<{ scans_remaining: number }>(`/admin/stores/${id}/scans`, {
      method: "POST",
      body: JSON.stringify({ delta, note }),
    }),
  settings: () => request<PlatformSettings & { updated_at: string }>("/admin/settings"),
  legal: () => request<LegalState>("/admin/legal"),
  legalVersion: (id: number) => request<LegalVersion>(`/admin/legal/${id}`),
  publishLegal: (change: { base_version: number; terms: string; privacy: string; ask_again: boolean }) =>
    request<LegalState>("/admin/legal", { method: "POST", body: JSON.stringify(change) }),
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
