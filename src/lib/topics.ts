// Topics (categories) for words. A topic is a free-form label on the card;
// for the built-in ones Slovarik also knows which Wiktionary meanings belong
// to it, so a word added under "Informatik" gets the computer sense of
// "Maus" or "Speicher" — with that sense's translations and example.

import { lang, type Lang } from './i18n';
import type { Article, Entry, Sense } from './wikitext';

interface Preset {
  name: Record<Lang, string>;
  /** other spellings people type for the same topic */
  aliases: string[];
  /**
   * Words that mark a meaning as belonging to the topic: Wiktionary context
   * labels ({{K|EDV}}) and words from definitions and examples.
   * "Daten" matches at the start of a word (Datenbank), "~daten" anywhere
   * (Nutzerdaten), "=Tor" only the whole word, "Med." the abbreviation.
   */
  keys: string[];
}

const PRESETS: Preset[] = [
  {
    name: { ru: 'Информатика', en: 'Computing', de: 'Informatik' },
    aliases: ['it', 'ит', 'айти', 'компьютеры', 'компьютер', 'программирование', 'computer', 'computers', 'computer science', 'programming', 'edv', 'computer und internet'],
    keys: [
      'EDV', 'Informatik', 'Computer', '~computer', 'Programmier', 'Software', 'Hardware', 'Internet', 'Daten', '~daten',
      'Datei', 'Netzwerk', 'Rechner', '~rechner', 'Betriebssystem', 'digital', 'Server', 'Benutzer', 'Bildschirm',
      'Tastatur', 'Speicher', '~speicher', 'online', 'Code', 'Algorithm', 'Datenbank', 'Webseite', 'Website', 'Browser',
      'Prozessor', 'Bit', 'Byte', 'Kryptograf', 'Kryptograph', 'Programmiersprache',
    ],
  },
  {
    name: { ru: 'Медицина', en: 'Medicine', de: 'Medizin' },
    aliases: ['медицина', 'здоровье', 'тело', 'medicine', 'health', 'body', 'gesundheit', 'körper'],
    keys: [
      'Medizin', 'medizinisch', 'Med.', 'Anatomie', 'Krankheit', '~krankheit', 'krank', 'Patient', 'Arzt', 'Ärzt',
      'Therapie', 'Pharma', 'Körper', '~körper', 'Chirurg', 'Gesundheit', 'Symptom', 'Entzündung', 'Blut', 'Medikament',
      'Krankenhaus', 'Zahn', 'Muskel', 'Knochen', 'Haut', 'Infektion',
    ],
  },
  {
    name: { ru: 'Экономика и финансы', en: 'Business & finance', de: 'Wirtschaft und Finanzen' },
    aliases: ['экономика', 'финансы', 'бизнес', 'деньги', 'business', 'finance', 'economy', 'economics', 'money', 'wirtschaft', 'finanzen', 'geld'],
    keys: [
      'Wirtschaft', '~wirtschaft', 'Wirtsch.', 'Finanz', 'Bankwesen', 'Handel', 'Geld', '~geld', 'kaufmänn', 'Börse',
      'Steuer', 'Buchhalt', 'Unternehmen', 'Firma', 'Kunde', 'Markt', 'Kapital', 'Zins', 'Kredit', 'Konto', 'Ökonom',
      'Versicherung', 'Aktie', 'Preis', 'Zahlung', 'bezahl',
    ],
  },
  {
    name: { ru: 'Право', en: 'Law', de: 'Recht' },
    aliases: ['право', 'юриспруденция', 'закон', 'law', 'legal', 'jura', 'rechtswesen', 'justiz'],
    keys: [
      'Rechtswesen', 'Rechtssprache', 'Rechtsw.', 'juristisch', 'Jura', 'Gericht', '~gericht', 'Gesetz', '~gesetz',
      'Vertrag', 'Klage', 'Anklage', 'Anwalt', 'Strafrecht', 'Zivilrecht', 'Urteil', 'Justiz', 'rechtlich', '~rechtlich',
      'Behörde', 'Polizei', 'Verbrechen',
    ],
  },
  {
    name: { ru: 'Политика и общество', en: 'Politics & society', de: 'Politik und Gesellschaft' },
    aliases: ['политика', 'общество', 'politics', 'society', 'politik', 'gesellschaft'],
    keys: [
      'Politik', 'politisch', 'Staat', '~staatlich', 'Parlament', 'Regierung', 'Partei', 'Wahl', 'Bundestag', 'Minister',
      'Demokratie', 'Gesellschaft', 'Verwaltung', 'Bürger', 'Militär', 'Soziologie',
    ],
  },
  {
    name: { ru: 'Спорт', en: 'Sport', de: 'Sport' },
    aliases: ['спорт', 'sports', 'фитнес', 'fitness'],
    keys: [
      'Sport', '~sport', 'Fußball', 'Spiel', 'Mannschaft', 'Spieler', 'Wettkampf', 'Turnier', 'Training', 'Athlet',
      'Olymp', 'Schach', '=Tor', '=Ball', 'Ballspiel', 'Schiedsrichter',
    ],
  },
  {
    name: { ru: 'Еда и кухня', en: 'Food & cooking', de: 'Essen und Küche' },
    aliases: ['еда', 'кухня', 'кулинария', 'готовка', 'продукты', 'food', 'cooking', 'kitchen', 'cuisine', 'essen', 'küche', 'kochen', 'gastronomie'],
    keys: [
      'Gastronomie', 'Gastr.', 'Kochkunst', 'Küche', 'Koch', '~kochen', 'Speise', 'Lebensmittel', 'Nahrung', 'Essen',
      'Getränk', 'Gewürz', 'backen', 'Gebäck', 'Obst', 'Gemüse', 'Fleisch', 'Frucht', 'Mahlzeit', 'Zutat', 'Restaurant',
      'Teig', 'Soße', 'Sauce', 'essbar', 'schmeck',
    ],
  },
  {
    name: { ru: 'Путешествия и транспорт', en: 'Travel & transport', de: 'Reisen und Verkehr' },
    aliases: ['путешествия', 'туризм', 'транспорт', 'отпуск', 'travel', 'transport', 'tourism', 'holiday', 'reise', 'reisen', 'verkehr', 'urlaub'],
    keys: [
      'Reise', '~reise', 'Tourismus', 'Tourist', 'Urlaub', 'Verkehr', '~verkehr', 'Eisenbahn', 'Bahn', 'Luftfahrt',
      'Flug', '~flug', 'Hotel', 'Fahrzeug', '~fahrzeug', '=Auto', 'Automobil', 'Kfz', 'Schiff', 'Seefahrt', 'Straße',
      'Gepäck', 'Fahrkarte', 'Fahrgast', 'Passagier',
    ],
  },
  {
    name: { ru: 'Природа и животные', en: 'Nature & animals', de: 'Natur und Tiere' },
    aliases: ['природа', 'животные', 'растения', 'биология', 'погода', 'nature', 'animals', 'plants', 'biology', 'weather', 'natur', 'tiere', 'pflanzen', 'biologie'],
    keys: [
      'Biologie', 'Zoologie', 'Botanik', 'Zool.', 'Bot.', 'Biol.', 'Tier', '~tier', 'Pflanze', '~pflanze', 'Natur',
      'Umwelt', 'Vogel', 'Fisch', 'Insekt', 'Säugetier', 'Baum', 'Blume', 'Blüte', 'Wald', 'Wetter', 'Landwirtschaft',
      'Gattung', 'Nagetier', 'Meteorologie',
    ],
  },
  {
    name: { ru: 'Дом и быт', en: 'Home & everyday life', de: 'Haus und Alltag' },
    aliases: ['дом', 'быт', 'квартира', 'одежда', 'home', 'household', 'clothes', 'everyday', 'haus', 'alltag', 'haushalt', 'kleidung', 'wohnung'],
    keys: [
      'Haushalt', 'Wohnung', 'Möbel', 'Zimmer', 'Küche', 'Kleidung', 'Kleidungsstück', 'Alltag', 'wohnen', 'Garten',
      'putzen', 'reinig', 'Bett', 'Tisch', 'Schrank', 'Geschirr',
    ],
  },
  {
    name: { ru: 'Наука', en: 'Science', de: 'Wissenschaft' },
    aliases: ['наука', 'физика', 'химия', 'математика', 'science', 'physics', 'chemistry', 'maths', 'math', 'mathematics', 'physik', 'chemie', 'mathematik'],
    keys: [
      'Physik', 'Chemie', 'Mathematik', 'Math.', 'Phys.', 'Chem.', 'Astronomie', 'Geologie', 'Wissenschaft',
      '~wissenschaft', 'Geometrie', 'Biochemie', 'Labor', 'chemisch', 'physikalisch', 'mathematisch', 'Molekül', 'Atom',
      'Formel', 'Zahl',
    ],
  },
  {
    name: { ru: 'Учёба', en: 'Education', de: 'Schule und Studium' },
    aliases: ['учеба', 'учёба', 'школа', 'университет', 'образование', 'education', 'school', 'university', 'study', 'schule', 'studium', 'bildung', 'universität'],
    keys: [
      'Schule', '~schule', 'Schüler', 'Unterricht', 'Lehrer', 'Studium', 'Student', 'Universität', 'Hochschule',
      'Bildung', 'Pädagogik', 'Prüfung', 'lernen', 'Klasse', 'Lehrfach',
    ],
  },
  {
    name: { ru: 'Работа и офис', en: 'Work & office', de: 'Arbeit und Büro' },
    aliases: ['работа', 'офис', 'карьера', 'профессии', 'work', 'office', 'job', 'jobs', 'career', 'arbeit', 'büro', 'beruf'],
    keys: [
      'Arbeit', '~arbeit', 'Beruf', '~beruf', 'Büro', 'Firma', 'Angestellt', 'Mitarbeiter', 'Chef', 'Kollege',
      'Bewerbung', 'Gehalt', 'Termin', 'Sitzung', 'Besprechung', 'Unternehmen',
    ],
  },
  {
    name: { ru: 'Искусство и музыка', en: 'Arts & music', de: 'Kunst und Musik' },
    aliases: ['искусство', 'музыка', 'культура', 'кино', 'литература', 'art', 'arts', 'music', 'culture', 'kunst', 'musik', 'kultur'],
    keys: [
      'Kunst', '~kunst', 'Musik', '~musik', 'Mus.', 'Malerei', 'Theater', 'Film', 'Literatur', 'Dichtung', 'Tanz',
      '=Oper', 'Opern', 'Konzert', 'Instrument', 'Bühne', 'Gemälde', 'Architektur', 'Foto', 'Melodie', 'Roman',
    ],
  },
  {
    name: { ru: 'Чувства и отношения', en: 'Feelings & relationships', de: 'Gefühle und Beziehungen' },
    aliases: ['чувства', 'эмоции', 'отношения', 'семья', 'характер', 'feelings', 'emotions', 'relationships', 'family', 'gefühle', 'familie', 'beziehungen'],
    keys: [
      'Gefühl', 'Emotion', 'Familie', 'Verwandt', 'Freundschaft', 'Liebe', 'Beziehung', 'Charakter', 'Psychologie',
      'Stimmung', '=Ehe', 'Partner', 'Eltern', 'Kind',
    ],
  },
];

