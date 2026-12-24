export interface Block {
  kind: "heading" | "text" | "list";
  lines: string[];
}

/** "## " starts a heading, "- " a list item, and an empty line a new paragraph. The app and the website read it the same way. */
export function blocks(body: string): Block[] {
  const found: Block[] = [];
  let open = false;
  for (const raw of body.split("\n")) {
    const line = raw.trim();
    const last = found[found.length - 1];
    if (!line) open = false;
    else if (line.startsWith("## ")) {
      found.push({ kind: "heading", lines: [line.slice(3).trim()] });
      open = false;
    } else if (line.startsWith("- ")) {
      if (open && last?.kind === "list") last.lines.push(line.slice(2).trim());
      else found.push({ kind: "list", lines: [line.slice(2).trim()] });
      open = true;
    } else if (open && last) last.lines[last.lines.length - 1] += ` ${line}`;
    else {
      found.push({ kind: "text", lines: [line] });
      open = true;
    }
  }
  return found;
}

export function LegalText({ body }: { body: string }) {
  return (
    <div className="legal-text">
      {blocks(body).map((block, index) =>
        block.kind === "heading" ? <h3 key={index}>{block.lines[0]}</h3>
        : block.kind === "list" ? <ul key={index}>{block.lines.map((line, at) => <li key={at}>{line}</li>)}</ul>
        : <p key={index}>{block.lines[0]}</p>,
      )}
    </div>
  );
}
