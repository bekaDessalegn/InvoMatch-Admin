import { adminApi } from "../api";
import { access, cents, count, isPaying, plural } from "../format";
import { Empty, Figures, Icon, LinkRow, LoadError, Loading, PageHeader, Pill, Sheet, useLoad } from "../ui";

export function Plans() {
  const { data, error, reload } = useLoad(() => Promise.all([adminApi.overview(), adminApi.stores()]), "plans");
  const header = (
    <PageHeader title="Plans" subtitle="Who pays for what. Charges, refunds and cards are in Stripe.">
      <a className="btn quiet" href="https://dashboard.stripe.com/payments" target="_blank" rel="noreferrer"><Icon name="open" />Open Stripe</a>
    </PageHeader>
  );
  if (error) return <>{header}<Sheet><LoadError message={error} retry={reload} /></Sheet></>;
  if (!data) return <>{header}<Sheet><Loading rows={8} /></Sheet></>;
  const [overview, stores] = data;
  const customers = stores.filter((row) => isPaying(row) || access(row).group === "problem");

  return (
    <>
      {header}
      <Figures
        items={[
          { label: "Monthly revenue", value: cents(overview.monthly_revenue_cents), note: "List prices, before Stripe fees" },
          { label: "Paying stores", value: count(overview.paying), note: `Out of ${count(overview.stores)}` },
          { label: "On a free trial", value: count(overview.on_trial), note: `New trials are ${overview.trial_mode ? "on" : "off"}` },
          { label: "Failed payments", value: count(overview.past_due), note: overview.past_due ? "Update the card in Stripe" : "All good" },
          { label: "Extra scans, 30 days", value: cents(overview.topups_30_days.cents), note: plural(overview.topups_30_days.count, "purchase") },
        ]}
      />
      <Sheet title="By plan">
        <div className="table-wrap">
          <table>
            <thead><tr><th>Plan</th><th className="num">Scans a month</th><th className="num">Price</th><th className="num">Stores</th><th className="num">Each month</th></tr></thead>
            <tbody>
              {overview.plans.map((plan) => <tr key={plan.id}><td><strong>{plan.name}</strong></td><td className="num">{count(plan.scans)}</td><td className="num">{cents(plan.price_cents)}</td><td className="num">{count(plan.accounts)}</td><td className="num">{cents(plan.accounts * plan.price_cents)}</td></tr>)}
            </tbody>
          </table>
        </div>
      </Sheet>
      <Sheet title="Paying stores">
        {customers.length === 0 ? <Empty title="Nobody pays yet">A store shows up here when its owner chooses a plan for it.</Empty> : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Store</th><th>Owner</th><th>Plan</th><th className="num">Scans left</th></tr></thead>
              <tbody>
                {customers.map((row) => (
                  <LinkRow key={row.id} to={`stores/${row.id}/access`}>
                    <td><strong>{row.name}</strong></td><td>{row.owner_name || "No name"}<small>{row.owner_email}</small></td><td><Pill tone={access(row).tone}>{access(row).label}</Pill></td><td className="num">{count(row.scans_remaining)}</td>
                  </LinkRow>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Sheet>
    </>
  );
}
