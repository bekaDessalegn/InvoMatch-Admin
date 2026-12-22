import { adminApi, type Analytics as Data } from "../api";
import { BarList, Share, TimeChart } from "../charts";
import { count, date, dollars, plural, wholeDollars } from "../format";
import { setParams, useRoute } from "../router";
import { Empty, Figures, LinkRow, LoadError, Loading, PageHeader, Segment, Sheet, useLoad } from "../ui";

const RANGES = [
  { id: "7", label: "7 days" },
  { id: "30", label: "30 days" },
  { id: "90", label: "90 days" },
  { id: "365", label: "12 months" },
];
const BLUE = "#1857e0";
const ORANGE = "#d9730d";

export function Analytics() {
  const { params } = useRoute();
  const days = RANGES.some((range) => range.id === params.get("days")) ? params.get("days")! : "30";
  const account = params.get("account") ?? "";
  const stores = useLoad(() => adminApi.stores(), "stores");
  const { data, error, loading, reload } = useLoad(() => adminApi.analytics(Number(days), account || undefined), `${days}:${account}`);
  const change = (changes: Record<string, string | null>) => setParams("analytics", params, changes);

  return (
    <>
      <PageHeader title="Analytics" subtitle={data ? `${date(data.from)} to ${date(data.to)}, compared with the ${days === "365" ? "12 months" : `${days} days`} before` : undefined} />
      <div className="filters">
        <Segment label="Time range" value={days} options={RANGES} onChange={(value) => change({ days: value })} />
        <select className="field" aria-label="Store owner" value={account} onChange={(event) => change({ account: event.target.value || null })}>
          <option value="">Every store owner</option>
          {(stores.data ?? []).map((row) => <option key={row.id} value={row.id}>{row.name}{row.other_stores.length ? ` and ${row.other_stores.length} more` : ""}</option>)}
        </select>
      </div>
      {error ? <Sheet><LoadError message={error} retry={reload} /></Sheet> : !data ? <Sheet><Loading rows={10} /></Sheet> : <div className={loading ? "stack dim" : "stack"}><Report data={data} one={!!account} /></div>}
    </>
  );
}

function Report({ data, one }: { data: Data; one: boolean }) {
  const { totals, previous } = data;
  const labels = data.series.map((row) =>
    data.unit === "month" ? new Date(`${row.start}T12:00:00`).toLocaleDateString("en-US", { month: "short" }) : date(row.start),
  );
  const each = { day: "day", week: "week", month: "month" }[data.unit];
  const change = (key: keyof typeof totals) => ({ now: totals[key], before: previous[key] });
  const checked = data.outcomes.verified + data.outcomes.discrepancy;
  const spend = data.categories.reduce((sum, row) => sum + row.value, 0);
  const categories = data.categories.length > 8
    ? [...data.categories.slice(0, 7), { name: "Everything else", value: data.categories.slice(7).reduce((sum, row) => sum + row.value, 0) }]
    : data.categories;

  return (
    <>
      <Figures
        items={[
          { label: "Invoices", value: count(totals.invoices), change: change("invoices") },
          { label: "Invoice value", value: wholeDollars(totals.invoice_value), change: change("invoice_value") },
          { label: "Deliveries checked", value: count(totals.deliveries), change: change("deliveries") },
          { label: one ? "People using it" : "Active stores", value: count(one ? totals.active_people : totals.active_stores), change: change(one ? "active_people" : "active_stores") },
          one
            ? { label: "Money back from suppliers", value: dollars(totals.recovered), change: change("recovered") }
            : { label: "New store owners", value: count(totals.signups), change: change("signups") },
        ]}
      />
      <TimeChart
        title="Scanning"
        note={`Invoices scanned and deliveries checked each ${each}`}
        kind="line"
        labels={labels}
        series={[
          { key: "invoices", name: "Invoices", color: BLUE, values: data.series.map((row) => row.invoices) },
          { key: "deliveries", name: "Deliveries", color: ORANGE, values: data.series.map((row) => row.deliveries) },
        ]}
      />
      <div className="halves">
        <TimeChart title="Invoice value" note={`Confirmed invoices each ${each}`} kind="bar" format={wholeDollars} height={190} labels={labels} series={[{ key: "value", name: "Invoice value", color: BLUE, values: data.series.map((row) => row.value) }]} />
        {!one && <TimeChart title="Active stores" note={`Stores that scanned or checked something each ${each}`} kind="bar" height={190} labels={labels} series={[{ key: "active", name: "Active stores", color: BLUE, values: data.series.map((row) => row.active) }]} />}
        {!one && <TimeChart title="New store owners" note={`Sign-ups each ${each}`} kind="bar" height={190} labels={labels} series={[{ key: "signups", name: "New store owners", color: BLUE, values: data.series.map((row) => row.signups) }]} />}
        <Sheet title="Delivery results" note={checked ? `${Math.round((data.outcomes.discrepancy / checked) * 100)}% of finished checks found something missing or different` : "No finished checks in this period"}>
          {checked + data.outcomes.pending === 0 ? <Empty title="No deliveries checked" /> : (
            <Share
              parts={[
                { name: "All matched", value: data.outcomes.verified, color: "#15803d" },
                { name: "Discrepancy", value: data.outcomes.discrepancy, color: ORANGE },
                { name: "In progress", value: data.outcomes.pending, color: "#9aa5bd" },
              ]}
            />
          )}
          <p className="aside">{dollars(totals.recovered)} in supplier credits received in this period.</p>
        </Sheet>
      </div>
      {!one && (
        <Sheet title="Busiest stores" note="Most invoices and delivery checks in this period">
          {data.top_stores.length === 0 ? <Empty title="No store used the app in this period" /> : (
            <div className="table-wrap">
              <table>
                <thead><tr><th>Store</th><th className="num">Invoices</th><th className="num">Deliveries</th><th className="num">Invoice value</th></tr></thead>
                <tbody>
                  {data.top_stores.map((row) => (
                    <LinkRow key={row.store_id} to={`stores/${row.account_id}`}>
                      <td><strong>{row.name}</strong></td><td className="num">{count(row.invoices)}</td><td className="num">{count(row.deliveries)}</td><td className="num">{dollars(row.value)}</td>
                    </LinkRow>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Sheet>
      )}
      <div className="halves">
        <Sheet title="Top suppliers" note="By confirmed invoice value">
          {data.top_vendors.length === 0 ? <Empty title="No invoices in this period" /> : (
            <BarList format={wholeDollars} rows={data.top_vendors.map((row) => ({ name: row.name, value: row.value, note: one ? plural(row.invoices, "invoice") : `${plural(row.invoices, "invoice")} from ${plural(row.stores, "store")}` }))} />
          )}
        </Sheet>
        <Sheet title="What stores buy" note={spend ? `${wholeDollars(spend)} of products, by category` : "By category"}>
          {categories.length === 0 ? <Empty title="No products in this period" /> : <BarList format={wholeDollars} rows={categories} />}
        </Sheet>
        {!one && (
          <Sheet title="Which features get used" note={`Out of ${plural(data.accounts, "store owner")}`}>
            <BarList max={data.accounts} rows={data.features.map((row) => ({ name: row.name, value: row.accounts, note: data.accounts ? `${Math.round((row.accounts / data.accounts) * 100)}% of owners` : "" }))} />
          </Sheet>
        )}
      </div>
    </>
  );
}
