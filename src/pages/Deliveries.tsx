import { adminApi } from "../api";
import { dateTime } from "../format";
import { setParams, useRoute } from "../router";
import { DeliveryPill, Empty, LinkRow, LoadError, Loading, PageHeader, Pager, Segment, Sheet, useLoad } from "../ui";
import { StoreSelect } from "./Invoices";

export function Deliveries() {
  const { params } = useRoute();
  return (
    <>
      <PageHeader title="Deliveries" subtitle="When stores checked a delivery. What was in it stays private to the store." />
      <DeliveryList path="deliveries" params={params} />
    </>
  );
}

const SHOW = [
  { id: "all", label: "All" },
  { id: "discrepancy", label: "Discrepancy" },
  { id: "verified", label: "All matched" },
];

export function DeliveryList({ path, params, account, stores = [] }: { path: string; params: URLSearchParams; account?: string; stores?: { id: string; name: string }[] }) {
  const status = SHOW.find((item) => item.id === params.get("show"))?.id ?? "all";
  const page = Math.max(1, Number(params.get("page")) || 1);
  const store = params.get("store") ?? "";
  const change = (changes: Record<string, string | null>) => setParams(path, params, { page: null, ...changes });
  const { data, error, loading, reload } = useLoad(
    () => adminApi.deliveries({ account, store: store || undefined, status: status === "all" ? undefined : status, page }),
    [account, store, status, page].join("|"),
  );

  const one = !!account && stores.length <= 1;

  return (
    <>
      <div className="filters">
        <Segment label="Show" value={status} options={SHOW} onChange={(value) => change({ show: value === "all" ? null : value })} />
        {stores.length > 1 && <StoreSelect stores={stores} value={store} onChange={(value) => change({ store: value || null })} />}
      </div>
      <Sheet className={loading && data ? "dim" : ""}>
        {error ? <LoadError message={error} retry={reload} /> : !data ? <Loading rows={8} /> : data.rows.length === 0 ? (
          <Empty title={status === "all" ? "No deliveries checked yet" : "No delivery matches"}>{status === "all" ? "A delivery shows up here when a store checks it." : "Show all deliveries to see the rest."}</Empty>
        ) : (
          <>
            <div className="table-wrap">
              <table>
                <thead><tr>{!one && <th>Store</th>}<th>Checked by</th><th>Result</th><th>Checked</th></tr></thead>
                <tbody>
                  {data.rows.map((row) => (
                    <LinkRow key={row.id} to={`stores/${row.account_id}`}>
                      {!one && <td><strong>{row.store_name}</strong></td>}
                      <td>{row.created_by_name ?? <span className="soft">Someone who left</span>}</td>
                      <td><DeliveryPill status={row.status} /></td>
                      <td className="nowrap">{dateTime(row.created_at)}</td>
                    </LinkRow>
                  ))}
                </tbody>
              </table>
            </div>
            <Pager page={page} size={data.page_size} total={data.total} onPage={(value) => change({ page: String(value) })} />
          </>
        )}
      </Sheet>
    </>
  );
}
