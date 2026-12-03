// Where the words are (new / learning / known) — today and on every past day.
// The past is rebuilt by replaying each card's answers through FSRS: a word's
// stability only changes when it's answered, so the replay is exact for
// everything but cards whose progress was reset.

import { DAY, newSrs, schedule } from './fsrs';
import { dayStart } from './queue';
import type { Card, Db, Rating, Srs } from './types';

/** "Known" means FSRS expects the word to survive three weeks without review. */
export const KNOWN_DAYS = 21;

export type Bucket = 'new' | 'learning' | 'known';

export function bucketOf(s: Srs): Bucket {
  if (s.state === 'new') return 'new';
  if (s.state === 'review' && s.stability >= KNOWN_DAYS) return 'known';
  return 'learning';
}

export const cardBucket = (c: Card) => bucketOf(c.srs.fwd);

export interface DayPoint {
  /** start of the study day */
  day: number;
  fresh: number;
  learning: number;
  known: number;
}

export type BucketCounts = Record<Bucket, number>;

export function bucketCounts(cards: Card[]): BucketCounts {
  const out: BucketCounts = { new: 0, learning: 0, known: 0 };
  for (const c of cards) out[cardBucket(c)]++;
  return out;
}

/** Moments a card changed bucket, oldest first; starts with its creation. */
function transitions(card: Card, answers: [number, Rating][], retention: number): [number, Bucket][] {
  const out: [number, Bucket][] = [[card.created, 'new']];
  const push = (t: number, b: Bucket) => {
    if (out[out.length - 1][1] !== b) out.push([Math.max(t, card.created), b]);
  };
  // A reset starts the card over, leaving older answers in the log: those
  // beyond the card's own count of answers happened before the reset.
  const resetAt = Math.max(0, answers.length - card.srs.fwd.reps);
  let s = newSrs(card.created);
  answers.forEach(([t, rating], i) => {
    if (i === resetAt && i > 0) {
      s = newSrs(t);
      push(t - 1, 'new');
    }
    s = schedule(s, rating, t, retention, 0);
    push(t, bucketOf(s));
  });
  if (resetAt > 0 && resetAt === answers.length) push(Math.max(card.srsAt ?? 0, answers[answers.length - 1][0] + 1), 'new');
  return out;
}

/**
 * One point per study day from `from` to today: how many of the current
 * words were new, in learning and known at the end of that day. Today's
 * point is the cards' actual state, so it always matches the other stats.
 */
export function history(db: Db, from: number, now: number, cards: Card[] = db.cards): DayPoint[] {
  const first = dayStart(from);
  const today = dayStart(now);
  const n = Math.max(1, Math.round((today - first) / DAY) + 1);
  // Day boundaries move with daylight saving time, so index days by their start.
  const starts: number[] = [];
  for (let i = 0; i < n; i++) starts.push(dayStart(first + i * DAY + DAY / 2));
  const indexOf = (t: number) => {
    if (t < first) return 0;
    let lo = 0;
    let hi = n - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (starts[mid] <= t) lo = mid;
      else hi = mid - 1;
    }
    return lo;
  };

  const ids = new Set(cards.map((c) => c.id));
  const answers = new Map<string, [number, Rating][]>();
  for (const [t, id, dir, rating] of db.log) {
    if (dir !== 0 || !ids.has(id)) continue;
    let list = answers.get(id);
    if (!list) answers.set(id, (list = []));
    list.push([t, rating]);
  }

  // Changes per day, added up afterwards.
  const delta = { new: new Array(n).fill(0), learning: new Array(n).fill(0), known: new Array(n).fill(0) };
  for (const card of cards) {
    const list = (answers.get(card.id) ?? []).sort((a, b) => a[0] - b[0]);
    const steps = transitions(card, list, db.settings.retention);
    let prev: Bucket | null = null;
    for (const [t, b] of steps) {
      if (t >= today) break; // today comes from the actual state below
      const i = indexOf(t);
      if (prev) delta[prev][i]--;
      delta[b][i]++;
      prev = b;
    }
    const current = cardBucket(card);
    if (prev !== current) {
      if (prev) delta[prev][n - 1]--;
      delta[current][n - 1]++;
    }
  }

  const out: DayPoint[] = [];
  let fresh = 0;
  let learning = 0;
  let known = 0;
  for (let i = 0; i < n; i++) {
    fresh += delta.new[i];
    learning += delta.learning[i];
    known += delta.known[i];
    out.push({ day: starts[i], fresh, learning, known });
  }
  return out;
}
