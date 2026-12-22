import { useMemo } from "react";

import { adminApi, type UserRow } from "../api";
import { ago, count, date, ROLE, saveCsv } from "../format";
import { setParams, useRoute } from "../router";
import { Empty, Icon, LoadError, Loading, PageHeader, Pager, Pill, Segment, Sheet, useLoad } from "../ui";

const SHOW = [
  { id: "all", label: "All", test: () => true },
  { id: "owners", label: "Owners", test: (row: UserRow) => row.role === "owner" },
  { id: "team", label: "Admins and workers", test: (row: UserRow) => row.role === "admin" || row.role === "worker" },
  { id: "none", label: "No store yet", test: (row: UserRow) => !row.store_id },
];
const SIZE = 50;

export function People() {
  const { params } = useRoute();
  const { data, error, reload } = useLoad(() => adminApi.users(), "users");
  const query = params.get("q") ?? "";
  const show = SHOW.find((item) => item.id === params.get("show")) ?? SHOW[0]!;
  const change = (changes: Record<string, string | null>) => setParams("people", params, { page: null, ...changes });

  const found = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return (data ?? []).filter((row) => !needle || [row.full_name, row.email, row.store_name].some((value) => value?.toLowerCase().includes(needle)));
  }, [data, query]);
  const visible = found.filter(show.test);
  const page = Math.min(Math.max(1, Number(params.get("page")) || 1), Math.max(1, Math.ceil(visible.length / SIZE)));

  return (
    <>
      <PageHeader title="People" subtitle="Everyone with an account, including people who have not opened a store yet.">
        <button className="btn quiet" disabled={!visible.length} onClick={() => saveCsv("invomatch-people", ["Name", "Email", "Store", "Role", "Joined", "Last sign-in"], visible.map((row) => [row.full_name, row.email, row.store_name, row.role ? (ROLE[row.role] ?? row.role) : "", row.created_at?.slice(0, 10) ?? "", row.last_sign_in_at?.slice(0, 10) ?? ""]))}><Icon name="download" />Download list</button>
      </PageHeader>
      <div className="filters">
        <label className="search"><Icon name="search" /><input type="search" aria-label="Search people" placeholder="Search a name, email or store" value={query} onChange={(event) => change({ q: event.target.value || null })} /></label>
        <Segment label="Show" value={show.id} options={SHOW.map((item) => ({ id: item.id, label: item.label, ...(data ? { count: found.filter(item.test).length } : {}) }))} onChange={(value) => change({ show: value === "all" ? null : value })} />
      </div>
      <Sheet>
        {error ? <LoadError message={error} retry={reload} /> : !data ? <Loading rows={8} /> : visible.length === 0 ? <Empty title="Nobody matches">Try another name, or show everyone.</Empty> : (
          <>
            <div className="table-wrap">
              <table>
                <thead><tr><th>Name</th><th>Store</th><th>Role</th><th>Joined</th><th>Last sign-in</th></tr></thead>
                <tbody>
                  {visible.slice((page - 1) * SIZE, page * SIZE).map((row) => (
                    <tr key={row.id}>
                      <td><strong>{row.full_name}</strong><small>{row.email ? <a href={`mailto:${row.email}`}>{row.email}</a> : "No email"}</small></td>
                      <td>{row.store_id ? <a href={`#/stores/${row.store_id}`}>{row.store_name}</a> : <Pill tone="warn">No store</Pill>}</td>
                      <td>{row.role ? (ROLE[row.role] ?? row.role) : <span className="soft">None</span>}</td>
                      <td>{date(row.created_at)}</td>
                      <td>{ago(row.last_sign_in_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {visible.length > SIZE ? <Pager page={page} size={SIZE} total={visible.length} onPage={(value) => change({ page: String(value) })} /> : <p className="soft foot">{count(visible.length)} shown</p>}
          </>
        )}
      </Sheet>
    </>
  );
}
