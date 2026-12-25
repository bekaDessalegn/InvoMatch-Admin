import { useEffect, useRef, useState } from "react";

import logo from "../assets/logo.png";
import {
  adminApi,
  ApiError,
  type Announcement,
  type Audience,
  type AudiencePreview,
  type StoreRow,
} from "../api";
import { setParams, useRoute } from "../router";
import { Confirm, Empty, Loading, LoadError, PageHeader, Sheet } from "../ui";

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
  return [ROLES[audience.role], audience.plan === "any" ? null : PLANS[audience.plan], store].filter(Boolean).join(", ");
}

export function Notifications() {
  const [stores, setStores] = useState<StoreRow[]>([]);
  const [history, setHistory] = useState<Announcement[] | null>(null);
  const [pushReady, setPushReady] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [screen, setScreen] = useState("");
  const { params } = useRoute();
  /** A store page can open this with its account already chosen. */
  const [audience, setAudience] = useState<Audience>({ ...everyone, account_id: params.get("account") });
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

  function change(next: Partial<Audience>) {
    setError(null);
    setAudience((value) => ({ ...value, ...next }));
    if ("account_id" in next && params.has("account")) setParams("notifications", params, { account: null });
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

  const header = <PageHeader title="Notifications" subtitle="Send a message to the people who use InvoMatch. It shows on their phone and in the app's inbox." />;
  if (loadError) return <>{header}<Sheet><LoadError message={loadError} retry={() => window.location.reload()} /></Sheet></>;

  const nobody = preview?.recipients === 0;

  return (
    <>
      {header}
      {!pushReady && <p className="notice"><span><strong>Phone notifications are not connected yet.</strong> Messages only reach the inbox in the app until FIREBASE_SERVICE_ACCOUNT is set on the server.</span></p>}
      <div className="compose">
        <Sheet title="New message">
          <div className="form">
            <label>
              <span className="label-row">Title <Count value={title} max={TITLE_MAX} /></span>
              <input className="field" value={title} maxLength={TITLE_MAX} placeholder="New: check deliveries by barcode" onChange={(event) => setTitle(event.target.value)} />
            </label>
            <label>
              <span className="label-row">Message <Count value={body} max={BODY_MAX} /></span>
              <textarea className="field" rows={4} value={body} maxLength={BODY_MAX} placeholder="Scan one case of each product and type how many arrived." onChange={(event) => setBody(event.target.value)} />
            </label>
            <div className="pair">
              <label>
                Who gets it
                <select className="field" value={audience.role} onChange={(event) => change({ role: event.target.value as Audience["role"] })}>
                  {Object.entries(ROLES).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
                </select>
              </label>
              <label>
                Plan
                <select className="field" value={audience.plan} onChange={(event) => change({ plan: event.target.value as Audience["plan"] })}>
                  {Object.entries(PLANS).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
                </select>
              </label>
              <label>
                Store owner
                <select className="field" value={audience.account_id ?? ""} onChange={(event) => change({ account_id: event.target.value || null })}>
                  <option value="">Every store owner</option>
                  {stores.filter((row) => row.id === row.account_id).map((row) => (
                    <option key={row.id} value={row.id}>
                      {row.name}{row.other_stores.length ? ` and ${row.other_stores.length} more` : ""}{row.owner_email ? ` (${row.owner_email})` : ""}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Tapping it opens
                <select className="field" value={screen} onChange={(event) => setScreen(event.target.value)}>
                  <option value="">Just the app</option>
                  {Object.entries(SCREENS).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
                </select>
              </label>
            </div>
            {error && <p className="error" role="alert">{error}</p>}
            {sent && <p className="saved" role="status">{sent}</p>}
            <div className="send-row">
              <span className="soft" aria-live="polite">
                {!preview ? "Counting…" : nobody ? "Nobody matches this." : `${people(preview.recipients)} in the app, ${preview.phones} on a phone`}
              </span>
              <button className="btn" disabled={busy || !preview || nobody} onClick={review}>Review and send</button>
            </div>
          </div>
        </Sheet>
        <aside className="phone" aria-label="Preview">
          <div className="phone-time" aria-hidden="true">9:41</div>
          <div className="push">
            <img src={logo} alt="" width={30} height={30} />
            <div><strong>{title.trim() || "Your title"}</strong><span>{body.trim() || "Your message shows here."}</span></div>
          </div>
        </aside>
      </div>
      <Sheet title="Sent" note="The last 50 messages">
        {!history ? <Loading rows={4} /> : history.length === 0 ? <Empty title="Nothing sent yet" /> : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Message</th><th>Sent to</th><th>When</th><th className="num">People</th><th className="num">On a phone</th><th className="num">Read</th></tr></thead>
              <tbody>
                {history.map((row) => (
                  <tr key={row.id}>
                    <td className="message"><strong>{row.title}</strong><small>{row.body}</small>{row.screen && <small>Opens {SCREENS[row.screen] ?? row.screen}</small>}</td>
                    <td>{audienceLabel(row.audience, stores)}</td>
                    <td className="nowrap">{when(row.created_at)}</td>
                    <td className="num">{row.recipients}</td>
                    <td className="num">{row.pushed}</td>
                    <td className="num">{row.opened}{row.recipients > 0 && <small>{Math.round((row.opened / row.recipients) * 100)}%</small>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Sheet>
      {confirming && preview && (
        <Confirm
          title={`Send to ${people(preview.recipients)}?`}
          body={<>{audienceLabel(audience, stores)}. It goes out right away and can't be taken back.<span className="quote"><strong>{title.trim()}</strong><span>{body.trim()}</span>{screen && <small>Opens {SCREENS[screen]}</small>}</span></>}
          action="Send now"
          busy={busy}
          onConfirm={send}
          onClose={() => setConfirming(false)}
        />
      )}
    </>
  );
}

function Count({ value, max }: { value: string; max: number }) {
  return <span className="soft">{value.length}/{max}</span>;
}
