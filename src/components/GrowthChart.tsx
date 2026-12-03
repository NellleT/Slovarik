import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { t } from '../lib/i18n';
import type { DayPoint } from '../lib/progress';

const HEIGHT = 208;
const PAD = { top: 12, right: 10, bottom: 26, left: 38 };

/** Bands from the bottom up: what's learned sits on the baseline, new words on top. */
export const BANDS = [
  { key: 'known', color: 'var(--heat-4)' },
  { key: 'learning', color: 'var(--heat-2)' },
  { key: 'fresh', color: 'var(--heat-1)' },
] as const;

function useWidth(ref: React.RefObject<HTMLElement | null>): number {
  const [w, setW] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    setW(el.clientWidth);
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return w;
}

function niceStep(max: number): number {
  const raw = max / 4;
  const p = 10 ** Math.floor(Math.log10(raw));
  const m = raw / p;
  return Math.max(1, (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * p);
}

/** Monotone cubic curve through the points (Steffen), so the bands never overshoot the data. */
function curve(xs: number[], ys: number[]): string {
  const n = xs.length;
  if (n === 1) return `M${xs[0]},${ys[0]}`;
  const slope = new Array<number>(n).fill(0);
  const sec = (i: number) => (ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]);
  for (let i = 1; i < n - 1; i++) {
    const h0 = xs[i] - xs[i - 1];
    const h1 = xs[i + 1] - xs[i];
    const s0 = sec(i - 1);
    const s1 = sec(i);
    const p = (s0 * h1 + s1 * h0) / (h0 + h1);
    slope[i] = (Math.sign(s0) + Math.sign(s1)) * Math.min(Math.abs(s0), Math.abs(s1), 0.5 * Math.abs(p)) || 0;
  }
  slope[0] = n > 2 ? (3 * sec(0) - slope[1]) / 2 : sec(0);
  slope[n - 1] = n > 2 ? (3 * sec(n - 2) - slope[n - 2]) / 2 : sec(0);
  // The end slopes may not overshoot either.
  for (const [i, j] of [[0, 0], [n - 1, n - 2]]) {
    const s = sec(j);
    if (Math.sign(slope[i]) !== Math.sign(s) || s === 0) slope[i] = 0;
    else if (Math.abs(slope[i]) > 3 * Math.abs(s)) slope[i] = 3 * s;
  }
  let d = `M${xs[0].toFixed(1)},${ys[0].toFixed(1)}`;
  for (let i = 0; i < n - 1; i++) {
    const dx = (xs[i + 1] - xs[i]) / 3;
    d += `C${(xs[i] + dx).toFixed(1)},${(ys[i] + dx * slope[i]).toFixed(1)},${(xs[i + 1] - dx).toFixed(1)},${(
      ys[i + 1] -
      dx * slope[i + 1]
    ).toFixed(1)},${xs[i + 1].toFixed(1)},${ys[i + 1].toFixed(1)}`;
  }
  return d;
}

interface Props {
  points: DayPoint[];
  /** short date under the axis */
  formatAxis: (day: number) => string;
  /** full date in the tooltip */
  formatTip: (day: number) => string;
}

