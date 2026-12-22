import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";

import { compact, count } from "./format";
import { Sheet } from "./ui";

export interface Series {
  key: string;
  name: string;
  color: string;
  values: number[];
}

const TOP = 14;
const BOTTOM = 26;
const RIGHT = 10;

/** 0, 5, 10 and so on: a round step that gives three or four lines. */
function scale(max: number): { top: number; ticks: number[] } {
  if (max <= 0) return { top: 4, ticks: [0, 2, 4] };
  const rough = max / 3;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = Math.max(1, [1, 2, 2.5, 5, 10].map((value) => value * power).find((value) => value >= rough) ?? rough);
  const ticks = [0];
  while (ticks[ticks.length - 1]! < max) ticks.push(ticks.length * step);
  return { top: ticks[ticks.length - 1]!, ticks };
}

function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    if (!ref.current) return;
    const observer = new ResizeObserver(([entry]) => entry && setWidth(entry.contentRect.width));
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

/** Values over time, as lines or as bars, with the exact numbers on hover, by arrow key, or as a table. */
export function TimeChart({ title, note, kind, labels, series, format = count, height = 220 }: {
  title: string; note?: ReactNode; kind: "line" | "bar"; labels: string[]; series: Series[]; format?: (value: number) => string; height?: number;
}) {
  const [ref, width] = useWidth();
  const [at, setAt] = useState<number | null>(null);
  const [table, setTable] = useState(false);
  const id = useId();

  const { top, ticks } = scale(Math.max(0, ...series.flatMap((line) => line.values)));
  const money = format(1).startsWith("$");
  const tick = (value: number) => `${money ? "$" : ""}${compact(value)}`;
  const left = 12 + Math.max(...ticks.map((value) => tick(value).length)) * 7;
  const inner = Math.max(0, width - left - RIGHT);
  const slot = inner / Math.max(1, labels.length);
  const x = (index: number) => left + slot * (index + 0.5);
  const y = (value: number) => TOP + (height - TOP - BOTTOM) * (1 - value / top);
  const every = Math.max(1, Math.ceil(labels.length / Math.max(2, Math.floor(inner / 72))));

  const move = (event: PointerEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    setAt(Math.max(0, Math.min(labels.length - 1, Math.floor((event.clientX - box.left - left) / slot))));
  };
  const onKey = (event: KeyboardEvent) => {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    event.preventDefault();
    setAt((value) => Math.max(0, Math.min(labels.length - 1, (value ?? (event.key === "ArrowRight" ? -1 : labels.length)) + (event.key === "ArrowRight" ? 1 : -1))));
  };

  return (
    <Sheet title={title} note={note} className="chart" action={<button className="text-btn" aria-pressed={table} onClick={() => setTable(!table)}>{table ? "Show chart" : "Show table"}</button>}>
      {series.length > 1 && (
        <div className="legend">{series.map((line) => <span key={line.key}><i style={{ background: line.color }} />{line.name}</span>)}</div>
      )}
      {table ? (
        <div className="table-wrap chart-table">
          <table>
            <thead><tr><th>When</th>{series.map((line) => <th key={line.key} className="num">{line.name}</th>)}</tr></thead>
            <tbody>{labels.map((label, index) => <tr key={index}><td>{label}</td>{series.map((line) => <td key={line.key} className="num">{format(line.values[index] ?? 0)}</td>)}</tr>)}</tbody>
          </table>
        </div>
      ) : (
        <div className="plot" ref={ref} style={{ height }}>
          {width > 0 && (
            <svg width={width} height={height} role="img" aria-label={`${title}. Use the arrow keys to read each value, or show it as a table.`} aria-describedby={at === null ? undefined : id} tabIndex={0} onPointerMove={move} onPointerDown={move} onPointerLeave={() => setAt(null)} onBlur={() => setAt(null)} onKeyDown={onKey}>
              {ticks.map((value) => (
                <g key={value}>
                  <line x1={left} x2={width - RIGHT} y1={y(value)} y2={y(value)} className={value === 0 ? "base" : "rule"} />
                  <text x={left - 8} y={y(value) + 4} textAnchor="end">{tick(value)}</text>
                </g>
              ))}
              {labels.map((label, index) => index % every === 0 && (
                <text key={index} x={x(index)} y={height - 8} textAnchor={index === 0 && slot < 40 ? "start" : index === labels.length - 1 && slot < 40 ? "end" : "middle"}>{label}</text>
              ))}
              {kind === "bar" && series[0]!.values.map((value, index) => {
                const bar = Math.min(28, Math.max(2, slot - 3));
                const tall = y(0) - y(value);
                const round = Math.min(4, bar / 2, tall);
                const x0 = x(index) - bar / 2;
                return value > 0 && (
                  <path key={index} fill={series[0]!.color} opacity={at === null || at === index ? 1 : 0.45} d={`M${x0} ${y(0)}v${-(tall - round)}q0 ${-round} ${round} ${-round}h${bar - 2 * round}q${round} 0 ${round} ${round}v${tall - round}z`} />
                );
              })}
              {kind === "line" && at !== null && <line x1={x(at)} x2={x(at)} y1={TOP} y2={y(0)} className="cross" />}
              {kind === "line" && series.map((line) => (
                <g key={line.key}>
                  <path d={line.values.map((value, index) => `${index ? "L" : "M"}${x(index)} ${y(value)}`).join("")} fill="none" stroke={line.color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
                  {(at !== null || labels.length === 1) && <circle cx={x(at ?? 0)} cy={y(line.values[at ?? 0] ?? 0)} r="4.5" fill={line.color} stroke="#fff" strokeWidth="2" />}
                </g>
              ))}
            </svg>
          )}
          {at !== null && width > 0 && (
            <div id={id} role="status" className="tip" style={x(at) > width / 2 ? { right: width - x(at) + 12 } : { left: x(at) + 12 }}>
              <strong>{labels[at]}</strong>
              {series.map((line) => <span key={line.key}><i style={{ background: line.color }} />{line.name}<b>{format(line.values[at] ?? 0)}</b></span>)}
            </div>
          )}
        </div>
      )}
    </Sheet>
  );
}

/** Ranked amounts. Every bar has its number, so there is nothing to hover for. */
export function BarList({ rows, format = count, max }: { rows: { name: string; value: number; note?: string; to?: string }[]; format?: (value: number) => string; max?: number }) {
  const top = max ?? Math.max(1, ...rows.map((row) => row.value));
  return (
    <ul className="bars">
      {rows.map((row) => (
        <li key={row.name}>
          <div>{row.to ? <a href={`#/${row.to}`}>{row.name}</a> : <span>{row.name}</span>}<b>{format(row.value)}</b></div>
          <i><i style={{ width: `${(row.value / Math.max(top, 1)) * 100}%` }} /></i>
          {row.note && <small>{row.note}</small>}
        </li>
      ))}
    </ul>
  );
}

/** Parts of a whole, each with its name, number and share written out. */
export function Share({ parts }: { parts: { name: string; value: number; color: string }[] }) {
  const total = parts.reduce((sum, part) => sum + part.value, 0);
  const percent = (value: number) => `${Math.round((value / total) * 100)}%`;
  return (
    <div className="share">
      <div aria-hidden="true">{parts.filter((part) => part.value > 0).map((part) => <i key={part.name} style={{ background: part.color, flexGrow: part.value }} />)}</div>
      <ul>
        {parts.map((part) => <li key={part.name}><i style={{ background: part.color }} /><span>{part.name}</span><b>{count(part.value)}</b><span className="soft">{total ? percent(part.value) : "0%"}</span></li>)}
      </ul>
    </div>
  );
}
