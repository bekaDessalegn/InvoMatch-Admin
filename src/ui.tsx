import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";

import { ApiError, type DeliveryStatus, type InvoiceRow, type Photo } from "./api";
import { count, type Tone } from "./format";
import { go } from "./router";

const PATHS = {
  overview: "M4 13h6V4H4zM14 20h6v-9h-6zM4 20h6v-3H4zM14 7h6V4h-6z",
  analytics: "M4 20h16M6 16l4-5 4 3 5-8",
  stores: "M4 10v10h16V10M3 10l2-6h14l2 6a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0M10 20v-5h4v5",
  people: "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7M2.5 20a6.5 6.5 0 0 1 13 0M16 4.3a3.5 3.5 0 0 1 0 6.4M18 14.3a6.5 6.5 0 0 1 3.5 5.7",
  invoices: "M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6",
  deliveries: "M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10",
  notifications: "M6 9a6 6 0 0 1 12 0c0 6 2 7 2 7H4s2-1 2-7M10 20a2.2 2.2 0 0 0 4 0",
  plans: "M3 6h18v12H3zM3 10h18M7 14.5h4",
  settings: "M4 7h9M17 7h3M4 17h3M11 17h9M15 4.5v5M9 14.5v5",
  search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14M16 16l5 5",
  menu: "M4 7h16M4 12h16M4 17h16",
  close: "M6 6l12 12M18 6L6 18",
  back: "M15 5l-7 7 7 7",
  next: "M9 5l7 7-7 7",
  download: "M12 4v11M7 10.5l5 5 5-5M4 20h16",
  open: "M14 4h6v6M20 4l-9 9M18 14v6H4V6h6",
  rotate: "M20 11a8 8 0 1 0-2.3 6.3M20 5v6h-6",
  zoom: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14M16 16l5 5M8 11h6M11 8v6",
  signout: "M10 4H4v16h6M9 12h12M17 8l4 4-4 4",
  check: "M5 12.5l4.5 4.5L19 7.5",
  alert: "M12 4l9 16H3zM12 10v4M12 17v.5",
  clock: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M12 7v5l3 2",
} as const;
export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 18 }: { name: IconName; size?: number }) {
  return (
    <svg className="icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}

const messageOf = (err: unknown, fallback: string) => (err instanceof ApiError ? err.message : fallback);

/** Loads something, keeps the old data on screen while it loads again, and ignores late answers. */
export function useLoad<T>(load: () => Promise<T>, key: string) {
  const [state, setState] = useState<{ key: string; data: T | null; error: string | null }>({ key, data: null, error: null });
  const [loading, setLoading] = useState(true);
  const [turn, setTurn] = useState(0);
  const latest = useRef(load);
  latest.current = load;

  useEffect(() => {
    let current = true;
    setLoading(true);
    latest
      .current()
      .then((data) => current && setState({ key, data, error: null }))
      .catch((err: unknown) => current && setState({ key, data: null, error: messageOf(err, "Could not reach the server. Check your connection and try again.") }))
      .finally(() => current && setLoading(false));
    return () => {
      current = false;
    };
  }, [key, turn]);

  const reload = useCallback(() => setTurn((value) => value + 1), []);
  return { data: state.data, error: state.error, loading, reload };
}

/** Runs a change, and holds the error and the busy state for it. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function run(change: () => Promise<unknown>): Promise<boolean> {
    setBusy(true);
    setError(null);
    try {
      await change();
      return true;
    } catch (err) {
      setError(messageOf(err, "That did not go through. Check your connection and try again."));
      return false;
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, setError, run };
}

export function PageHeader({ title, subtitle, back, children }: { title: string; subtitle?: ReactNode; back?: { label: string; to: string }; children?: ReactNode }) {
  useEffect(() => {
    document.title = `${title} | InvoMatch Admin`;
  }, [title]);
  return (
    <header className="page-head">
      <div className="page-title">
        {back && <a className="back" href={`#/${back.to}`}><Icon name="back" size={16} />{back.label}</a>}
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {children && <div className="page-actions">{children}</div>}
    </header>
  );
}

export function Sheet({ title, note, action, children, className = "" }: { title?: string; note?: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`sheet ${className}`}>
      {(title || action) && (
        <div className="sheet-head">
          <div>
            {title && <h2>{title}</h2>}
            {note && <p>{note}</p>}
          </div>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function Pill({ tone = "plain", children }: { tone?: Tone; children: ReactNode }) {
  return <span className={`pill ${tone}`}>{children}</span>;
}

export const DELIVERY: Record<DeliveryStatus, { label: string; tone: Tone }> = {
  verified: { label: "All matched", tone: "good" },
  discrepancy: { label: "Discrepancy", tone: "warn" },
  pending: { label: "In progress", tone: "plain" },
};

export function DeliveryPill({ status, invoice }: { status: DeliveryStatus | null; invoice?: InvoiceRow["status"] }) {
  if (!status) return <span className="soft">{invoice === "draft" ? "Draft" : "Not checked"}</span>;
  return <Pill tone={DELIVERY[status].tone}>{DELIVERY[status].label}</Pill>;
}

/** Figures in one ruled strip, like the totals at the foot of an invoice. */
export function Figures({ items }: { items: { label: string; value: ReactNode; note?: ReactNode; change?: { now: number; before: number } }[] }) {
  return (
    <dl className="figures">
      {items.map((item) => (
        <div key={item.label}>
          <dt>{item.label}</dt>
          <dd>{item.value}</dd>
          {item.change ? <Change {...item.change} /> : item.note ? <span className="soft">{item.note}</span> : null}
        </div>
      ))}
    </dl>
  );
}

function Change({ now, before }: { now: number; before: number }) {
  if (before === 0) return <span className="soft">{now === 0 ? "None before either" : "None the period before"}</span>;
  const percent = Math.round(((now - before) / before) * 100);
  if (percent === 0) return <span className="soft">Same as before</span>;
  return <span className={percent > 0 ? "change up" : "change down"}>{percent > 0 ? "Up" : "Down"} {count(Math.abs(percent))}%</span>;
}

export function Segment<T extends string>({ value, options, onChange, label }: { value: T; options: { id: T; label: string; count?: number }[]; onChange: (value: T) => void; label: string }) {
  return (
    <div className="segment" role="group" aria-label={label}>
      {options.map((option) => (
        <button key={option.id} type="button" aria-pressed={value === option.id} onClick={() => onChange(option.id)}>
          {option.label}
          {option.count !== undefined && <span>{count(option.count)}</span>}
        </button>
      ))}
    </div>
  );
}

/** A table row that opens something, with the mouse or the keyboard. */
export function LinkRow({ to, children }: { to: string; children: ReactNode }) {
  const onKey = (event: KeyboardEvent) => {
    if (event.key === "Enter" && event.target === event.currentTarget) go(to);
  };
  return (
    <tr
      className="link-row"
      tabIndex={0}
      onKeyDown={onKey}
      onClick={(event) => {
        if (event.metaKey || event.ctrlKey) window.open(`#/${to}`, "_blank");
        else go(to);
      }}
    >
      {children}
    </tr>
  );
}

export function Loading({ rows = 5 }: { rows?: number }) {
  return (
    <div className="loading" role="status" aria-label="Loading">
      {Array.from({ length: rows }, (_, index) => <span key={index} />)}
    </div>
  );
}

export function LoadError({ message, retry }: { message: string; retry: () => void }) {
  return (
    <div className="empty" role="alert">
      <strong>This did not load</strong>
      <p>{message}</p>
      <button className="btn quiet" onClick={retry}>Try again</button>
    </div>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <strong>{title}</strong>
      {children && <p>{children}</p>}
    </div>
  );
}

export function Pager({ page, size, total, onPage }: { page: number; size: number; total: number; onPage: (page: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / size));
  if (total === 0) return null;
  return (
    <nav className="pager" aria-label="Pages">
      <span className="soft">{count(Math.min((page - 1) * size + 1, total))} to {count(Math.min(page * size, total))} of {count(total)}</span>
      <button className="btn quiet" disabled={page <= 1} onClick={() => onPage(page - 1)}>Previous</button>
      <button className="btn quiet" disabled={page >= pages} onClick={() => onPage(page + 1)}>Next</button>
    </nav>
  );
}

const FOCUSABLE = "a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex='0']";

/** Keeps the keyboard inside an open dialog and gives focus back when it closes. */
function useDialog(onClose: () => void) {
  const box = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const first = box.current?.querySelector<HTMLElement>("[data-focus]") ?? box.current?.querySelector<HTMLElement>(FOCUSABLE);
    first?.focus();
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        close.current();
      }
      if (event.key !== "Tab" || !box.current) return;
      const all = [...box.current.querySelectorAll<HTMLElement>(FOCUSABLE)];
      const edge = event.shiftKey ? all[0] : all[all.length - 1];
      if (all.length && (document.activeElement === edge || !box.current.contains(document.activeElement))) {
        event.preventDefault();
        (event.shiftKey ? all[all.length - 1] : all[0])?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    document.body.classList.add("locked");
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.classList.remove("locked");
      before?.focus?.();
    };
  }, []);
  return box;
}

