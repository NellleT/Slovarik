import { useMemo, useState } from 'react';
import { BANDS, GrowthChart } from '../components/GrowthChart';
import { DAY } from '../lib/fsrs';
import { t } from '../lib/i18n';
import { bucketCounts, history, type BucketCounts } from '../lib/progress';
import { dayStart, forecast } from '../lib/queue';
import { useDb } from '../lib/store';
import type { Db } from '../lib/types';
import { openLibrary } from '../lib/ui';

const WEEKS = 26;
const FORECAST_DAYS = 30;

type Range = 'month' | 'quarter' | 'year' | 'all';
const RANGE_DAYS: Record<Exclude<Range, 'all'>, number> = { month: 30, quarter: 90, year: 365 };
/** A dictionary started yesterday still gets a two-week frame, so the start reads as a start. */
const MIN_DAYS = 14;


function dailyCounts(db: Db): Map<number, number> {
  const out = new Map<number, number>();
  for (const [t] of db.log) {
    const d = dayStart(t);
    out.set(d, (out.get(d) ?? 0) + 1);
  }
  return out;
}

function streak(days: Map<number, number>, now: number): number {
  let d = dayStart(now);
  if (!days.has(d)) d -= DAY; // today isn't over yet
  let n = 0;
  while (days.has(d)) {
    n++;
    d = dayStart(d - DAY / 2);
  }
  return n;
}

export function Stats() {
  const db = useDb();
  const now = Date.now();

  const s = useMemo(() => {
    const days = dailyCounts(db);
    const monthAgo = now - 30 * DAY;
    let reviewed = 0;
    let correct = 0;
    for (const [t, , , rating, before] of db.log) {
      if (t >= monthAgo && before === 2) {
        reviewed++;
        if (rating > 1) correct++;
      }
    }
    const b = bucketCounts(db.cards);
    return {
      days,
      streak: streak(days, now),
      accuracy: reviewed ? Math.round((correct / reviewed) * 100) : null,
      known: b.known,
      forecast: forecast(db, now, FORECAST_DAYS),
    };
  }, [db]);

  const L = t().stats;
  const dateFmt = new Intl.DateTimeFormat(t().locale, { day: 'numeric', month: 'long' });
  const monthFmt = new Intl.DateTimeFormat(t().locale, { month: 'short' });

  // Heatmap grid: columns are weeks (Mon–Sun), the last column holds today.
  const today = dayStart(now);
  const weekday = (new Date(today).getDay() + 6) % 7;
  const firstDay = today - (weekday + (WEEKS - 1) * 7) * DAY;
  const cells: { day: number; count: number; future: boolean }[] = [];
  for (let i = 0; i < WEEKS * 7; i++) {
    const day = dayStart(firstDay + i * DAY + DAY / 2);
    cells.push({ day, count: s.days.get(day) ?? 0, future: day > today });
  }
  const max = Math.max(1, ...cells.map((c) => c.count));
  const level = (n: number) => (n === 0 ? 0 : Math.min(4, Math.ceil((n / max) * 4)));
  const total = cells.reduce((a, c) => a + c.count, 0);

  const months: { col: number; label: string }[] = [];
  for (let w = 0; w < WEEKS; w++) {
    const d = new Date(cells[w * 7].day);
    const prev = w > 0 ? new Date(cells[(w - 1) * 7].day) : null;
    if (!prev || prev.getMonth() !== d.getMonth()) months.push({ col: w, label: monthFmt.format(d).replace('.', '') });
  }
  // A month that only has its last days in the first column would crowd the next label.
  if (months.length > 1 && months[1].col - months[0].col < 3) months.shift();

  const fmax = Math.max(1, ...s.forecast);
  const cardsTotal = db.cards.length;

  return (
    <div className="page">
      <div className="page-head">
        <h1 className="page-title">{L.title}</h1>
      </div>

      <div className="tiles">
        <div className="tile">
          <div className="value">{cardsTotal}</div>
          <div className="label">{L.words(cardsTotal)}</div>
        </div>
        <div className="tile">
          <div className="value">{s.known}</div>
          <div className="label">{L.known}</div>
        </div>
        <div className="tile">
          <div className="value">{s.streak}</div>
          <div className="label">{L.streak(s.streak)}</div>
        </div>
        <div className="tile">
          <div className="value">{s.accuracy === null ? '—' : `${s.accuracy}%`}</div>
          <div className="label">{L.accuracy}</div>
        </div>
      </div>

      {cardsTotal > 0 && <Growth db={db} now={now} />}
      <Topics db={db} />

      <section className="panel">
        <div className="panel-head">
          <h2>{L.activity}</h2>
          <span>{L.answers(total)}</span>
        </div>
        <div className="months" style={{ gridTemplateColumns: `repeat(${WEEKS}, 1fr)` }}>
          {months.map((m) => (
            <span key={m.col} style={{ gridColumn: m.col + 1 }}>
              {m.label}
            </span>
          ))}
        </div>
        <div className="heatmap" style={{ gridTemplateColumns: `repeat(${WEEKS}, 1fr)` }}>
          {cells.map((c) => (
            <i
              key={c.day}
              data-l={level(c.count)}
              data-future={c.future || undefined}
              title={c.future ? undefined : `${dateFmt.format(c.day)}: ${L.answers(c.count)}`}
            />
          ))}
        </div>
        <div className="legend">
          <span>{L.less}</span>
          {[0, 1, 2, 3, 4].map((l) => (
            <i key={l} style={{ background: `var(--heat-${l})` }} />
          ))}
          <span>{L.more}</span>
        </div>
      </section>

      <section className="panel">
        <div className="panel-head">
          <h2>{L.forecast}</h2>
          <span>{L.forecastNote}</span>
        </div>
        <div className="bars">
          {s.forecast.map((n, i) => (
            <div
              key={i}
              className={`bar ${i === 0 ? 'today' : ''}`}
              style={{ height: `${(n / fmax) * 100}%` }}
            >
              <span className="tip">
                {i === 0 ? L.axisToday : dateFmt.format(today + i * DAY + DAY / 2)}: {n}
              </span>
            </div>
          ))}
        </div>
        <div className="axis">
          <span>{L.axisToday}</span>
          <span>{L.axis2w}</span>
          <span>{L.axisMonth}</span>
        </div>
      </section>

    </div>
  );
}

