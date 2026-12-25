import { useState, type FormEvent } from "react";

import { adminApi, type StoreDetail, type SubscriptionChoice } from "../api";
import { access, ago, count, date, dateTime, daysUntil, freeUntil, isPaying, plural, ROLE } from "../format";
import { go, useRoute } from "../router";
import { Confirm, Empty, Figures, LoadError, Loading, PageHeader, Pill, Sheet, useAction, useLoad } from "../ui";
import { DeliveryList } from "./Deliveries";
import { InvoiceList } from "./Invoices";

const TABS = [
  { id: "", label: "Overview" },
  { id: "invoices", label: "Invoices" },
  { id: "deliveries", label: "Deliveries" },
  { id: "access", label: "Plan and scans" },
  { id: "features", label: "Features" },
];

export function StorePage({ id, tab }: { id: string; tab: string }) {
  const { params } = useRoute();
  const { data: store, error, reload } = useLoad(() => adminApi.store(id), id);
  const back = { label: "Stores", to: "stores" };
  if (error) return <><PageHeader title="Store" back={back} /><Sheet><LoadError message={error} retry={reload} /></Sheet></>;
  if (!store || store.id !== id) return <><PageHeader title="Store" back={back} /><Sheet><Loading rows={8} /></Sheet></>;
  const state = access(store);
  const path = `stores/${id}`;

  return (
    <>
      <PageHeader title={store.name} back={back} subtitle={<>{store.owner_name || "No owner name"}{store.owner_email && <> <a href={`mailto:${store.owner_email}`}>{store.owner_email}</a></>}</>}>
        <Pill tone={state.tone}>{state.label}</Pill>
        <button className="btn quiet" onClick={() => go(`notifications?account=${store.account_id}`)}>Send a notification</button>
      </PageHeader>
      <nav className="tabs" aria-label="Store">
        {TABS.map((item) => (
          <a key={item.id} href={`#/${path}${item.id ? `/${item.id}` : ""}`} aria-current={tab === item.id ? "page" : undefined}>
            {item.label}
            {item.id === "invoices" && <span>{count(store.stats.invoices)}</span>}
            {item.id === "deliveries" && <span>{count(store.stats.deliveries)}</span>}
          </a>
        ))}
      </nav>
      {tab === "" && <Summary store={store} />}
      {tab === "invoices" && <InvoiceList path={`${path}/invoices`} params={params} store={id} />}
      {tab === "deliveries" && <DeliveryList path={`${path}/deliveries`} params={params} store={id} />}
      {tab === "access" && <Access store={store} reload={reload} />}
      {tab === "features" && <Features store={store} reload={reload} />}
    </>
  );
}

function Summary({ store }: { store: StoreDetail }) {
  const { stats } = store;
  return (
    <div className="stack">
      <Figures
        items={[
          { label: "Invoices", value: count(stats.invoices), note: stats.last_invoice_at ? `Last one ${ago(stats.last_invoice_at).toLowerCase()}` : "None yet" },
          { label: "Deliveries checked", value: count(stats.deliveries), note: stats.invoices ? `For ${plural(stats.invoices, "invoice")}` : "None yet" },
          { label: "Suppliers", value: count(stats.vendors), note: plural(stats.items, "product") },
          { label: store.id === store.account_id ? "Signed up" : "Added", value: date(store.created_at), note: ago(store.created_at) },
        ]}
      />
      <div className="halves">
        <Sheet title={store.stores.length > 1 ? "Their stores" : "Store"} note={store.stores.length > 1 ? "The same owner. Each store has its own plan and scans" : undefined}>
          <ul className="list">
            {store.stores.map((row) => (
              <li key={row.id}>
                <span><strong>{row.id === store.id ? row.name : <a href={`#/stores/${row.id}`}>{row.name}</a>}</strong><small>{row.address || "No address"}, {plural(row.invoices, "invoice")}</small></span>
                {row.archived ? <Pill>Archived</Pill> : <Pill tone={access(row).tone}>{access(row).label}</Pill>}
              </li>
            ))}
          </ul>
        </Sheet>
        <Sheet title="Team">
          <ul className="list">
            {store.members.map((member) => (
              <li key={member.user_id}><span><strong>{member.full_name}</strong><small>{member.email}</small></span><span className="soft">{ROLE[member.role] ?? member.role}</span></li>
            ))}
          </ul>
        </Sheet>
      </div>
    </div>
  );
}

