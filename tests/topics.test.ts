import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { fieldsFrom, type LookupResult } from '../src/lib/lookup';
import { isKnownTopic, pickSense, topicKeys, topicSuggestions } from '../src/lib/topics';
import { parsePage } from '../src/lib/wikitext';

// Shortened pages in Wiktionary's layout, written for these tests.
const MAUS = `== Maus ({{Sprache|Deutsch}}) ==
=== {{Wortart|Substantiv|Deutsch}}, {{f}} ===

{{Deutsch Substantiv Übersicht
|Genus=f
|Nominativ Singular=Maus
|Nominativ Plural=Mäuse
|Genitiv Singular=Maus
}}

{{Bedeutungen}}
:[1] {{K|Zoologie}} kleines [[Nagetier]] mit langem Schwanz
:[2] {{K|EDV}} [[Eingabegerät]], mit dem man den [[Zeiger]] auf dem [[Bildschirm]] bewegt

{{Beispiele}}
:[1] Die Katze hat eine ''Maus'' gefangen.
:[2] Klicke mit der ''Maus'' auf das Symbol.

==== {{Übersetzungen}} ====
{{Ü-Tabelle|1|G=Nagetier|Ü-Liste=
*{{en}}: {{Ü|en|mouse}}
*{{ru}}: {{Ü|ru|мышь}}
}}
{{Ü-Tabelle|2|G=Eingabegerät|Ü-Liste=
*{{en}}: {{Ü|en|mouse}}
*{{ru}}: {{Ü|ru|мышь}}, {{Ü|ru|мышка}}
}}
`;

const SPEICHER = `== Speicher ({{Sprache|Deutsch}}) ==
=== {{Wortart|Substantiv|Deutsch}}, {{m}} ===

{{Deutsch Substantiv Übersicht
|Genus=m
|Nominativ Singular=Speicher
|Nominativ Plural=Speicher
|Genitiv Singular=Speichers
}}

{{Bedeutungen}}
:[1] [[Gebäude]] zur [[Lagerung]] von [[Vorrat|Vorräten]]
:[2] {{K|landschaftlich}} [[Dachboden]]
:[3] {{K|EDV}} Teil eines [[Computer]]s, der [[Daten]] aufbewahrt

{{Beispiele}}
:[1] Das Getreide lagert im ''Speicher''.
:[2] Die alten Möbel stehen auf dem ''Speicher''.
:[3] Der ''Speicher'' meines Laptops ist voll.

==== {{Übersetzungen}} ====
{{Ü-Tabelle|Ü-Liste=
*{{en}}: [1] {{Ü|en|storehouse}}; [2] {{Ü|en|attic}}; [3] {{Ü|en|memory}}, {{Ü|en|storage}}
*{{ru}}: [1] {{Ü|ru|склад}}; [2] {{Ü|ru|чердак}}; [3] {{Ü|ru|память}}
}}
`;

const readFixture = (name: string) => readFileSync(new URL(`./fixtures/${name}.wiki`, import.meta.url), 'utf8');

const result = (wikitext: string, topic: string, patch: Partial<LookupResult> = {}): LookupResult => {
  const entries = parsePage(wikitext).entries;
  const articleHint = patch.articleHint ?? null;
  return {
    query: entries[0].word,
    title: entries[0].word,
    entries,
    baseFrom: null,
    machine: { en: '', ru: '' },
    articleHint,
    reflexive: false,
    topic,
    pick: pickSense(entries, topicKeys(topic), articleHint),
    ...patch,
  };
};

describe('topics', () => {
  it('recognises built-in topics in any interface language and by common aliases', () => {
    for (const name of ['Информатика', 'informatik', 'Computing', 'IT', 'программирование', ' Computer  science ']) {
      expect(isKnownTopic(name)).toBe(true);
    }
    expect(isKnownTopic('Еда и кухня')).toBe(true);
    expect(isKnownTopic('food and cooking')).toBe(true);
    expect(isKnownTopic('Мои слова')).toBe(false);
  });

  it('uses a German topic of one’s own as a keyword, but not a Russian one', () => {
    expect(topicKeys('Jagd')).toEqual(['Jagd']);
    expect(topicKeys('Мои слова')).toEqual([]);
    expect(topicKeys('')).toEqual([]);
  });

  it('picks the computer meaning, its translations and example for "Informatik"', () => {
    const f = fieldsFrom(result(MAUS, 'Информатика'));
    expect(f.definition).toMatch(/^EDV: Eingabegerät/);
    expect(f.ru).toBe('мышь, мышка');
    expect(f.example).toBe('Klicke mit der *Maus* auf das Symbol.');
    expect(f.topic).toBe('Информатика');

    const s = fieldsFrom(result(SPEICHER, 'IT'));
    expect(s.en).toBe('memory, storage');
    expect(s.ru).toBe('память');
    expect(s.example).toContain('Laptops');
  });

  it('keeps the first meaning without a topic or when nothing matches', () => {
    expect(fieldsFrom(result(SPEICHER, '')).ru).toBe('склад');
    const r = result(SPEICHER, 'Sport');
    expect(r.pick).toEqual({ entry: 0, sense: 0, byTopic: false });
    expect(fieldsFrom(r).ru).toBe('склад');
  });

  it('chooses among homonyms, but an article the user typed wins', () => {
    const bank = parsePage(readFixture('Bank')).entries;
    // die Bank (bench) comes first; the money one is the second entry
    expect(pickSense(bank, topicKeys('Финансы')).entry).toBe(1);
    expect(pickSense(bank, topicKeys('Sport'), 'die').entry).toBe(0);
    expect(pickSense(bank, topicKeys('Sport')).sense).toBe(5);
  });

  it('matches stems at word starts, not inside unrelated words', () => {
    const keys = topicKeys('Recht');
    expect(keys.length).toBeGreaterThan(1);
    const entry = parsePage(`== Feld ({{Sprache|Deutsch}}) ==
=== {{Wortart|Substantiv|Deutsch}}, {{n}} ===
{{Bedeutungen}}
:[1] ein [[Rechteck]] auf dem Papier
:[2] {{K|Recht}} Bereich, für den ein [[Gericht]] zuständig ist
`).entries;
    expect(pickSense(entry, keys).sense).toBe(1);
  });

  it('suggests the topics already in use first, then the built-in ones', () => {
    const list = topicSuggestions(['Reise A1', 'Информатика', 'Reise A1']);
    expect(list[0]).toBe('Reise A1');
    expect(list[1]).toBe('Информатика');
    // "Informatik" in another language is the same built-in topic, so it's not offered twice
    expect(list.filter((x) => isKnownTopic(x) && topicKeys(x) === topicKeys('Informatik'))).toHaveLength(1);
  });
});