function Growth({ db, now }: { db: Db; now: number }) {
  const first = useMemo(() => Math.min(now, ...db.cards.map((c) => c.created)), [db.cards, now]);
  const span = Math.round((dayStart(now) - dayStart(first)) / DAY);
  const ranges = (Object.keys(RANGE_DAYS) as Exclude<Range, 'all'>[]).filter((r) => RANGE_DAYS[r] < span);
  const [range, setRange] = useState<Range>(() => (span > 365 ? 'year' : 'all'));
  const shown: Range = range === 'all' || ranges.includes(range) ? range : 'all';
  const days = shown === 'all' ? Math.max(span, MIN_DAYS - 1) : RANGE_DAYS[shown];
  const from = dayStart(now) - days * DAY + DAY / 2;

  const points = useMemo(() => history(db, from, now), [db, from, now]);
  const L = t().stats;
  const axisFmt = new Intl.DateTimeFormat(
    t().locale,
    days > 300 ? { month: 'short', year: 'numeric' } : { day: 'numeric', month: 'short' },
  );
  const tipFmt = new Intl.DateTimeFormat(t().locale, { day: 'numeric', month: 'long', year: days > 300 ? 'numeric' : undefined });
  const a = points[0];
  const z = points[points.length - 1];
  const gained = z.known - a.known;
  const added = z.fresh + z.learning + z.known - (a.fresh + a.learning + a.known);
  const labels = { known: L.learned, learning: L.learning, fresh: L.fresh };

  return (
    <section className="panel">
      <div className="panel-head">
        <h2>{L.growth}</h2>
        {ranges.length > 0 && (
          <div className="segmented small" role="group" aria-label={L.range}>
            {[...ranges, 'all' as const].map((r) => (
              <button key={r} aria-pressed={shown === r} onClick={() => setRange(r)}>
                {L.ranges[r]}
              </button>
            ))}
          </div>
        )}
      </div>
      <GrowthChart
        points={points}
        formatAxis={(d) => axisFmt.format(d).replace('.', '')}
        formatTip={(d) => tipFmt.format(d)}
      />
      <div className="growth-foot">
        <div className="split-legend">
          {BANDS.map((b) => (
            <span key={b.key}>
              <i className="swatch" style={{ background: b.color }} /> {labels[b.key]} <b>{z[b.key]}</b>
            </span>
          ))}
        </div>
        <span className="delta">
          {[gained > 0 && L.deltaKnown(gained), added > 0 && L.deltaAdded(added)].filter(Boolean).join(' · ')}
        </span>
      </div>
    </section>
  );
}

function Topics({ db }: { db: Db }) {
  const rows = useMemo(() => {
    const groups = new Map<string, Db['cards']>();
    for (const c of db.cards) {
      const list = groups.get(c.topic);
      if (list) list.push(c);
      else groups.set(c.topic, [c]);
    }
    return [...groups.entries()]
      .map(([topic, cards]) => ({ topic, total: cards.length, ...bucketCounts(cards) }))
      .sort((a, b) => Number(!a.topic) - Number(!b.topic) || b.total - a.total || a.topic.localeCompare(b.topic));
  }, [db.cards]);
  if (!rows.some((r) => r.topic)) return null;
  const L = t().stats;
  const labels = { known: L.learned, learning: L.learning, fresh: L.fresh };
  const count = (r: BucketCounts, key: (typeof BANDS)[number]['key']) => (key === 'fresh' ? r.new : r[key]);

  return (
    <section className="panel">
      <div className="panel-head">
        <h2>{L.topics}</h2>
      </div>
      <ul className="topic-rows">
        {rows.map((r) => {
          const name = r.topic || t().topic.none;
          return (
            <li key={r.topic}>
              <button
                onClick={() => openLibrary(r.topic)}
                title={`${L.openTopic(name)}\n${BANDS.map((b) => `${labels[b.key]}: ${count(r, b.key)}`).join(' · ')}`}
              >
                <span className={`name ${r.topic ? '' : 'none'}`}>{name}</span>
                <span className="meter" aria-hidden="true">
                  {BANDS.map((b) =>
                    count(r, b.key) > 0 ? <i key={b.key} style={{ flex: count(r, b.key), background: b.color }} /> : null,
                  )}
                </span>
                <span className="num">{L.topicOf(r.known, r.total)}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