export function Dialog({ title, onClose, children, busy = false, className = "" }: { title: string; onClose: () => void; children: ReactNode; busy?: boolean; className?: string }) {
  const id = useId();
  const box = useDialog(() => !busy && onClose());
  return (
    <div className="dialog-back" onMouseDown={(event) => event.target === event.currentTarget && !busy && onClose()}>
      <div className={`dialog ${className}`} role="dialog" aria-modal="true" aria-labelledby={id} ref={box}>
        <h2 id={id}>{title}</h2>
        {children}
      </div>
    </div>
  );
}

export function Confirm({ title, body, action, busy, error, onConfirm, onClose, danger = false }: {
  title: string; body: ReactNode; action: string; busy: boolean; error?: string | null; onConfirm: () => void; onClose: () => void; danger?: boolean;
}) {
  return (
    <Dialog title={title} onClose={onClose} busy={busy}>
      <div className="dialog-text">{body}</div>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="dialog-actions">
        <button className="btn quiet" disabled={busy} onClick={onClose}>Cancel</button>
        <button className={danger ? "btn danger" : "btn"} disabled={busy} onClick={onConfirm} data-focus>{busy ? "Saving…" : action}</button>
      </div>
    </Dialog>
  );
}

/** Small photos that open large. */
export function PhotoGrid({ photos, name }: { photos: Photo[]; name: string }) {
  const [open, setOpen] = useState<number | null>(null);
  return (
    <>
      <div className="photo-grid">
        {photos.map((photo, index) => <PhotoButton key={index} photo={photo} label={`Open ${name} photo ${index + 1}`} onOpen={() => setOpen(index)} />)}
      </div>
      {open !== null && <Viewer photos={photos} start={open} name={name} onClose={() => setOpen(null)} />}
    </>
  );
}

