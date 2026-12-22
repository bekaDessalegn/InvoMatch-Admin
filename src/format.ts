import type { StoreDetail, StoreRow } from "./api";

export type Tone = "good" | "warn" | "bad" | "info" | "plain";

const DAY = 24 * 60 * 60 * 1000;

export const count = (value: number) => value.toLocaleString("en-US");
export const plural = (value: number, one: string, many = `${one}s`) => `${count(value)} ${value === 1 ? one : many}`;
export const cents = (value: number) => (value / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
export const dollars = (value: number) => value.toLocaleString("en-US", { style: "currency", currency: "USD" });
/** $12,480 in charts and totals where cents are noise. */
export const wholeDollars = (value: number) => value.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
export const compact = (value: number) => value.toLocaleString("en-US", { notation: "compact", maximumFractionDigits: 1 });
export const quantity = (value: number) => value.toLocaleString("en-US", { maximumFractionDigits: 3 });

export function date(value: string | null | undefined): string {
  if (!value) return "Never";
  // A plain day has no time zone. Reading it as UTC would show the day before.
  const parsed = new Date(value.length === 10 ? `${value}T12:00:00` : value);
  if (Number.isNaN(parsed.getTime())) return "Unknown";
  const thisYear = parsed.getFullYear() === new Date().getFullYear();
  return parsed.toLocaleDateString("en-US", { month: "short", day: "numeric", ...(thisYear ? {} : { year: "numeric" }) });
}

export function dateTime(value: string): string {
  return new Date(value).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

export function ago(value: string | null | undefined): string {
  if (!value) return "Never";
  const minutes = Math.floor((Date.now() - new Date(value).getTime()) / 60000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 60 * 24) return `${Math.floor(minutes / 60)} hr ago`;
  const days = Math.floor(minutes / (60 * 24));
  return days === 1 ? "Yesterday" : days < 30 ? `${days} days ago` : date(value);
}

export const daysSince = (value: string) => (Date.now() - new Date(value).getTime()) / DAY;
export const daysUntil = (value: string) => Math.ceil((new Date(value).getTime() - Date.now()) / DAY);

type AccessFields = Pick<
  StoreRow | StoreDetail,
  "subscription_status" | "subscription_plan" | "subscription_override" | "subscription_enforced" | "grace_until" | "in_trial" | "trial_ends_at"
>;

export const isPaying = (row: AccessFields) => row.subscription_status === "active" && !!row.subscription_plan;
/** Free until a date an admin chose (or the 14 days after subscriptions were turned on). */
export const freeUntil = (row: AccessFields) =>
  row.subscription_enforced && !isPaying(row) && row.grace_until && new Date(row.grace_until).getTime() > Date.now() ? row.grace_until : null;

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** The one thing to know about a store's access, in words. */
export function access(row: AccessFields): { label: string; tone: Tone; group: "paying" | "trial" | "free" | "none" | "problem" } {
  if (row.subscription_status === "past_due") return { label: "Payment failed", tone: "bad", group: "problem" };
  if (isPaying(row)) return { label: `${capital(row.subscription_plan!)} plan`, tone: "good", group: "paying" };
  if (!row.subscription_enforced) return { label: row.subscription_override === "off" ? "Free, no end date" : "Free, plans are off", tone: "info", group: "free" };
  const until = freeUntil(row);
  if (until) return { label: `Free until ${date(until)}`, tone: "info", group: "free" };
  if (row.in_trial && row.trial_ends_at) {
    const left = daysUntil(row.trial_ends_at);
    return { label: `Trial, ${left <= 1 ? "last day" : `${left} days left`}`, tone: "warn", group: "trial" };
  }
  return { label: row.subscription_status === "canceled" ? "Canceled" : "No plan", tone: "plain", group: "none" };
}

export const ROLE: Record<string, string> = { owner: "Owner", admin: "Admin", worker: "Worker" };

/** Saves rows as a CSV file. A cell that starts like a formula is made plain text. */
export function saveCsv(name: string, header: string[], rows: (string | number | null)[][]) {
  const cell = (value: string | number | null) => {
    let text = value === null ? "" : String(value);
    if (typeof value === "string" && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
    return /[",\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
  };
  const blob = new Blob(["\ufeff", [header, ...rows].map((row) => row.map(cell).join(",")).join("\r\n")], { type: "text/csv" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `${name}-${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
