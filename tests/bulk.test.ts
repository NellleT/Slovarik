import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { newSrs, schedule } from '../src/lib/fsrs';
import { mergeDb } from '../src/lib/merge';
import {
  applySynced,
  deleteCards,
  getDb,
  normalizeDb,
  resetCards,
  restoreCards,
  revertCards,
  updateCard,
  updateCards,
} from '../src/lib/store';
import { DEFAULT_SETTINGS, type Card, type Db } from '../src/lib/types';

vi.mock('../src/lib/storage', () => ({ saveRaw: vi.fn(), loadRaw: vi.fn() }));

const T = new Date('2026-03-02T10:00:00').getTime();

function card(id: string, patch: Partial<Card> = {}): Card {
  return {
    id,
    word: id,
    article: null,
    pos: '',
    forms: '',
    ipa: '',
    definition: '',
    en: '',
    ru: `ru-${id}`,
    example: '',
    note: '',
    topic: '',
    created: T,
    updated: T,
    srs: { fwd: newSrs(T) },
    srsAt: T,
    ...patch,
  };
}

/** A card answered twice, so it has real progress. */
function learned(id: string, patch: Partial<Card> = {}): Card {
  const s1 = schedule(newSrs(T), 3, T, 0.9, 1);
  const s2 = schedule(s1, 3, T + 86_400_000, 0.9, 2);
  return card(id, { srs: { fwd: s2 }, srsAt: T + 86_400_000, ...patch });
}

const dbOf = (cards: Card[]): Db => ({
  version: 1,
  cards,
  log: [],
  settings: { ...DEFAULT_SETTINGS },
  settingsAt: 0,
  deleted: {},
});

const byId = (id: string) => getDb().cards.find((c) => c.id === id)!;
const NOW = T + 10 * 86_400_000;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  applySynced(dbOf([learned('a', { topic: 'Alt' }), learned('b'), card('c'), card('d', { topic: 'Keep' })]));
});

afterEach(() => vi.useRealTimers());

describe('normalizeDb settings', () => {
  it('reads a file from before per-topic limits', () => {
    const s = normalizeDb({ cards: [], settings: { newPerDay: 7 } }).settings;
    expect(s.newPerDay).toBe(7);
    expect(s.perTopic).toBe(false);
    expect(s.topicNew).toEqual({});
  });

  it('keeps valid per-topic limits and drops broken ones', () => {
    const s = normalizeDb({
      settings: { perTopic: 'yes', topicNew: { Informatik: 2, '': '10', bad: -1, worse: 'x', big: 5000 } },
    }).settings;
    expect(s.perTopic).toBe(false);
    expect(s.topicNew).toEqual({ Informatik: 2, '': 10, big: 999 });
    expect(normalizeDb({ settings: { perTopic: true, topicNew: null } }).settings).toMatchObject({ perTopic: true, topicNew: {} });
  });
});

describe('updateCards', () => {
  it('sets the topic on the chosen cards and keeps their progress', () => {
    const progress = byId('a').srs;
    const before = updateCards(['a', 'b', 'c'], { topic: ' Informatik ' });
    expect(before.map((c) => c.id)).toEqual(['a', 'b', 'c']);
    for (const id of ['a', 'b', 'c']) {
      expect(byId(id).topic).toBe('Informatik');
      expect(byId(id).updated).toBe(NOW);
    }
    expect(byId('a').srs).toEqual(progress);
    expect(byId('a').srsAt).toBe(T + 86_400_000);
    expect(byId('a').ru).toBe('ru-a');
    expect(byId('d').topic).toBe('Keep');
    expect(byId('d').updated).toBe(T);
  });

  it('ignores ids that do not exist', () => {
    expect(updateCards(['nope'], { topic: 'X' })).toEqual([]);
    expect(getDb().cards.every((c) => c.topic !== 'X')).toBe(true);
  });

  it('wins over the older copy on sync, progress from the other side still merges', () => {
    const remote = dbOf([learned('a', { topic: 'Alt' })]);
    updateCards(['a'], { topic: 'Informatik' });
    const merged = mergeDb(getDb(), remote);
    expect(merged.cards.find((c) => c.id === 'a')!.topic).toBe('Informatik');
  });
});

describe('revertCards', () => {
  it('puts the old topics back, one per card, and nothing else', () => {
    const before = updateCards(['a', 'b'], { topic: 'Informatik' });
    vi.setSystemTime(NOW + 1000);
    updateCard('b', { note: 'edited meanwhile' });
    vi.setSystemTime(NOW + 2000);
    revertCards(before, 'topic');
    expect(byId('a').topic).toBe('Alt');
    expect(byId('b').topic).toBe('');
    expect(byId('b').note).toBe('edited meanwhile');
    expect(byId('a').updated).toBe(NOW + 2000);
  });

  it('puts the progress back after a reset', () => {
    const progress = byId('a').srs;
    const before = resetCards(['a']);
    expect(byId('a').srs.fwd.state).toBe('new');
    expect(byId('a').srs.fwd.reps).toBe(0);
    vi.setSystemTime(NOW + 1000);
    revertCards(before, 'progress');
    expect(byId('a').srs).toEqual(progress);
    expect(byId('a').srsAt).toBe(NOW + 1000);
  });
});

describe('resetCards', () => {
  it('makes the chosen cards new and leaves their text and the others alone', () => {
    const other = byId('b').srs;
    resetCards(['a']);
    expect(byId('a').srs).toEqual({ fwd: newSrs(NOW) });
    expect(byId('a').srsAt).toBe(NOW);
    expect(byId('a').topic).toBe('Alt');
    expect(byId('b').srs).toEqual(other);
  });
});

describe('deleteCards / restoreCards', () => {
  it('deletes the chosen cards and remembers when', () => {
    const gone = deleteCards(['a', 'c']);
    expect(gone.map((c) => c.id)).toEqual(['a', 'c']);
    expect(getDb().cards.map((c) => c.id)).toEqual(['b', 'd']);
    expect(getDb().deleted).toEqual({ a: NOW, c: NOW });
  });

  it('brings them back with progress and in their old place', () => {
    const progress = byId('a').srs;
    const gone = deleteCards(['a', 'c']);
    vi.setSystemTime(NOW + 1000);
    restoreCards(gone);
    expect(getDb().cards.map((c) => c.id).sort()).toEqual(['a', 'b', 'c', 'd']);
    expect(byId('a').srs).toEqual(progress);
    expect(getDb().deleted).toEqual({});
    // Newer than the deletion, so another device that saw it doesn't drop the card.
    expect(byId('a').updated).toBe(NOW + 1000);
  });

  it('restoring twice does not duplicate cards', () => {
    const gone = deleteCards(['a']);
    restoreCards(gone);
    restoreCards(gone);
    expect(getDb().cards.filter((c) => c.id === 'a')).toHaveLength(1);
  });
});