export function PhotoButton({ photo, label, onOpen, extra }: { photo: Photo | undefined; label: string; onOpen: () => void; extra?: string | undefined }) {
  const [broken, setBroken] = useState(false);
  if (!photo?.url || broken) return <span className="photo missing">{photo ? "This photo is no longer stored" : "No photo"}</span>;
  return (
    <button type="button" className="photo" aria-label={label} onClick={(event) => { event.stopPropagation(); onOpen(); }}>
      {photo.pdf ? <span className="pdf"><Icon name="invoices" size={24} />PDF</span> : <img src={photo.url} alt="" loading="lazy" decoding="async" onError={() => setBroken(true)} />}
      {extra && <span className="photo-count">{extra}</span>}
    </button>
  );
}

/** One page of paper with zoom and turn. PDFs use the browser's own reader. */
export function Paper({ photo, name }: { photo: Photo; name: string }) {
  const [zoomed, setZoomed] = useState(false);
  const [turn, setTurn] = useState(0);
  const [broken, setBroken] = useState(false);
  if (!photo.url || broken) return <div className="paper"><Empty title="This photo is no longer stored" /></div>;
  if (photo.pdf) {
    return (
      <div className="paper">
        <iframe src={photo.url} title={name} />
        <div className="paper-tools"><a href={photo.url} target="_blank" rel="noreferrer"><Icon name="open" />Open the PDF</a></div>
      </div>
    );
  }
  return (
    <div className="paper">
      <div className={zoomed ? "paper-view zoomed" : "paper-view"} tabIndex={zoomed ? 0 : -1}>
        <img src={photo.url} alt={name} style={{ transform: `rotate(${turn}deg)` }} className={turn % 180 ? "sideways" : ""} onClick={() => setZoomed((value) => !value)} onError={() => setBroken(true)} />
      </div>
      <div className="paper-tools">
        <button type="button" aria-pressed={zoomed} onClick={() => setZoomed((value) => !value)}><Icon name="zoom" />{zoomed ? "Fit" : "Zoom in"}</button>
        <button type="button" onClick={() => setTurn((value) => value + 90)}><Icon name="rotate" />Turn</button>
        <a href={photo.url} target="_blank" rel="noreferrer"><Icon name="open" />Full size</a>
      </div>
    </div>
  );
}

export function Viewer({ photos, start, name, onClose, footer }: { photos: Photo[]; start: number; name: string; onClose: () => void; footer?: ReactNode }) {
  const [index, setIndex] = useState(start);
  const box = useDialog(onClose);
  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === "ArrowRight") setIndex((value) => Math.min(photos.length - 1, value + 1));
      if (event.key === "ArrowLeft") setIndex((value) => Math.max(0, value - 1));
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [photos.length]);
  const photo = photos[index];
  return (
    <div className="viewer" role="dialog" aria-modal="true" aria-label={name} ref={box} onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div className="viewer-bar">
        <span>{name}{photos.length > 1 ? `, photo ${index + 1} of ${photos.length}` : ""}</span>
        <button type="button" onClick={onClose} aria-label="Close" data-focus><Icon name="close" /></button>
      </div>
      {photo && <Paper key={index} photo={photo} name={`${name} photo ${index + 1}`} />}
      <div className="viewer-foot">
        {photos.length > 1 && <button type="button" disabled={index === 0} onClick={() => setIndex(index - 1)}><Icon name="back" />Previous</button>}
        {footer}
        {photos.length > 1 && <button type="button" disabled={index === photos.length - 1} onClick={() => setIndex(index + 1)}>Next<Icon name="next" /></button>}
      </div>
    </div>
  );
}
