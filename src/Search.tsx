import { useEffect, useMemo, useState, type KeyboardEvent } from "react";

import { adminApi, type InvoiceRow } from "./api";
import { dollars } from "./format";
import { go } from "./router";
import { Dialog, Icon, useLoad, type IconName } from "./ui";

interface Result {
  key: string;
  icon: IconName;
  title: string;
  detail: string;
  to: string;
}

/** Finds a store, a person or an invoice from anywhere. Opens with Ctrl or Command and K. */
export function Search({ onClose }: { onClose: () => void }) {
  const { data } = useLoad(() => Promise.all([adminApi.stores(), adminApi.users()]), "search");
  const [text, setText] = useState("");
  const [invoices, setInvoices] = useState<{ q: string; rows: InvoiceRow[] }>({ q: "", rows: [] });
  const [at, setAt] = useState(0);
  const needle = text.trim().toLowerCase();

  useEffect(() => {
    if (needle.length < 2) return;
    let current = true;
    const timer = setTimeout(() => {
      adminApi.invoices({ q: needle }).then((page) => current && setInvoices({ q: needle, rows: page.rows.slice(0, 5) })).catch(() => undefined);
    }, 250);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [needle]);

  const results = useMemo<Result[]>(() => {
    if (!needle) return [];
    const has = (...values: (string | null)[]) => values.some((value) => value?.toLowerCase().includes(needle));
    const [stores = [], people = []] = data ?? [];
    return [
      ...stores.filter((row) => has(row.name, row.owner_name, row.owner_email, ...row.other_stores.map((store) => store.name))).slice(0, 6).map((row): Result => ({ key: `s${row.id}`, icon: "stores", title: row.name, detail: row.owner_name || row.owner_email || "Store", to: `stores/${row.id}` })),
      ...people.filter((row) => has(row.full_name, row.email)).slice(0, 5).map((row): Result => ({ key: `p${row.id}`, icon: "people", title: row.full_name, detail: row.email, to: row.store_id ? `stores/${row.store_id}` : `people?q=${encodeURIComponent(row.email)}` })),
      ...(invoices.q === needle ? invoices.rows : []).map((row): Result => ({ key: `i${row.id}`, icon: "invoices", title: `${row.vendor_name}, ${row.invoice_number}`, detail: `${row.store_name}, ${dollars(row.total)}`, to: `invoices/${row.id}` })),
    ];
  }, [data, needle, invoices]);
  useEffect(() => setAt(0), [needle]);

  const open = (result: Result | undefined) => {
    if (!result) return;
    onClose();
    go(result.to);
  };
  const onKey = (event: KeyboardEvent) => {
    if (event.key === "Enter") open(results[at]);
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    if (results.length) setAt((value) => (value + (event.key === "ArrowDown" ? 1 : results.length - 1)) % results.length);
  };

  return (
    <Dialog title="Search" onClose={onClose} className="finder">
      <label className="search"><Icon name="search" /><input type="search" role="combobox" aria-expanded={results.length > 0} aria-controls="found" aria-activedescendant={results[at] ? `found-${at}` : undefined} aria-label="Search stores, people and invoices" placeholder="A store, a person, a supplier or an invoice number" value={text} onChange={(event) => setText(event.target.value)} onKeyDown={onKey} autoComplete="off" data-focus /></label>
      <ul id="found" role="listbox" aria-label="Results">
        {results.map((result, index) => (
          <li key={result.key} id={`found-${index}`} role="option" aria-selected={index === at} onPointerMove={() => setAt(index)} onClick={() => open(result)}>
            <Icon name={result.icon} /><span><strong>{result.title}</strong><small>{result.detail}</small></span>
          </li>
        ))}
      </ul>
      {needle.length > 0 && results.length === 0 && <p className="soft">{!data || (needle.length > 1 && invoices.q !== needle) ? "Looking…" : "Nothing found."}</p>}
    </Dialog>
  );
}