const norm = (s: string) =>
  s
    .trim()
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/\s+(?:&|and|und|и)\s+/g, ' & ')
    .replace(/\s+/g, ' ');

const byName = new Map<string, Preset>();
for (const p of PRESETS) for (const n of [...Object.values(p.name), ...p.aliases]) byName.set(norm(n), p);

const presetOf = (topic: string) => byName.get(norm(topic));

/** Built-in topic names in the interface language, for suggestions. */
export function presetNames(l: Lang = lang()): string[] {
  return PRESETS.map((p) => p.name[l]);
}

/** True when Slovarik knows which dictionary meanings belong to the topic. */
export const isKnownTopic = (topic: string) => presetOf(topic) !== undefined;

/**
 * Words that point to the topic in a dictionary entry. A topic of one's own
 * still works when it's a German word Wiktionary uses as a label ("Jagd").
 */
export function topicKeys(topic: string): string[] {
  const t = topic.trim();
  if (!t) return [];
  const preset = presetOf(t);
  if (preset) return preset.keys;
  return /^[\p{Script=Latin}\s.-]+$/u.test(t) && t.length >= 3 ? [t] : [];
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const patternCache = new Map<string, RegExp>();
function pattern(key: string): RegExp {
  let re = patternCache.get(key);
  if (re) return re;
  // No lookbehind: older macOS WebKit can't parse it.
  const B = '(?:^|[^\\p{L}\\p{N}])';
  const E = '(?![\\p{L}\\p{N}])';
  if (key.startsWith('~')) re = new RegExp(escape(key.slice(1)), 'iu');
  else if (key.startsWith('=')) re = new RegExp(B + escape(key.slice(1)) + E, 'iu');
  else re = new RegExp(B + escape(key), 'iu');
  patternCache.set(key, re);
  return re;
}

function hits(text: string, keys: string[]): number {
  if (!text) return 0;
  let n = 0;
  for (const k of keys) if (pattern(k).test(text)) n++;
  return n;
}

/** How strongly a meaning belongs to the topic; 0 = not at all. */
export function senseScore(sense: Sense, keys: string[]): number {
  if (keys.length === 0) return 0;
  return (
    3 * hits(sense.labels.join(' · '), keys) +
    2 * hits(sense.text, keys) +
    hits(sense.example, keys) +
    hits(sense.en.join(', '), keys)
  );
}

/** The meaning of one entry that fits the topic best (0 when none does). */
export function bestSense(entry: Entry | undefined, keys: string[]): number {
  let best = 0;
  let bestScore = 0;
  entry?.senses.forEach((s, i) => {
    const sc = senseScore(s, keys);
    if (sc > bestScore) {
      best = i;
      bestScore = sc;
    }
  });
  return best;
}

export interface Pick {
  entry: number;
  sense: number;
  /** true when the topic decided it, not just "first meaning" */
  byTopic: boolean;
}

/**
 * Chooses the homonym and meaning to put on the card. An article typed by
 * the user ("die Bank") narrows the homonyms; the topic then picks among
 * everything left. Without a match it's the first meaning, as before.
 */
export function pickSense(entries: Entry[], keys: string[], articleHint: Article | null = null): Pick {
  const fallback: Pick = { entry: 0, sense: 0, byTopic: false };
  if (keys.length === 0) return fallback;
  const allowed = entries.map((e) => !articleHint || e.article === articleHint);
  if (!allowed.some(Boolean)) allowed.fill(true);
  let best = fallback;
  let bestScore = 0;
  entries.forEach((e, ei) => {
    if (!allowed[ei]) return;
    e.senses.forEach((s, si) => {
      const sc = senseScore(s, keys);
      if (sc > bestScore) {
        best = { entry: ei, sense: si, byTopic: true };
        bestScore = sc;
      }
    });
  });
  return best;
}

/** Topics used in the dictionary, most used first, then the built-in ones. */
export function topicSuggestions(used: string[]): string[] {
  const counts = new Map<string, number>();
  for (const t of used) if (t) counts.set(t, (counts.get(t) ?? 0) + 1);
  const mine = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([t]) => t);
  const taken = new Set(mine.map((t) => presetOf(t) ?? norm(t)));
  return [...mine, ...presetNames().filter((n) => !taken.has(presetOf(n)!))];
}
