import { useMemo } from "react";

import { adminApi } from "../api";
import { access, ago, count, date, isPaying, plural, saveCsv } from "../format";
import { setParams, useRoute } from "../router";
import { Empty, Icon, LinkRow, LoadError, Loading, PageHeader, Pill, Segment, Sheet, useLoad } from "../ui";

type Group = "all" | "paying" | "trial" | "free" | "none";
const GROUPS: { id: Group; label: string }[] = [
  { id: "all", label: "All" },
  { id: "paying", label: "Paying" },
  { id: "trial", label: "On trial" },
  { id: "free", label: "Free access" },
  { id: "none", label: "No plan" },
];

export function Stores() {
  const { params } = useRoute();
  const { data, error, reload } = useLoad(() => adminApi.stores(), "stores");
  const query = params.get("q") ?? "";
  const group = (GROUPS.find((item) => item.id === params.get("show"))?.id ?? "all") as Group;
  const sort = params.get("sort") === "active" ? "active" : "new";
  const change = (changes: Record<string, string | null>) => setParams("stores", params, changes);

  const found = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return (data ?? []).filter((row) => !needle || [row.name, row.owner_name, row.owner_email, ...row.other_stores.map((store) => store.name)].some((value) => value?.toLowerCase().includes(needle)));
  }, [data, query]);
  // A failed payment is still someone on a plan.
  const inGroup = (row: (typeof found)[number], id: Group) => id === "all" || access(row).group === id || (id === "paying" && access(row).group === "problem");
  const visible = found
    .filter((row) => inGroup(row, group))
    .sort((a, b) => (sort === "active" ? (b.last_invoice_at ?? "").localeCompare(a.last_invoice_at ?? "") : b.created_at.localeCompare(a.created_at)));

  const save = () => saveCsv(
    "invomatch-stores",
    ["Store", "Other stores", "Owner", "Email", "Access", "Scans left", "Invoices", "Last invoice", "Signed up"],
    visible.map((row) => [row.name, row.other_stores.map((store) => store.name).join("; "), row.owner_name, row.owner_email, access(row).label, row.scans_remaining, row.invoices, row.last_invoice_at?.slice(0, 10) ?? "", row.created_at.slice(0, 10)]),
  );

  return (
    <>
      <PageHeader title="Stores" subtitle="One line for each owner. All their stores share one plan.">
        <button className="btn quiet" disabled={!visible.length} onClick={save}><Icon name="download" />Download list</button>
      </PageHeader>
      <div className="filters">
        <label className="search"><Icon name="search" /><input type="search" aria-label="Search stores" placeholder="Search a store or owner" value={query} onChange={(event) => change({ q: event.target.value || null })} /></label>
        <Segment label="Access" value={group} options={GROUPS.map((item) => ({ ...item, ...(data ? { count: found.filter((row) => inGroup(row, item.id)).length } : {}) }))} onChange={(value) => change({ show: value === "all" ? null : value })} />
        <select className="field" aria-label="Order" value={sort} onChange={(event) => change({ sort: event.target.value === "active" ? "active" : null })}>
          <option value="new">Newest first</option>
          <option value="active">Last used first</option>
        </select>
      </div>
      <Sheet>
        {error ? <LoadError message={error} retry={reload} /> : !data ? <Loading rows={8} /> : visible.length === 0 ? (
          <Empty title={data.length ? "No store matches" : "No stores yet"}>{data.length ? "Try another name, or show all stores." : "A store shows up here when its owner signs up."}</Empty>
        ) : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Store</th><th>Owner</th><th>Access</th><th className="num">Scans left</th><th className="num">Invoices</th><th>Last invoice</th><th>Signed up</th></tr></thead>
              <tbody>
                {visible.map((row) => {
                  const state = access(row);
                  return (
                    <LinkRow key={row.id} to={`stores/${row.id}`}>
                      <td><strong>{row.name}</strong>{row.other_stores.length > 0 && <small>and {plural(row.other_stores.length, "more store")}</small>}</td>
                      <td>{row.owner_name || "No name"}<small>{row.owner_email}</small></td>
                      <td><Pill tone={state.tone}>{state.label}</Pill></td>
                      <td className="num">{isPaying(row) || state.group === "trial" ? count(row.scans_remaining) : state.group === "free" ? <span className="soft">No limit</span> : count(row.scans_remaining)}</td>
                      <td className="num">{count(row.invoices)}</td>
                      <td>{ago(row.last_invoice_at)}</td>
                      <td>{date(row.created_at)}</td>
                    </LinkRow>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Sheet>
    </>
  );
}
