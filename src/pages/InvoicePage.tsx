import { useState } from "react";

import { adminApi, type InvoiceDetail } from "../api";
import { count, date, dateTime, dollars, plural, quantity } from "../format";
import { DeliveryPill, Empty, Icon, LoadError, Loading, PageHeader, Paper, PhotoGrid, Pill, Sheet, useLoad } from "../ui";

const CREDIT = { open: "Not requested yet", requested: "Requested", received: "Received", refused: "Refused" } as const;

export function InvoicePage({ id }: { id: string }) {
  const { data: invoice, error, reload } = useLoad(() => adminApi.invoice(id), id);
  const [page, setPage] = useState(0);
  if (error) return <><PageHeader title="Invoice" back={{ label: "Invoices", to: "invoices" }} /><Sheet><LoadError message={error} retry={reload} /></Sheet></>;
  if (!invoice || invoice.id !== id) return <><PageHeader title="Invoice" back={{ label: "Invoices", to: "invoices" }} /><Sheet><Loading rows={10} /></Sheet></>;

  const latest = invoice.deliveries[0];
  const photo = invoice.photos[Math.min(page, invoice.photos.length - 1)];

  return (
    <>
      <PageHeader
        title={invoice.vendor_name}
        back={{ label: `${invoice.store_name} invoices`, to: `stores/${invoice.account_id}/invoices` }}
        subtitle={<>Invoice {invoice.invoice_number}, dated {date(invoice.invoice_date)}. Scanned by {invoice.created_by_name ?? "someone"} on {dateTime(invoice.created_at)}.</>}
      >
        {invoice.status === "draft" ? <Pill>Draft</Pill> : <DeliveryPill status={latest?.status ?? null} />}
      </PageHeader>
      <div className="compare">
        <Sheet title="Paper" className="paper-sheet" note={invoice.photos.length > 1 ? `Page ${page + 1} of ${invoice.photos.length}` : undefined} action={invoice.photos.length > 1 ? (
          <span className="steps">
            <button className="icon-btn" aria-label="Previous page" disabled={page === 0} onClick={() => setPage(page - 1)}><Icon name="back" /></button>
            <button className="icon-btn" aria-label="Next page" disabled={page >= invoice.photos.length - 1} onClick={() => setPage(page + 1)}><Icon name="next" /></button>
          </span>
        ) : undefined}>
          {photo ? <Paper key={page} photo={photo} name={`Invoice ${invoice.invoice_number} page ${page + 1}`} /> : <Empty title="No photo with this invoice">It was saved without one.</Empty>}
        </Sheet>
        <Lines invoice={invoice} />
      </div>
      <div className="stack">
        {invoice.deliveries.map((delivery, index) => (
          <Sheet key={delivery.id} title={index === 0 ? "Delivery check" : "Earlier delivery check"} action={<DeliveryPill status={delivery.status} />} note={`${delivery.created_by_name ?? "Someone"} on ${dateTime(delivery.created_at)}. ${delivery.items === 0 ? "No items counted yet." : `${count(delivery.matched)} of ${plural(delivery.items, "item")} matched.`}`}>
            {delivery.photos.length > 0 ? <PhotoGrid photos={delivery.photos} name="Delivery" /> : <Empty title="No delivery photos">Counted by hand or by scanning barcodes.</Empty>}
          </Sheet>
        ))}
        {invoice.deliveries.length === 0 && <Sheet title="Delivery check"><Empty title="Not checked yet">Nobody has compared this delivery with the invoice.</Empty></Sheet>}
        {invoice.credits.map((credit) => (
          <Sheet key={credit.id} title="Supplier credit" note={CREDIT[credit.status]} action={<strong className="amount">{dollars(credit.amount_received ?? credit.amount)}</strong>}>
            <ul className="list">
              {credit.lines.map((line, index) => <li key={index}><span><strong>{line.name}</strong><small>{quantity(line.quantity)} {line.reason}</small></span><span>{dollars(line.quantity * line.unit_price)}</span></li>)}
            </ul>
          </Sheet>
        ))}
      </div>
    </>
  );
}

function Lines({ invoice }: { invoice: InvoiceDetail }) {
  const received = new Map((invoice.deliveries[0]?.counts ?? []).map((row) => [row.line_id, row.confirmed]));
  const checked = received.size > 0;
  const sum = Math.round(invoice.lines.reduce((total, line) => total + line.total_price, 0) * 100) / 100;
  // Deposits and fees are often printed without a line, so this asks for a look and nothing more.
  const difference = Math.round((invoice.total - invoice.tax - sum) * 100) / 100;

  return (
    <Sheet title="What the app read" note={plural(invoice.lines.length, "item")}>
      {invoice.lines.length === 0 ? <Empty title="No items on this invoice" /> : (
        <div className="table-wrap">
          <table className="lines">
            <thead><tr><th>Item</th><th className="num">Ordered</th>{checked && <th className="num">Arrived</th>}<th className="num">Price</th><th className="num">Total</th></tr></thead>
            <tbody>
              {invoice.lines.map((line) => {
                const got = received.get(line.id);
                const off = checked && got !== undefined && Math.abs((got ?? 0) - line.quantity) >= 0.001;
                return (
                  <tr key={line.id} className={off ? "off" : undefined}>
                    <td>
                      <strong>{line.name}</strong>
                      <small>{[line.category ?? "No category", line.barcode && `barcode ${line.barcode}`].filter(Boolean).join(", ")}</small>
                      {line.pack_quantity && line.pack_quantity > 1 ? <small>{dollars(line.unit_price / line.pack_quantity)} each, {quantity(line.pack_quantity)} in this price</small> : null}
                      {line.matched_name && line.matched_name.toLowerCase() !== line.name.toLowerCase() && <small>Saved as {line.matched_name}</small>}
                    </td>
                    <td className="num">{quantity(line.quantity)}</td>
                    {checked && <td className="num">{got == null ? <span className="soft">Not counted</span> : off ? <b>{quantity(got)}</b> : quantity(got)}</td>}
                    <td className="num">{dollars(line.unit_price)}</td>
                    <td className="num">{dollars(line.total_price)}</td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr><td colSpan={checked ? 4 : 3}>Items</td><td className="num">{dollars(sum)}</td></tr>
              {invoice.tax !== 0 && <tr><td colSpan={checked ? 4 : 3}>Tax</td><td className="num">{dollars(invoice.tax)}</td></tr>}
              <tr className="grand"><td colSpan={checked ? 4 : 3}>Invoice total</td><td className="num">{dollars(invoice.total)}</td></tr>
            </tfoot>
          </table>
        </div>
      )}
      {invoice.lines.length > 0 && Math.abs(difference) >= 0.05 && (
        <p className="notice"><Icon name="alert" /><span>The items add up to {dollars(Math.abs(difference))} {difference > 0 ? "less" : "more"} than the invoice total. Compare them with the paper: it can be a fee or a deposit, or an item the app read wrong.</span></p>
      )}
    </Sheet>
  );
}