function Features({ store, reload }: { store: StoreDetail; reload: () => void }) {
  const [confirming, setConfirming] = useState(false);
  const { busy, error, setError, run } = useAction();
  const on = store.register_features;

  async function save() {
    if (!(await run(() => adminApi.setRegisterFeatures(store.id, !on)))) return;
    setConfirming(false);
    reload();
  }

  return (
    <Sheet title="Features" note="Only for this store. Other stores of this owner are not changed">
      <ul className="switches">
        <li>
          <span><strong id="registers">Register features</strong><small>{on ? "This store can use the features that work with its register." : "This store does not see anything about registers in the app."}</small></span>
          <button role="switch" aria-checked={on} aria-labelledby="registers" onClick={() => { setError(null); setConfirming(true); }}><i />{on ? "On" : "Off"}</button>
        </li>
      </ul>
      {confirming && (
        <Confirm
          title={`Turn register features ${on ? "off" : "on"} for ${store.name}?`}
          body={on ? "The store stops seeing them the next time the app refreshes. Invoices, deliveries and credits are not changed." : "The store sees them the next time the app refreshes. Invoices, deliveries and credits are not changed."}
          action={on ? "Turn off" : "Turn on"}
          busy={busy}
          error={error}
          onConfirm={save}
          onClose={() => setConfirming(false)}
        />
      )}
    </Sheet>
  );
}

type Choice = "normal" | "until" | "free" | "required";

