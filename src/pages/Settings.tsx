import { useState } from "react";

import { adminApi, type PlatformSettings } from "../api";
import { Confirm, LoadError, Loading, PageHeader, Sheet, useAction, useLoad } from "../ui";

type Key = keyof PlatformSettings;

export function Settings() {
  const { data, error: loadError, reload } = useLoad(() => adminApi.settings(), "settings");
  const [changing, setChanging] = useState<{ key: Key; next: boolean } | null>(null);
  const { busy, error, setError, run } = useAction();
  const header = <PageHeader title="Settings" subtitle="These apply to every store that follows the same rules as everyone." />;
  if (loadError) return <>{header}<Sheet><LoadError message={loadError} retry={reload} /></Sheet></>;
  if (!data) return <>{header}<Sheet><Loading rows={4} /></Sheet></>;

  const rows: { key: Key; title: string; text: string }[] = [
    {
      key: "subscription_mode",
      title: "Stores need a plan to scan",
      text: data.subscription_mode ? "Each invoice or photo delivery check uses one scan from the store's plan." : "Every store can scan for free, and scans are not counted.",
    },
    {
      key: "trial_mode",
      title: "7 day free trial for new stores",
      text: data.trial_mode ? "A store that never had a plan gets 7 days and up to 50 scans, starting with its first scan. One trial for each owner, on their first store." : "New stores choose a plan before their first scan. Trials that already started keep running.",
    },
  ];
  const text = changing && {
    subscription_mode: changing.next
      ? { title: "Ask stores for a plan?", action: "Turn on", body: data.trial_mode ? "An owner's first store starts the free trial with its next scan, or needs a plan if it already had one. Their other stores get 14 free days first, unless they had free days before." : "Stores without a plan that never had free days before get 14 free days. The rest need a plan right away." }
      : { title: "Let every store scan for free?", action: "Turn off", body: "Scans stop being counted, except for stores set to always need a plan. Stripe keeps charging the stores that already pay. Turning this back on can give stores that never had free days 14 of them." },
    trial_mode: changing.next
      ? { title: "Offer the free trial?", action: "Turn on", body: "An owner's first store gets 7 days and up to 50 scans when it never had a plan, starting with its first scan. Their other stores need a plan." }
      : { title: "Stop offering the free trial?", action: "Turn off", body: "New stores choose a plan before their first scan. Trials that already started keep running until they end." },
  }[changing.key];

  async function save() {
    if (!changing || !(await run(() => adminApi.updateSettings({ [changing.key]: changing.next })))) return;
    setChanging(null);
    reload();
  }

  return (
    <>
      {header}
      <Sheet>
        <ul className="switches">
          {rows.map((row) => (
            <li key={row.key}>
              <span><strong id={row.key}>{row.title}</strong><small>{row.text}</small></span>
              <button role="switch" aria-checked={data[row.key]} aria-labelledby={row.key} onClick={() => { setError(null); setChanging({ key: row.key, next: !data[row.key] }); }}><i />{data[row.key] ? "On" : "Off"}</button>
            </li>
          ))}
        </ul>
        {data.trial_mode && !data.subscription_mode && <p className="notice"><span>The trial has no effect while stores can scan for free.</span></p>}
      </Sheet>
      <p className="soft foot">To give one store free access, open the store and choose Plan and scans.</p>
      {changing && text && <Confirm title={text.title} body={text.body} action={text.action} busy={busy} error={error} onConfirm={save} onClose={() => setChanging(null)} />}
    </>
  );
}
