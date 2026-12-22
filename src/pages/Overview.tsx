import { adminApi, type ActivityEvent, type StoreRow } from "../api";
import { TimeChart } from "../charts";
import { access, ago, cents, count, date, daysSince, daysUntil, dollars, freeUntil, isPaying, plural, type Tone } from "../format";
import { DELIVERY, Empty, Figures, Icon, LoadError, Loading, PageHeader, Sheet, useLoad, type IconName } from "../ui";

const BLUE = "#1857e0";
const ORANGE = "#d9730d";

export function Overview() {
  const { data, error, reload } = useLoad(
    () => Promise.all([adminApi.overview(), adminApi.stores(), adminApi.analytics(30), adminApi.activity()]),
    "overview",
  );
  if (error) return <><PageHeader title="Overview" /><Sheet><LoadError message={error} retry={reload} /></Sheet></>;
  if (!data) return <><PageHeader title="Overview" /><Sheet><Loading rows={8} /></Sheet></>;
  const [overview, stores, month, activity] = data;
  const attention = needsAttention(stores);

  return (
    <>
      <PageHeader
        title="Overview"
        subtitle={overview.subscription_mode
          ? `Stores need a plan to scan. The 7 day free trial is ${overview.trial_mode ? "on" : "off"} for new stores.`
          : "Subscriptions are off, so stores can scan for free."}
      />
      <Figures
        items={[
          { label: "Monthly revenue", value: cents(overview.monthly_revenue_cents), note: `${plural(overview.paying, "paying store owner")}, list prices` },
          { label: "Stores", value: count(overview.stores), note: `${plural(overview.accounts, "owner")}, ${count(overview.on_trial)} on trial` },
          { label: "Active stores, 30 days", value: count(month.totals.active_stores), change: { now: month.totals.active_stores, before: month.previous.active_stores } },
          { label: "Invoices, 30 days", value: count(month.totals.invoices), change: { now: month.totals.invoices, before: month.previous.invoices } },
          { label: "Deliveries, 30 days", value: count(month.totals.deliveries), change: { now: month.totals.deliveries, before: month.previous.deliveries } },
        ]}
      />
      <div className="split-main">
        <div className="stack">
          <TimeChart
            title="Activity"
            note="Invoices scanned and deliveries checked each day, last 30 days"
            kind="line"
            labels={month.series.map((row) => date(row.start))}
            series={[
              { key: "invoices", name: "Invoices", color: BLUE, values: month.series.map((row) => row.invoices) },
              { key: "deliveries", name: "Deliveries", color: ORANGE, values: month.series.map((row) => row.deliveries) },
            ]}
          />
          <Sheet title="Needs attention" note={attention.length ? "Stores worth a call, a message or a change of plan" : undefined}>
            {attention.length === 0 ? <Empty title="Nothing right now">Trials ending, low scans, failed payments and quiet stores show up here.</Empty> : (
              <ul className="attention">
                {attention.slice(0, 10).map((row) => (
                  <li key={`${row.store.id}:${row.title}`}>
                    <a href={`#/stores/${row.store.id}`}>
                      <span className={`dot ${row.tone}`} aria-hidden="true" />
                      <span><strong>{row.store.name}</strong><small>{row.store.owner_name || row.store.owner_email || "No owner"}</small></span>
                      <span className="reason"><strong>{row.title}</strong><small>{row.detail}</small></span>
                      <Icon name="next" size={16} />
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </Sheet>
        </div>
        <Sheet title="Latest" note="Across every store">
          {activity.length === 0 ? <Empty title="Nothing yet">New stores, invoices and deliveries show up here.</Empty> : (
            <ol className="feed">{activity.slice(0, 9).map((event) => <Event key={`${event.kind}:${event.id}`} event={event} />)}</ol>
          )}
        </Sheet>
      </div>
    </>
  );
}

const EVENT_ICON: Record<ActivityEvent["kind"], IconName> = { invoice: "invoices", delivery: "deliveries", account: "stores", store: "stores", credit: "plans" };

function Event({ event }: { event: ActivityEvent }) {
  const to = event.invoice_id ? `invoices/${event.invoice_id}` : event.account_id ? `stores/${event.account_id}` : "stores";
  const who = event.person ?? "Someone";
  const vendor = event.vendor_name ?? "a supplier";
  const text = {
    invoice: `${who} scanned ${vendor}, ${dollars(event.amount ?? 0)}`,
    delivery: `${who} checked ${vendor}: ${event.status ? DELIVERY[event.status].label.toLowerCase() : "done"}`,
    account: "New store owner signed up",
    store: "Added another store",
    credit: `Got ${dollars(event.amount ?? 0)} back from ${vendor}`,
  }[event.kind];
  return (
    <li>
      <a href={`#/${to}`}>
        <Icon name={EVENT_ICON[event.kind]} />
        <span><strong>{event.store_name}</strong><span>{text}</span></span>
        <time dateTime={event.at}>{ago(event.at)}</time>
      </a>
    </li>
  );
}

function needsAttention(stores: StoreRow[]) {
  const list: { store: StoreRow; title: string; detail: string; tone: Tone; order: number }[] = [];
  for (const store of stores) {
    const add = (order: number, tone: Tone, title: string, detail: string) => list.push({ store, order, tone, title, detail });
    const until = freeUntil(store);
    const kind = access(store).group;
    if (kind === "problem") add(0, "bad", "Payment failed", "Their card needs updating in Stripe");
    if (isPaying(store) && store.scans_remaining <= 10) add(1, "bad", `${plural(store.scans_remaining, "scan")} left`, "On a plan, close to running out");
    if (kind === "trial" && daysUntil(store.trial_ends_at!) <= 3) add(2, "warn", daysUntil(store.trial_ends_at!) <= 1 ? "Trial ends within a day" : `Trial ends in ${daysUntil(store.trial_ends_at!)} days`, `${plural(store.trial_scans_remaining, "trial scan")} left`);
    if (kind === "trial" && store.trial_scans_remaining <= 10 && daysUntil(store.trial_ends_at!) > 3) add(2, "warn", `${plural(store.trial_scans_remaining, "trial scan")} left`, "They use it a lot. A good time to talk about a plan");
    if (until && daysUntil(until) <= 7) add(3, "warn", `Free access ends ${date(until)}`, "They need a plan after that");
    if (store.last_invoice_at && daysSince(store.last_invoice_at) >= 14) add(4, "plain", `Quiet for ${Math.floor(daysSince(store.last_invoice_at))} days`, `Last invoice ${date(store.last_invoice_at)}`);
    if (!store.last_invoice_at && daysSince(store.created_at) >= 2) add(5, "plain", "Never scanned an invoice", `Signed up ${date(store.created_at)}`);
  }
  // One line per store, its most urgent one.
  const seen = new Set<string>();
  return list.sort((a, b) => a.order - b.order).filter((row) => !seen.has(row.store.id) && seen.add(row.store.id));
}
