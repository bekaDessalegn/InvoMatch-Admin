import { useEffect, useState } from "react";

import { adminApi, type LegalDocumentId, type LegalState } from "../api";
import { date, dateTime, plural } from "../format";
import { LegalText } from "../legalText";
import { setParams, useRoute } from "../router";
import { Confirm, Dialog, Icon, LoadError, Loading, PageHeader, Pill, Sheet, useAction, useLoad } from "../ui";

const DOCUMENTS: { id: LegalDocumentId; label: string }[] = [
  { id: "terms", label: "Terms of Service" },
  { id: "privacy", label: "Privacy Policy" },
];

export function Legal() {
  const { data, error, reload } = useLoad(() => adminApi.legal(), "legal");
  const header = (
    <PageHeader title="Legal" subtitle="What people agree to when they join. Publishing changes the app and the website within a minute." />
  );
  if (error) return <>{header}<Sheet><LoadError message={error} retry={reload} /></Sheet></>;
  if (!data) return <>{header}<Sheet><Loading rows={8} /></Sheet></>;
  return <>{header}<Editor start={data} /></>;
}

function Editor({ start }: { start: LegalState }) {
  const { params } = useRoute();
  const [live, setLive] = useState(start);
  const [draft, setDraft] = useState({ terms: start.terms.body, privacy: start.privacy.body });
  const [askAgain, setAskAgain] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);
  const [reading, setReading] = useState<number | null>(null);
  const { busy, error, setError, run } = useAction();

  const tab: LegalDocumentId = params.get("doc") === "privacy" ? "privacy" : "terms";
  const changed = DOCUMENTS.filter((item) => draft[item.id].trim() !== live[item.id].body.trim());
  const unsaved = changed.length > 0;

  // Closing or refreshing the tab would lose what was typed.
  useEffect(() => {
    if (!unsaved) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [unsaved]);

  async function publish() {
    let next: LegalState | null = null;
    const done = await run(async () => {
      next = await adminApi.publishLegal({ base_version: live.version, ...draft, ask_again: askAgain });
    });
    if (!done || !next) return;
    const published: LegalState = next;
    setLive(published);
    setDraft({ terms: published.terms.body, privacy: published.privacy.body });
    setConfirming(false);
    setSaved(askAgain ? "Published. Everyone is asked to agree the next time they open the app." : "Published.");
    setAskAgain(false);
  }

  return (
    <>
      <nav className="tabs" aria-label="Document">
        {DOCUMENTS.map((item) => (
          <a key={item.id} href="#" aria-current={tab === item.id ? "page" : undefined} onClick={(event) => { event.preventDefault(); setParams("legal", params, { doc: item.id === "terms" ? null : item.id }); }}>
            {item.label}{changed.includes(item) && <span>Edited</span>}
          </a>
        ))}
      </nav>
      <div className="halves legal-edit">
        <Sheet title="Text" note="Start a heading with ## and a list item with a dash. Leave an empty line between paragraphs.">
          <textarea key={tab} className="field" aria-label={DOCUMENTS.find((item) => item.id === tab)!.label} value={draft[tab]} onChange={(event) => { setSaved(null); setDraft({ ...draft, [tab]: event.target.value }); }} spellCheck />
        </Sheet>
        <Sheet title="Preview" note={`Last changed ${date(live[tab].updated_at)}`}>
          <div className="legal-preview" tabIndex={0} role="region" aria-label="Preview"><LegalText body={draft[tab]} /></div>
        </Sheet>
      </div>
      <Sheet>
        <label className="tick">
          <input type="checkbox" checked={askAgain} onChange={(event) => { setSaved(null); setAskAgain(event.target.checked); }} />
          <span>Ask everyone to agree again<small>They see it the next time they open the app, and need to agree before they go on. Use it for changes that matter, not for a typo. It needs the app version that has the terms in it.</small></span>
        </label>
        {saved && <p className="saved" role="status">{saved}</p>}
        <div className="row-end">
          {unsaved && <button className="btn quiet" onClick={() => setDraft({ terms: live.terms.body, privacy: live.privacy.body })}>Undo changes</button>}
          <button className="btn" disabled={!unsaved && !askAgain} onClick={() => { setError(null); setConfirming(true); }}>Publish</button>
        </div>
      </Sheet>
      <Sheet title="Published versions" note="Each one is kept, so you can always see what someone agreed to.">
        <ul className="list">
          {live.history.map((row) => (
            <li key={row.id}>
              <span>
                <strong>Version {row.id}</strong>
                <small>{dateTime(row.published_at)}{row.published_by_name ? ` by ${row.published_by_name}` : ""}. {what(row.changed)}</small>
              </span>
              <span className="legal-row">
                {row.ask_again && <Pill tone="info">Asked everyone</Pill>}
                <span className="soft">{plural(row.agreed, "person", "people")} agreed</span>
                <button className="text-btn" onClick={() => setReading(row.id)}>Read</button>
              </span>
            </li>
          ))}
        </ul>
      </Sheet>
      {confirming && (
        <Confirm
          title="Publish this?"
          action="Publish"
          busy={busy}
          error={error}
          onConfirm={publish}
          onClose={() => setConfirming(false)}
          body={<>
            {unsaved ? <>The new {changed.map((item) => item.label).join(" and ")} replaces the old one in the app and on the website.</> : <>The words stay the same.</>}{" "}
            {askAgain ? "Everyone has to agree before they can go on in the app." : "People who already agreed are not asked again."}
          </>}
        />
      )}
      {reading !== null && <Version id={reading} onClose={() => setReading(null)} />}
    </>
  );
}

const what = (changed: LegalDocumentId[]) =>
  changed.length === 0 ? "Same words, asked again" : changed.length === 2 ? "Both documents" : changed[0] === "terms" ? "Terms changed" : "Privacy policy changed";

function Version({ id, onClose }: { id: number; onClose: () => void }) {
  const { data, error, reload } = useLoad(() => adminApi.legalVersion(id), `legal-${id}`);
  return (
    <Dialog title={`Version ${id}`} onClose={onClose} className="reader">
      <button className="icon-btn" aria-label="Close" onClick={onClose}><Icon name="close" /></button>
      <div className="legal-preview" tabIndex={0} role="region" aria-label={`Version ${id}`}>
        {error ? <LoadError message={error} retry={reload} /> : !data ? <Loading rows={8} /> : DOCUMENTS.map((item) => (
          <section key={item.id}><h2>{item.label}</h2><p className="soft">Last changed {date(data[item.id].updated_at)}</p><LegalText body={data[item.id].body} /></section>
        ))}
      </div>
    </Dialog>
  );
}