const inDays = (days: number) => local(new Date(Date.now() + days * 24 * 60 * 60 * 1000));
const inMonths = (months: number) => {
  const now = new Date();
  // January 31 plus a month is the last day of February, not March 3.
  const last = new Date(now.getFullYear(), now.getMonth() + months + 1, 0).getDate();
  return local(new Date(now.getFullYear(), now.getMonth() + months, Math.min(now.getDate(), last)));
};
const local = (value: Date) => `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;

function Access({ store, reload }: { store: StoreDetail; reload: () => void }) {
  const until = freeUntil(store);
  const paying = isPaying(store);
  const current: Choice = until ? "until" : store.subscription_override === "off" ? "free" : store.subscription_override === "on" ? "required" : "normal";
  const [choice, setChoice] = useState<Choice>(current);
  const [day, setDay] = useState(until ? local(new Date(until)) : inMonths(1));
  const [confirming, setConfirming] = useState<"access" | "trial" | null>(null);
  const { busy, error, setError, run } = useAction();
  const settings = useLoad(() => adminApi.settings(), "settings");
  const [saved, setSaved] = useState<string | null>(null);

  const endOfDay = new Date(`${day}T23:59:59`);
  const badDay = choice === "until" && (Number.isNaN(endOfDay.getTime()) || endOfDay.getTime() <= Date.now() || endOfDay.getTime() > Date.now() + 366 * 24 * 60 * 60 * 1000);
  const changed = choice !== current || (choice === "until" && !!until && day !== local(new Date(until)));
  const platformOn = settings.data?.subscription_mode;

  const options: { id: Choice; title: string; text: string }[] = [
    { id: "normal", title: "Same rules as everyone", text: platformOn === false ? "Subscriptions are off in Settings, so this store scans for free." : "Needs a plan to scan, as set in Settings." },
    { id: "until", title: "Free until a date", text: "Unlimited scans until the end of that day. Then the store needs a plan. Nothing to switch back." },
    { id: "free", title: "Free with no end date", text: "Unlimited scans until you change it here." },
    { id: "required", title: "Always needs a plan", text: "Even when subscriptions are off in Settings." },
  ];

  async function save() {
    const override: SubscriptionChoice = choice === "free" ? "off" : choice === "required" ? "on" : "platform";
    const done = await run(() => adminApi.setStoreSubscription(store.id, override, choice === "until" ? endOfDay.toISOString() : null));
    if (!done) return;
    setConfirming(null);
    setSaved("Access saved.");
    reload();
  }

  async function stopTrial() {
    if (!(await run(() => adminApi.endTrial(store.id)))) return;
    setConfirming(null);
    setSaved("The trial has ended.");
    reload();
  }

  // The trial is for an owner's first store. Free days on another one leave it alone.
  const usesTrial = store.id === store.account_id ? " This uses up their 7 day trial." : "";
  const consequence = {
    normal: until ? `Free access ends now instead of ${date(until)}. ` : "",
    until: `Unlimited scans until the end of ${date(day)}. After that the owner chooses a plan.${usesTrial} `,
    free: `Unlimited scans until you change it.${usesTrial} `,
    required: until ? `Free access ends now instead of ${date(until)}. ` : "",
  }[choice];
  const next = choice === "normal" || choice === "required"
    ? choice === "normal" && platformOn === false
      ? "They can still scan for free while subscriptions are off in Settings."
      : store.in_trial
        ? "Their free trial keeps running until it ends."
        : settings.data?.trial_mode && store.id === store.account_id && current !== "until" && current !== "free"
          ? "They need a plan to scan. If they never had a free trial or free access, their next scan starts the trial."
          : "They need a plan for their next scan."
    : "";

  return (
    <div className="halves wide-first">
      <Sheet title="Access" note={paying ? "This store pays for a plan. Changing access does not change what Stripe charges." : "What this store can do without paying. Other stores of this owner are not changed"}>
        <fieldset className="choices">
          <legend className="sr">Access</legend>
          {options.map((option) => (
            <label key={option.id} className={choice === option.id ? "on" : ""}>
              <input type="radio" name="access" checked={choice === option.id} disabled={paying && option.id === "until"} onChange={() => { setChoice(option.id); setSaved(null); setError(null); }} />
              <span>
                <strong>{option.title}{current === option.id && <em>Now</em>}</strong>
                <small>{option.id === "until" && paying ? "Not needed while the store pays for a plan." : option.text}</small>
                {option.id === "until" && choice === "until" && (
                  <span className="dates">
                    <input className="field" type="date" aria-label="Free until" min={inDays(0)} max={inDays(365)} value={day} onChange={(event) => { setDay(event.target.value); setSaved(null); }} />
                    <button type="button" className="text-btn" onClick={() => setDay(inDays(7))}>1 week</button>
                    <button type="button" className="text-btn" onClick={() => setDay(inMonths(1))}>1 month</button>
                    <button type="button" className="text-btn" onClick={() => setDay(inMonths(3))}>3 months</button>
                  </span>
                )}
              </span>
            </label>
          ))}
        </fieldset>
        {badDay && <p className="error" role="alert">Choose a day from today to one year from now.</p>}
        {saved && <p className="saved" role="status">{saved}</p>}
        <div className="row-end"><button className="btn" disabled={!changed || badDay || !settings.data} onClick={() => { setError(null); setConfirming("access"); }}>Save access</button></div>
      </Sheet>

      <div className="stack">
        <Sheet title="Scans left">
          <ul className="list numbers">
            <li><span>From the plan</span><strong>{count(store.plan_scans_remaining)}</strong></li>
            <li><span>Bought or added</span><strong>{count(store.topup_scans_remaining)}</strong></li>
            <li><span>Free trial<small>{store.in_trial ? `Ends ${dateTime(store.trial_ends_at!)}` : store.trial_ends_at ? `Ended ${date(store.trial_ends_at)}` : "Not started"}</small></span><strong>{count(store.trial_scans_remaining)}</strong></li>
          </ul>
          {store.in_trial && !paying && <div className="row-end"><button className="btn quiet" onClick={() => { setError(null); setSaved(null); setConfirming("trial"); }}>End the trial now</button></div>}
          <Adjust store={store} reload={reload} />
        </Sheet>
        <Sheet title="Scan history" note="The last 40 changes. Free scans are not counted.">
          {store.ledger.length === 0 ? <Empty title="No scans counted yet" /> : (
            <ul className="list ledger">
              {store.ledger.map((entry) => (
                <li key={entry.id}><b className={entry.delta < 0 ? "" : "plus"}>{entry.delta > 0 ? "+" : ""}{entry.delta}</b><span>{reasonOf(entry.reason)}{entry.note && <small>{entry.note}</small>}</span><time className="soft">{dateTime(entry.created_at)}</time></li>
              ))}
            </ul>
          )}
        </Sheet>
      </div>
      {confirming === "access" && (
        <Confirm title={`Change access for ${store.name}?`} body={<><strong>{options.find((option) => option.id === choice)!.title}.</strong> {consequence}{next}{paying ? " Stripe keeps charging for the plan until it is canceled there." : ""}</>} action="Save access" busy={busy} error={error} onConfirm={save} onClose={() => setConfirming(null)} />
      )}
      {confirming === "trial" && (
        <Confirm danger title={`End the trial for ${store.name}?`} body={<>The trial has {plural(Math.max(1, daysUntil(store.trial_ends_at!)), "day")} and {plural(store.trial_scans_remaining, "scan")} left. The store needs a plan for its next scan, and cannot start another trial.</>} action="End the trial" busy={busy} error={error} onConfirm={stopTrial} onClose={() => setConfirming(null)} />
      )}
    </div>
  );
}

const REASONS: Record<string, string> = { scan: "Scan used", refund: "Scan given back", trial: "Free trial started", plan: "Plan renewed", topup: "Scans bought", adjustment: "Changed by an admin" };
const reasonOf = (reason: string) => REASONS[reason] ?? (reason.charAt(0).toUpperCase() + reason.slice(1)).replaceAll("_", " ");

function Adjust({ store, reload }: { store: StoreDetail; reload: () => void }) {
  const [amount, setAmount] = useState("5");
  const [note, setNote] = useState("");
  const [saved, setSaved] = useState<string | null>(null);
  const { busy, error, setError, run } = useAction();

  async function change(event: FormEvent, sign: 1 | -1) {
    event.preventDefault();
    setSaved(null);
    const number = Number(amount);
    if (!Number.isInteger(number) || number <= 0) return setError("Enter a whole number of scans.");
    if (!note.trim()) return setError("Add a short reason. It shows in the history.");
    if (!(await run(() => adminApi.adjustScans(store.id, sign * number, note.trim())))) return;
    setSaved(`${sign > 0 ? "Added" : "Removed"} ${plural(number, "scan")}.`);
    setNote("");
    reload();
  }

  return (
    <form className="adjust" onSubmit={(event) => change(event, 1)}>
      <label>Scans<input className="field" inputMode="numeric" value={amount} onChange={(event) => setAmount(event.target.value)} /></label>
      <label>Reason<input className="field" value={note} placeholder="Scanner problem on Monday" onChange={(event) => setNote(event.target.value)} /></label>
      {!isPaying(store) && !store.in_trial && <p className="soft">Added scans can be used once the store has a plan.</p>}
      {error && <p className="error" role="alert">{error}</p>}
      {saved && <p className="saved" role="status">{saved}</p>}
      <div className="row-end">
        <button type="button" className="btn quiet" disabled={busy} onClick={(event) => change(event, -1)}>Remove scans</button>
        <button className="btn" disabled={busy}>Add scans</button>
      </div>
    </form>
  );
}
