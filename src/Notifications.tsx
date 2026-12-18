import { useEffect, useRef, useState } from "react";

import {
  adminApi,
  ApiError,
  type Announcement,
  type Audience,
  type AudiencePreview,
  type StoreRow,
} from "./api";
import { PageHeader } from "./ui";

const TITLE_MAX = 65;
const BODY_MAX = 240;

const ROLES: Record<Audience["role"], string> = {
  everyone: "Everyone",
  owners: "Owners",
  managers: "Owners and admins",
  workers: "Workers",
};

const PLANS: Record<Audience["plan"], string> = {
  any: "Any plan",
  paying: "Paying",
  trial: "On a free trial",
  none: "No plan",
};

/** Screens a tap can open. Workers can't open most of them. */
const SCREENS: Record<string, string> = {
  prices: "Price changes",
  cheaper: "Cheaper suppliers",
  credits: "Supplier credits",
  savings: "Savings report",
  margins: "Margins",
  stores: "Stores",
  team: "Team",
  plan: "Plan",
  scan: "Scan an invoice",
};

const everyone: Audience = { role: "everyone", plan: "any", account_id: null };

const people = (count: number) => `${count} ${count === 1 ? "person" : "people"}`;

function when(value: string): string {
  return new Date(value).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

function audienceLabel(audience: Audience, stores: StoreRow[]): string {
  const store = audience.account_id ? (stores.find((row) => row.id === audience.account_id)?.name ?? "One store") : null;
  return [ROLES[audience.role], audience.plan === "any" ? null : PLANS[audience.plan], store].filter(Boolean).join(" · ");
}

export function Notifications() {
  const [stores, setStores] = useState<StoreRow[]>([]);
  const [history, setHistory] = useState<Announcement[] | null>(null);
  const [pushReady, setPushReady] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [screen, setScreen] = useState("");
  const [audience, setAudience] = useState<Audience>(everyone);
  const [preview, setPreview] = useState<AudiencePreview | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<string | null>(null);
  /** One id for each message, so sending twice by mistake still sends once. */
  const messageId = useRef(crypto.randomUUID());

  useEffect(() => {
    Promise.all([adminApi.announcements(), adminApi.stores()])
      .then(([data, rows]) => {
        setHistory(data.announcements);
        setPushReady(data.push_ready);
        setStores(rows);
      })
      .catch((err: unknown) => setLoadError(err instanceof ApiError ? err.message : "Could not load notifications."));
  }, []);

  useEffect(() => {
    let current = true;
    setPreview(null);
    adminApi
      .previewAnnouncement(audience)
      .then((data) => {
        if (current) setPreview(data);
      })
      .catch((err: unknown) => {
        if (current) setError(err instanceof ApiError ? err.message : "Could not count who gets this.");
      });
    return () => {
      current = false;
    };
  }, [audience]);

  useEffect(() => {
    if (!confirming) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setConfirming(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [confirming]);

  function change(next: Partial<Audience>) {
    setError(null);
    setAudience((value) => ({ ...value, ...next }));
  }

  function review() {
    setSent(null);
    if (!title.trim() || !body.trim()) {
      setError("Add a title and a message.");
      return;
    }
    setError(null);
    setConfirming(true);
  }

  async function send() {
    setBusy(true);
    setError(null);
    try {
      const row = await adminApi.sendAnnouncement({
        id: messageId.current,
        title: title.trim(),
        body: body.trim(),
        audience,
        screen: screen || null,
      });
      setHistory((rows) => [row, ...(rows ?? [])]);
      setSent(`Sent to ${people(row.recipients)}. ${row.pushed} got it on their phone.`);
      setTitle("");
      setBody("");
      setScreen("");
      messageId.current = crypto.randomUUID();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "We can't tell if this was sent. Reload the page and check the list below.");
    } finally {
      setConfirming(false);
      setBusy(false);
    }
  }

  if (loadError) return <p className="error">{loadError}</p>;

  const nobody = preview?.recipients === 0;

  return (
    <>
      <PageHeader title="Notifications" subtitle="Send a message to the people who use InvoMatch. It shows on their phone and in the app's inbox." />
      {!pushReady && (
        <section className="panel warn-panel">
          <strong>Phone notifications are not connected yet</strong>
          <p className="sub tight">Messages only reach the inbox in the app until FIREBASE_SERVICE_ACCOUNT is set on the server.</p>
        </section>
      )}
      <div className="compose">
        <section className="panel form">
          <label>
            <span className="label-row">Title <Count value={title} max={TITLE_MAX} /></span>
            <input className="field" value={title} maxLength={TITLE_MAX} placeholder="New: check deliveries by barcode" onChange={(e) => setTitle(e.target.value)} />
          </label>
          <label>
            <span className="label-row">Message <Count value={body} max={BODY_MAX} /></span>
            <textarea className="field" rows={4} value={body} maxLength={BODY_MAX} placeholder="Scan one case of each product and type how many arrived." onChange={(e) => setBody(e.target.value)} />
          </label>
          <div className="pair">
            <label>
              Who gets it
              <select className="field" value={audience.role} onChange={(e) => change({ role: e.target.value as Audience["role"] })}>
                {Object.entries(ROLES).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
              </select>
            </label>
            <label>
              Plan
              <select className="field" value={audience.plan} onChange={(e) => change({ plan: e.target.value as Audience["plan"] })}>
                {Object.entries(PLANS).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
              </select>
            </label>
            <label>
              Store account
              <select className="field" value={audience.account_id ?? ""} onChange={(e) => change({ account_id: e.target.value || null })}>
                <option value="">All accounts</option>
                {stores.map((row) => (
                  <option key={row.id} value={row.id}>
                    {row.name}{row.other_stores?.length ? ` and ${row.other_stores.length} more` : ""}{row.owner_email ? ` (${row.owner_email})` : ""}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Tapping it opens
              <select className="field" value={screen} onChange={(e) => setScreen(e.target.value)}>
                <option value="">Just the app</option>
                {Object.entries(SCREENS).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
              </select>
            </label>
          </div>
          {error && <p className="error tight" role="alert">{error}</p>}
          {sent && <p className="success tight" role="status">{sent}</p>}
          <div className="send-row">
            <span className="sub tight" aria-live="polite">
              {!preview
                ? "Counting…"
                : nobody
                  ? "Nobody matches this."
                  : `${people(preview.recipients)} in the app, ${preview.phones} on a phone`}
            </span>
            <button className="btn" disabled={busy || !preview || nobody} onClick={review}>Review and send</button>
          </div>
        </section>
        <aside className="phone" aria-label="Preview">
          <div className="phone-time">9:41</div>
          <div className="push">
            <span className="mark small">IM</span>
            <div>
              <div className="push-title">{title.trim() || "Your title"}</div>
              <div className="push-body">{body.trim() || "Your message shows here."}</div>
            </div>
          </div>
        </aside>
      </div>

      <section className="panel">
        <div className="panel-head">
          <h2>Sent</h2>
          <span className="hint">The last 50</span>
        </div>
        {!history ? <p className="sub">Loading…</p> : history.length === 0 ? <p className="sub">Nothing sent yet.</p> : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Message</th>
                  <th>Sent to</th>
                  <th>When</th>
                  <th>People</th>
                  <th>On a phone</th>
                  <th>Read</th>
                </tr>
              </thead>
              <tbody>
                {history.map((row) => (
                  <tr key={row.id}>
                    <td className="message">
                      <div className="strong">{row.title}</div>
                      <div className="hint">{row.body}</div>
                      {row.screen && <div className="hint">Opens {SCREENS[row.screen] ?? row.screen}</div>}
                    </td>
                    <td>{audienceLabel(row.audience, stores)}</td>
                    <td className="nowrap">{when(row.created_at)}</td>
                    <td>{row.recipients}</td>
                    <td>{row.pushed}</td>
                    <td className="nowrap">{row.opened}{row.recipients > 0 && <span className="hint"> · {Math.round((row.opened / row.recipients) * 100)}%</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {confirming && preview && (
        <div className="modal-back" onClick={() => !busy && setConfirming(false)}>
          <div className="card modal" role="dialog" aria-modal="true" aria-label="Send this now?" onClick={(event) => event.stopPropagation()}>
            <h1>Send to {people(preview.recipients)}?</h1>
            <p className="sub">
              {audienceLabel(audience, stores)}. It goes out right away and can't be taken back.
            </p>
            <div className="quote">
              <div className="strong">{title.trim()}</div>
              <div>{body.trim()}</div>
              {screen && <div className="hint">Opens {SCREENS[screen]}</div>}
            </div>
            <div className="actions">
              <button className="btn ghost" disabled={busy} onClick={() => setConfirming(false)}>Cancel</button>
              <button className="btn" disabled={busy} onClick={send}>{busy ? "Sending…" : "Send now"}</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function Count({ value, max }: { value: string; max: number }) {
  return <span className="hint">{value.length}/{max}</span>;
}
