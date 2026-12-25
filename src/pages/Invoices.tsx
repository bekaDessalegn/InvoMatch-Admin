import { adminApi } from "../api";
import { dateTime } from "../format";
import { setParams, useRoute } from "../router";
import { DeliveryPill, Empty, LinkRow, LoadError, Loading, PageHeader, Pager, Segment, Sheet, useLoad } from "../ui";

export function Invoices() {
  const { params } = useRoute();
  return (
    <>
      <PageHeader title="Invoices" subtitle="When stores scanned an invoice. What is on it stays private to the store." />
      <InvoiceList path="invoices" params={params} />
    </>
  );
}

interface ListProps {
  path: string;
  params: URLSearchParams;
  /** Only this store. */
  store?: string;
}

const SHOW = [
  { id: "all", label: "All" },
  { id: "confirmed", label: "Confirmed" },
  { id: "unchecked", label: "Delivery not checked" },
  { id: "draft", label: "Drafts" },
];

export function InvoiceList({ path, params, store }: ListProps) {
  const status = SHOW.find((item) => item.id === params.get("show"))?.id ?? "all";
  const page = Math.max(1, Number(params.get("page")) || 1);
  const change = (changes: Record<string, string | null>) => setParams(path, params, { page: null, ...changes });

  const { data, error, loading, reload } = useLoad(
    () => adminApi.invoices({ store, status: status === "all" ? undefined : status, page }),
    [store, status, page].join("|"),
  );

  return (
    <>
      <div className="filters">
        <Segment label="Show" value={status} options={SHOW} onChange={(value) => change({ show: value === "all" ? null : value })} />
      </div>
      <Sheet className={loading && data ? "dim" : ""}>
        {error ? <LoadError message={error} retry={reload} /> : !data ? <Loading rows={8} /> : data.rows.length === 0 ? (
          <Empty title={status !== "all" ? "No invoice matches" : "No invoices yet"}>{status !== "all" ? "Show all invoices to see the rest." : "Invoices show up here as soon as they are scanned."}</Empty>
        ) : (
          <>
            <div className="table-wrap">
              <table>
                <thead><tr>{!store && <th>Store</th>}<th>Scanned by</th><th>From</th><th>Delivery</th><th>Scanned</th></tr></thead>
                <tbody>
                  {data.rows.map((row) => (
                    <LinkRow key={row.id} to={`stores/${row.store_id}`}>
                      {!store && <td><strong>{row.store_name}</strong></td>}
                      <td>{row.created_by_name ?? <span className="soft">Someone who left</span>}</td>
                      <td>{row.source_type === "pdf" ? "PDF" : "Photo"}</td>
                      <td><DeliveryPill status={row.delivery_status} invoice={row.status} /></td>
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
