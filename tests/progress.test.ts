import { describe, expect, it } from 'vitest';
import { DAY, newSrs, schedule } from '../src/lib/fsrs';
import { bucketCounts, history } from '../src/lib/progress';
import { dayStart } from '../src/lib/queue';
import { DEFAULT_SETTINGS, STATE_INDEX, type Card, type Db, type Rating, type ReviewLog } from '../src/lib/types';

const NOW = new Date(2026, 11, 3, 15, 0).getTime();
const at = (daysAgo: number, hour = 12) => {
  const d = new Date(NOW);
  d.setDate(d.getDate() - daysAgo);
  d.setHours(hour, 0, 0, 0);
  return d.getTime();
};

function card(id: string, created: number): Card {
  return {
    id,
    word: id,
    article: null,
    pos: '',
    forms: '',
    ipa: '',
    definition: '',
    en: '',
    ru: '',
    example: '',
    note: '',
    topic: '',
    created,
    updated: created,
    srs: { fwd: newSrs(created) },
    srsAt: created,
  };
}

/** Answers a card the way the app does, logging each answer. */
function answer(db: Db, id: string, rating: Rating, t: number) {
  const c = db.cards.find((x) => x.id === id)!;
  const prev = c.srs.fwd;
  c.srs = { fwd: schedule(prev, rating, t, db.settings.retention, 1) };
  c.srsAt = t;
  db.log.push([t, id, 0, rating, STATE_INDEX[prev.state], 3000] as ReviewLog);
}

function emptyDb(): Db {
  return { version: 1, cards: [], log: [], settings: { ...DEFAULT_SETTINGS }, settingsAt: 0, deleted: {} };
}

describe('history', () => {
  it('replays answers into new → learning → known, ending at today’s real counts', () => {
    const db = emptyDb();
    db.cards.push(card('a', at(60)), card('b', at(60)), card('c', at(10)));
    // "a" is learned over two months: easy answers stretch its stability past three weeks
    answer(db, 'a', 3, at(59, 10));
    answer(db, 'a', 3, at(59, 11));
    answer(db, 'a', 4, at(55));
    answer(db, 'a', 4, at(40));
    // "b" was started once and is still being learned
    answer(db, 'b', 1, at(30));
    const points = history(db, at(60), NOW);

    expect(points).toHaveLength(61);
    expect(points[0]).toMatchObject({ fresh: 2, learning: 0, known: 0 });
    const last = points[points.length - 1];
    const real = bucketCounts(db.cards);
    expect(last).toMatchObject({ fresh: real.new, learning: real.learning, known: real.known });
    expect(real).toEqual({ new: 1, learning: 1, known: 1 });

    // "a" was in learning after its first day and became known with the easy answer on day 55
    const byDay = (d: number) => points.find((p) => p.day === dayStart(at(d)))!;
    expect(byDay(59)).toMatchObject({ fresh: 1, learning: 1, known: 0 });
    expect(byDay(56)).toMatchObject({ learning: 1, known: 0 });
    expect(byDay(55)).toMatchObject({ learning: 0, known: 1 });
    expect(byDay(30)).toMatchObject({ fresh: 0, learning: 1, known: 1 });
    // "c" only shows up once it was added
    const day11 = byDay(11);
    expect(day11.fresh + day11.learning + day11.known).toBe(2);
    // every day adds up to the words that existed then
    for (const p of points) expect(p.fresh + p.learning + p.known).toBe(p.day >= dayStart(at(10)) ? 3 : 2);
  });

  it('ignores deleted cards and reverse answers', () => {
    const db = emptyDb();
    db.cards.push(card('a', at(5)));
    db.log.push([at(4), 'gone', 0, 3, 0, 1000], [at(4), 'a', 1, 4, 0, 1000]);
    const points = history(db, at(5), NOW);
    expect(points.every((p) => p.fresh === 1 && p.learning === 0 && p.known === 0)).toBe(true);
  });

  it('puts a reset card back to new', () => {
    const db = emptyDb();
    db.cards.push(card('a', at(20)));
    answer(db, 'a', 4, at(19));
    answer(db, 'a', 4, at(12));
    db.cards[0].srs = { fwd: newSrs(at(6)) };
    db.cards[0].srsAt = at(6);
    const points = history(db, at(20), NOW);
    const byDay = (d: number) => points.find((p) => p.day === dayStart(at(d)))!;
    expect(byDay(15).fresh).toBe(0);
    expect(byDay(5).fresh).toBe(1);
    expect(points[points.length - 1].fresh).toBe(1);
  });

  it('starts the range on the requested day and counts older cards from the start', () => {
    const db = emptyDb();
    db.cards.push(card('old', at(400)), card('new', at(2)));
    const points = history(db, at(30), NOW);
    expect(points).toHaveLength(31);
    expect(points[0].fresh).toBe(1);
    expect(points[30].fresh).toBe(2);
    expect(points[30].day).toBe(dayStart(NOW));
    expect(points[1].day - points[0].day).toBe(DAY);
  });
});
