import { describe, expect, it } from 'vitest';
import { clickSelect, toggleAll } from '../src/lib/selection';

const order = ['a', 'b', 'c', 'd', 'e'];
const set = (...ids: string[]) => new Set(ids);
const sorted = (s: Set<string>) => [...s].sort();

describe('clickSelect', () => {
  it('toggles a single word', () => {
    expect(sorted(clickSelect(set(), order, 'b', null, false))).toEqual(['b']);
    expect(sorted(clickSelect(set('b', 'c'), order, 'b', 'c', false))).toEqual(['c']);
  });

  it('Shift+click selects everything between the anchor and the word, both ways', () => {
    expect(sorted(clickSelect(set('b'), order, 'd', 'b', true))).toEqual(['b', 'c', 'd']);
    expect(sorted(clickSelect(set('d'), order, 'a', 'd', true))).toEqual(['a', 'b', 'c', 'd']);
  });

  it('Shift+click on a ticked word clears the range', () => {
    expect(sorted(clickSelect(set('a', 'b', 'c', 'd', 'e'), order, 'd', 'b', true))).toEqual(['a', 'e']);
  });

  it('keeps words outside the range as they were', () => {
    expect(sorted(clickSelect(set('a', 'x'), order, 'e', 'c', true))).toEqual(['a', 'c', 'd', 'e', 'x']);
  });

  it('falls back to a single toggle when the anchor is no longer shown', () => {
    expect(sorted(clickSelect(set(), order, 'c', 'gone', true))).toEqual(['c']);
    expect(sorted(clickSelect(set(), order, 'c', null, true))).toEqual(['c']);
  });

  it('does not change the set it was given', () => {
    const s = set('a');
    clickSelect(s, order, 'b', 'a', true);
    expect(sorted(s)).toEqual(['a']);
  });
});

describe('toggleAll', () => {
  it('selects all shown words when some are missing, keeping hidden ones', () => {
    expect(sorted(toggleAll(set('b', 'x'), order))).toEqual(['a', 'b', 'c', 'd', 'e', 'x']);
  });

  it('clears the shown words when all are selected, keeping hidden ones', () => {
    expect(sorted(toggleAll(set(...order, 'x'), order))).toEqual(['x']);
  });

  it('does nothing on an empty list', () => {
    expect(sorted(toggleAll(set('x'), []))).toEqual(['x']);
  });
});
