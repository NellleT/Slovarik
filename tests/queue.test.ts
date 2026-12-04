import { describe, expect, it } from 'vitest';
import { DAY, MINUTE, newSrs, schedule } from '../src/lib/fsrs';
import {
  activeTopic,
  buildQueue,
  dayStart,
  itemKey,
  newPerFreshDay,
  nextItem,
  topicsInUse,
  totalNewLimit,
} from '../src/lib/queue';
import { DEFAULT_SETTINGS, type Card, type Db } from '../src/lib/types';

const NOW = new Date('2026-03-02T10:00:00').getTime();

function card(id: string, created: number): Card {
  return {
    id,
    created,
    updated: created,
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
    srs: { fwd: newSrs(created) },
  };
}

const db = (cards: Card[], patch: Partial<Db['settings']> = {}): Db => ({
  version: 1,
  cards,
  log: [],
  settings: { ...DEFAULT_SETTINGS, ...patch },
});

describe('queue', () => {
  it('rolls the day over at 4:00', () => {
    const night = new Date('2026-03-02T02:00:00').getTime();
    expect(new Date(dayStart(night)).getDate()).toBe(1);
    expect(new Date(dayStart(NOW)).getHours()).toBe(4);
  });

  it('respects the daily new card limit', () => {
    const cards = Array.from({ length: 30 }, (_, i) => card(`c${i}`, NOW - 1000 + i));
    const r = nextItem(db(cards, { newPerDay: 5 }), NOW, null);
    expect(r.counts.fresh).toBe(5);
    expect(r.item?.card.id).toBe('c0');
  });

  it('shows due learning cards first and waits for future ones', () => {
    const a = card('a', NOW - 5000);
    a.srs.fwd = schedule(a.srs.fwd, 3, NOW - 11 * MINUTE, 0.9, 1);
    const b = card('b', NOW - 4000);
    expect(nextItem(db([b, a]), NOW, null).item?.card.id).toBe('a');

    const c = card('c', NOW);
    c.srs.fwd = schedule(c.srs.fwd, 3, NOW, 0.9, 1); // due in 10 min
    const r = nextItem(db([c], { newPerDay: 0 }), NOW - 30 * MINUTE + 10 * MINUTE, null);
    expect(r.item).toBeNull();
    expect(r.waitUntil).toBe(c.srs.fwd.due);
  });

  it('adds reverse cards only after the forward card graduated', () => {
    const a = card('a', NOW - 10 * DAY);
    const reverse = db([a], { reverse: true });
    expect(nextItem(reverse, NOW, null).counts.fresh).toBe(1);
    a.srs.fwd = { ...a.srs.fwd, state: 'review', due: NOW + 3 * DAY, stability: 3, difficulty: 5, last: NOW };
    const r = nextItem(db([a], { reverse: true }), NOW, null);
    expect(r.item && itemKey(r.item)).toBe('a:rev');
  });
});

describe('topics', () => {
  // 10 new words of computing, 10 without a topic, 3 of law; created in that order.
  const t = (id: string, topic: string, i: number) => ({ ...card(id, NOW - 10_000 + i), topic });
  const words = [
    ...Array.from({ length: 10 }, (_, i) => t(`it${i}`, 'Informatik', i)),
    ...Array.from({ length: 10 }, (_, i) => t(`gen${i}`, '', 100 + i)),
    ...Array.from({ length: 3 }, (_, i) => t(`law${i}`, 'Recht', 200 + i)),
  ];
  const fresh = (d: Db, topic: string | null = null) => buildQueue(d, NOW, topic).fresh.map((i) => i.card.id);
  /** n new words of these cards answered today, earlier than NOW */
  const answered = (d: Db, ids: string[]): Db => ({
    ...d,
    log: ids.map((id, i) => [dayStart(NOW) + 1000 + i, id, 0, 3, 0, 5000]),
  });

  it('a shared limit takes the oldest new words of all topics', () => {
    expect(fresh(db(words, { newPerDay: 12 }))).toEqual([...words.slice(0, 12).map((c) => c.id)]);
  });

  it('a chosen topic shows only its words, still under the shared limit', () => {
    const d = db(words, { newPerDay: 4 });
    expect(fresh(d, 'Recht')).toEqual(['law0', 'law1', 'law2']);
    expect(fresh(d, '')).toEqual(['gen0', 'gen1', 'gen2', 'gen3']);
    // 3 new words already today, from another topic: one left for this one.
    expect(fresh(answered(d, ['it0', 'it1', 'it2']), '')).toEqual(['gen0']);
  });

  it('per-topic limits: each topic brings its own number of new words', () => {
    const d = db(words, { perTopic: true, newPerDay: 15, topicNew: { Informatik: 2, '': 10 } });
    const ids = fresh(d);
    expect(ids.filter((id) => id.startsWith('it'))).toEqual(['it0', 'it1']);
    expect(ids.filter((id) => id.startsWith('gen'))).toHaveLength(10);
    // A topic with no limit of its own falls back to newPerDay.
    expect(ids.filter((id) => id.startsWith('law'))).toHaveLength(3);
    expect(nextItem(d, NOW, null).counts.fresh).toBe(15);
    expect(totalNewLimit(d)).toBe(2 + 10 + 15);
    expect(newPerFreshDay(d)).toBe(2 + 10 + 3);
  });

  it('per-topic limits count what each topic already brought in today', () => {
    const d = answered(db(words, { perTopic: true, topicNew: { Informatik: 2, '': 3 } }), ['it0', 'gen0', 'gen1']);
    // it0 is no longer new in a real run; here only the log matters.
    expect(fresh(d, 'Informatik')).toEqual(['it0']);
    expect(fresh(d, '')).toEqual(['gen0']);
  });

  it('a limit of 0 pauses a topic', () => {
    const d = db(words, { perTopic: true, topicNew: { Informatik: 0, '': 0, Recht: 1 } });
    expect(fresh(d)).toEqual(['law0']);
  });

  it('lists topics by size with no-topic last, and forgets a topic nobody has', () => {
    expect(topicsInUse(db(words))).toEqual(['Informatik', 'Recht', '']);
    expect(activeTopic(db(words), 'Recht')).toBe('Recht');
    expect(activeTopic(db(words), '')).toBe('');
    expect(activeTopic(db(words), 'Medizin')).toBeNull();
    expect(activeTopic(db(words), null)).toBeNull();
  });

  it('nextItem with a topic never picks a card of another topic', () => {
    const d = db(words, { newPerDay: 50 });
    const r = nextItem(d, NOW, null, 'Recht');
    expect(r.item?.card.id).toBe('law0');
    expect(r.counts.fresh).toBe(3);
  });
});
