import { useState } from "react";

import { adminApi, type DeliveryRow } from "../api";
import { count, dateTime, plural } from "../format";
import { setParams, useRoute } from "../router";
import { DeliveryPill, Empty, LoadError, Loading, PageHeader, Pager, PhotoButton, Segment, Sheet, useLoad, Viewer } from "../ui";
import { StoreSelect } from "./Invoices";

export function Deliveries() {
  const { params } = useRoute();
  return (
    <>
      <PageHeader title="Deliveries" subtitle="What arrived, as stores photographed and counted it." />
      <DeliveryList path="deliveries" params={params} />
    </>
  );
}

const SHOW = [
  { id: "all", label: "All" },
  { id: "photos", label: "With photos" },
  { id: "discrepancy", label: "Discrepancy" },
  { id: "verified", label: "All matched" },
];

export function DeliveryList({ path, params, account, stores = [] }: { path: string; params: URLSearchParams; account?: string; stores?: { id: string; name: string }[] }) {
  const status = SHOW.find((item) => item.id === params.get("show"))?.id ?? "all";
  const page = Math.max(1, Number(params.get("page")) || 1);
  const store = params.get("store") ?? "";
  const [open, setOpen] = useState<DeliveryRow | null>(null);
  const change = (changes: Record<string, string | null>) => setParams(path, params, { page: null, ...changes });
  const { data, error, loading, reload } = useLoad(
    () => adminApi.deliveries({ account, store: store || undefined, status: status === "all" ? undefined : status, page }),
    [account, store, status, page].join("|"),
  );

  return (
    <>
      <div className="filters">
        <Segment label="Show" value={status} options={SHOW} onChange={(value) => change({ show: value === "all" ? null : value })} />
        {stores.length > 1 && <StoreSelect stores={stores} value={store} onChange={(value) => change({ store: value || null })} />}
      </div>
      {error ? <Sheet><LoadError message={error} retry={reload} /></Sheet> : !data ? <Sheet><Loading rows={8} /></Sheet> : data.rows.length === 0 ? (
        <Sheet><Empty title={status === "all" ? "No deliveries checked yet" : "No delivery matches"}>{status === "all" ? "A delivery shows up here when a store checks it." : "Show all deliveries to see the rest."}</Empty></Sheet>
      ) : (
        <div className={loading ? "dim" : ""}>
          <ul className="contact-sheet">
            {data.rows.map((row) => (
              <li key={row.id}>
                <PhotoButton photo={row.photos[0]} label={`Open the photos from ${row.vendor_name} at ${row.store_name}`} onOpen={() => setOpen(row)} extra={row.photos.length > 1 ? `${row.photos.length} photos` : undefined} />
                <a href={`#/invoices/${row.invoice_id}`}>
                  <strong>{row.vendor_name}</strong>
                  <span>{row.store_name}</span>
                  <small>{row.created_by_name ?? "Someone"}, {dateTime(row.created_at)}</small>
                </a>
                <div><DeliveryPill status={row.status} /><small>{row.items === 0 ? "Not counted" : row.short === 0 ? plural(row.items, "item") : `${count(row.short)} of ${plural(row.items, "item")} off`}</small></div>
              </li>
            ))}
          </ul>
          <Pager page={page} size={data.page_size} total={data.total} onPage={(value) => change({ page: String(value) })} />
        </div>
      )}
      {open && <Viewer photos={open.photos} start={0} name={`${open.vendor_name} at ${open.store_name}`} onClose={() => setOpen(null)} footer={<a href={`#/invoices/${open.invoice_id}`} onClick={() => setOpen(null)}>Open the invoice</a>} />}
    </>
  );
}