/** Stacked area of known / learning / new words per day, with a crosshair. */
export function GrowthChart({ points, formatAxis, formatTip }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const width = useWidth(box);
  const [active, setActive] = useState<number | null>(null);
  const L = t().stats;

  const n = points.length;
  useEffect(() => setActive((a) => (a !== null && a >= n ? n - 1 : a)), [n]);

  const plotW = Math.max(1, width - PAD.left - PAD.right);
  const plotH = HEIGHT - PAD.top - PAD.bottom;
  const base = PAD.top + plotH;
  const totals = points.map((p) => p.fresh + p.learning + p.known);
  const step = niceStep(Math.max(1, ...totals));
  const yMax = Math.max(step, Math.ceil(Math.max(1, ...totals) / step) * step);
  const ticks: number[] = [];
  for (let v = 0; v <= yMax; v += step) ticks.push(v);

  const x = (i: number) => PAD.left + (n === 1 ? plotW / 2 : (i * plotW) / (n - 1));
  const y = (v: number) => base - (v / yMax) * plotH;
  const xs = points.map((_, i) => x(i));

  // Cumulative tops of each band.
  const tops = {
    known: points.map((p) => p.known),
    learning: points.map((p) => p.known + p.learning),
    fresh: totals,
  };
  const area = (vals: number[]) => {
    const line = curve(xs, vals.map(y));
    return { line, fill: `${line}L${xs[n - 1].toFixed(1)},${base}L${xs[0].toFixed(1)},${base}Z` };
  };
  const shapes = BANDS.map((b) => ({ ...b, ...area(tops[b.key]) }));

  function indexAt(clientX: number): number {
    const rect = box.current!.getBoundingClientRect();
    const rel = (clientX - rect.left - PAD.left) / plotW;
    return Math.min(n - 1, Math.max(0, Math.round(rel * (n - 1))));
  }
  const onMove = (e: PointerEvent) => setActive(indexAt(e.clientX));
  function onKey(e: KeyboardEvent) {
    const cur = active ?? n - 1;
    const jump = e.shiftKey ? 7 : 1;
    const next =
      e.key === 'ArrowLeft' ? cur - jump : e.key === 'ArrowRight' ? cur + jump : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : null;
    if (next === null) return;
    e.preventDefault();
    setActive(Math.min(n - 1, Math.max(0, next)));
  }

  const last = points[n - 1];
  const p = active !== null ? points[active] : null;
  const tipLeft = active !== null ? x(active) : 0;
  const flip = tipLeft > PAD.left + plotW * 0.62;
  const labels = { known: L.learned, learning: L.learning, fresh: L.fresh };
  const mid = Math.floor((n - 1) / 2);

  return (
    <div className="growth" ref={box}>
      {width > 0 && (
        <svg
          width={width}
          height={HEIGHT}
          tabIndex={0}
          role="img"
          aria-label={`${L.growth}. ${L.chartLabel(last.known, last.learning, last.fresh)}`}
          onPointerMove={onMove}
          onPointerDown={onMove}
          onPointerLeave={() => setActive(null)}
          onKeyDown={onKey}
          onFocus={() => setActive((a) => a ?? n - 1)}
          onBlur={() => setActive(null)}
        >
          {ticks.map((v) => (
            <g key={v}>
              {v > 0 && <line className="grid" x1={PAD.left} x2={PAD.left + plotW} y1={y(v)} y2={y(v)} />}
              <text className="tick" x={PAD.left - 10} y={y(v)} dy="0.32em" textAnchor="end">
                {v}
              </text>
            </g>
          ))}

          {/* Painted back to front; each band's top edge leaves a thin gap in the surface color. */}
          {[...shapes].reverse().map((s) => (
            <path key={s.key} d={s.fill} fill={s.color} />
          ))}
          {shapes.slice(0, 2).map((s) => (
            <path key={s.key} d={s.line} className="gap" />
          ))}
          <line className="baseline" x1={PAD.left} x2={PAD.left + plotW} y1={base} y2={base} />

          {[0, mid, n - 1]
            .filter((i, k, a) => a.indexOf(i) === k && (n > 1 || k === 0))
            .map((i, k, a) => (
              <text
                key={i}
                className="tick"
                x={x(i)}
                y={HEIGHT - 6}
                textAnchor={a.length > 1 && k === 0 ? 'start' : k === a.length - 1 && a.length > 1 ? 'end' : 'middle'}
              >
                {i === n - 1 ? L.axisToday : formatAxis(points[i].day)}
              </text>
            ))}

          {active !== null && (
            <g className="cursor">
              <line x1={x(active)} x2={x(active)} y1={PAD.top} y2={base} />
              {shapes.map((s) => (
                <circle key={s.key} cx={x(active)} cy={y(tops[s.key][active])} r={4} fill={s.color} />
              ))}
            </g>
          )}
        </svg>
      )}

      {p && (
        <div
          className="chart-tip"
          style={{ left: tipLeft, top: PAD.top, transform: `translateX(${flip ? 'calc(-100% - 14px)' : '14px'})` }}
          aria-live="polite"
        >
          <div className="date">{active === n - 1 ? L.axisToday : formatTip(p.day)}</div>
          {BANDS.map((b) => (
            <div className="row" key={b.key}>
              <i style={{ background: b.color }} />
              <b>{p[b.key]}</b>
              <span>{labels[b.key]}</span>
            </div>
          ))}
          <div className="sum">{L.total(p.fresh + p.learning + p.known)}</div>
        </div>
      )}
    </div>
  );
}
