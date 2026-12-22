import { useEffect, useState } from "react";

import { adminApi } from "../api";
import { count, date, dollars } from "../format";
import { setParams, useRoute } from "../router";
import { DeliveryPill, Empty, Icon, LinkRow, LoadError, Loading, PageHeader, Pager, Segment, Sheet, useLoad } from "../ui";

export function Invoices() {
  const { params } = useRoute();
  return (
    <>
      <PageHeader title="Invoices" subtitle="Every invoice stores have scanned. Open one to see the paper next to what the app read." />
      <InvoiceList path="invoices" params={params} />
    </>
  );
}

interface ListProps {
  path: string;
  params: URLSearchParams;
  account?: string;
  stores?: { id: string; name: string }[];
}

const SHOW = [
  { id: "all", label: "All" },
  { id: "confirmed", label: "Confirmed" },
  { id: "unchecked", label: "Delivery not checked" },
  { id: "draft", label: "Drafts" },
];

export function InvoiceList({ path, params, account, stores = [] }: ListProps) {
  const q = params.get("q") ?? "";
  const [text, setText] = useState(q);
  const status = SHOW.find((item) => item.id === params.get("show"))?.id ?? "all";
  const page = Math.max(1, Number(params.get("page")) || 1);
  const store = params.get("store") ?? "";
  const change = (changes: Record<string, string | null>) => setParams(path, params, { page: null, ...changes });

  // Searching runs on the server, so it waits for a pause in typing.
  useEffect(() => {
    if (text.trim() === q) return;
    const timer = setTimeout(() => change({ q: text.trim() || null }), 300);
    return () => clearTimeout(timer);
  }, [text]);

  const { data, error, loading, reload } = useLoad(
    () => adminApi.invoices({ account, store: store || undefined, q, status: status === "all" ? undefined : status, page }),
    [account, store, q, status, page].join("|"),
  );
  const one = !!account && stores.length <= 1;

  return (
    <>
      <div className="filters">
        <label className="search"><Icon name="search" /><input type="search" aria-label="Search invoices" placeholder="Search an invoice number or supplier" value={text} onChange={(event) => setText(event.target.value)} /></label>
        <Segment label="Show" value={status} options={SHOW} onChange={(value) => change({ show: value === "all" ? null : value })} />
        {stores.length > 1 && <StoreSelect stores={stores} value={store} onChange={(value) => change({ store: value || null })} />}
      </div>
      <Sheet className={loading && data ? "dim" : ""}>
        {error ? <LoadError message={error} retry={reload} /> : !data ? <Loading rows={8} /> : data.rows.length === 0 ? (
          <Empty title={q || status !== "all" ? "No invoice matches" : "No invoices yet"}>{q || status !== "all" ? "Try another search, or show all invoices." : "Invoices show up here as soon as they are scanned."}</Empty>
        ) : (
          <>
            <div className="table-wrap">
              <table>
                <thead><tr><th>Supplier</th>{!one && <th>Store</th>}<th>Invoice</th><th className="num">Items</th><th className="num">Total</th><th>Delivery</th><th>Scanned</th></tr></thead>
                <tbody>
                  {data.rows.map((row) => (
                    <LinkRow key={row.id} to={`invoices/${row.id}`}>
                      <td><strong>{row.vendor_name}</strong></td>
                      {!one && <td>{row.store_name}</td>}
                      <td className="nowrap">{row.invoice_number}<small>{date(row.invoice_date)}</small></td>
                      <td className="num">{count(row.items)}</td>
                      <td className="num">{dollars(row.total)}</td>
                      <td><DeliveryPill status={row.delivery_status} invoice={row.status} /></td>
                      <td className="nowrap">{date(row.created_at)}<small>{row.created_by_name ?? ""}</small></td>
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

export function StoreSelect({ stores, value, onChange }: { stores: { id: string; name: string }[]; value: string; onChange: (value: string) => void }) {
  return (
    <select className="field" aria-label="Store" value={value} onChange={(event) => onChange(event.target.value)}>
      <option value="">All their stores</option>
      {stores.map((store) => <option key={store.id} value={store.id}>{store.name}</option>)}
    </select>
  );
}
