import { describe, expect, it } from 'vitest';
import { cardsFromCsv, toCsv } from '../src/lib/csv';
import { newSrs } from '../src/lib/fsrs';
import type { Card } from '../src/lib/types';

const card: Card = {
  id: 'x',
  word: 'Maus',
  article: 'die',
  pos: 'Substantiv',
  forms: 'Pl. die Mäuse',
  ipa: '',
  definition: 'EDV: Eingabegerät',
  en: 'mouse',
  ru: 'мышь, мышка',
  example: 'Klicke mit der *Maus*.',
  note: '',
  topic: 'Информатика',
  created: 1,
  updated: 1,
  srs: { fwd: newSrs(1) },
};

describe('csv', () => {
  it('keeps the topic through export and import', () => {
    const [back] = cardsFromCsv(toCsv([card]));
    expect(back.topic).toBe('Информатика');
    expect(back.ru).toBe('мышь, мышка');
  });

  it('reads files from before topics existed', () => {
    const [old] = cardsFromCsv('article,word,pos,forms,definition,en,ru,example,note\ndie,Bank,Substantiv,,,bench,скамейка,,');
    expect(old.word).toBe('Bank');
    expect(old.topic).toBe('');
  });
});
