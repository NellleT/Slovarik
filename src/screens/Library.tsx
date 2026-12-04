import { useDeferredValue, useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { Icon } from '../components/Icon';
import { TopicField } from '../components/TopicField';
import { formatDue } from '../lib/format';
import { dayStart } from '../lib/queue';
import { DAY } from '../lib/fsrs';
import { t } from '../lib/i18n';
import { cardBucket as bucket } from '../lib/progress';
import { clickSelect, toggleAll } from '../lib/selection';
import { deleteCards, resetCards, restoreCards, revertCards, updateCards, useDb } from '../lib/store';
import { isTyping, navigate, openEditor, takeLibraryTopic, toast } from '../lib/ui';

type Filter = 'all' | 'new' | 'learning' | 'known';
type Sort = 'recent' | 'alpha' | 'due';

/** Select value for words without a topic; the empty string is "all topics". */
const NO_TOPIC = '\u0000none';

const strip = (w: string) => w.toLowerCase().replace(/^(sich)\s+/, '');

export function Library() {
  const db = useDb();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [sort, setSort] = useState<Sort>('recent');
  const [topic, setTopic] = useState(() => {
    const t = takeLibraryTopic();
    return t === null ? '' : t === '' ? NO_TOPIC : t;
  });
  const q = useDeferredValue(query.trim().toLowerCase());
  const searchRef = useRef<HTMLInputElement>(null);

  // Selection mode: tick words, then change their topic, reset or delete them together.
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const anchor = useRef<string | null>(null);
  const [panel, setPanel] = useState<'topic' | 'delete' | null>(null);
  const [topicDraft, setTopicDraft] = useState('');
  const barRef = useRef<HTMLDivElement>(null);

  const topics = useMemo(() => {
    const n = new Map<string, number>();
    for (const c of db.cards) if (c.topic) n.set(c.topic, (n.get(c.topic) ?? 0) + 1);
    return [...n.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }, [db.cards]);

  // A topic that no longer exists (renamed, last word deleted) shows everything again.
  const topicFilter = topic === NO_TOPIC || topics.some(([name]) => name === topic) ? topic : '';
  const inTopic = useMemo(
    () =>
      topicFilter === ''
        ? db.cards
        : db.cards.filter((c) => (topicFilter === NO_TOPIC ? !c.topic : c.topic === topicFilter)),
    [db.cards, topicFilter],
  );

  const byBucket = useMemo(() => {
    const n = { all: inTopic.length, new: 0, learning: 0, known: 0 };
    for (const c of inTopic) n[bucket(c)]++;
    return n;
  }, [inTopic]);

  const rows = useMemo(() => {
    let list = inTopic.filter((c) => filter === 'all' || bucket(c) === filter);
    if (q) {
      list = list.filter((c) =>
        [c.word, c.en, c.ru, c.definition, c.forms, c.note, c.topic].some((f) => f.toLowerCase().includes(q)),
      );
    }
    const sorted = [...list];
    if (sort === 'alpha') sorted.sort((a, b) => strip(a.word).localeCompare(strip(b.word), 'de'));
    else if (sort === 'due')
      sorted.sort((a, b) => (a.srs.fwd.state === 'new' ? 1 : 0) - (b.srs.fwd.state === 'new' ? 1 : 0) || a.srs.fwd.due - b.srs.fwd.due);
    else sorted.sort((a, b) => b.created - a.created);
    return sorted;
  }, [inTopic, filter, q, sort]);

  const visibleIds = useMemo(() => rows.map((c) => c.id), [rows]);
  // Only cards that still exist count: deleted ones (here, by undo, by sync) drop out.
  const picked = useMemo(() => db.cards.filter((c) => selected.has(c.id)), [db.cards, selected]);
  const pickedVisible = visibleIds.filter((id) => selected.has(id)).length;
  const allVisiblePicked = visibleIds.length > 0 && pickedVisible === visibleIds.length;
  const canReset = picked.some((c) => c.srs.fwd.reps > 0 || (c.srs.rev?.reps ?? 0) > 0);
  const openPanel = picked.length > 0 ? panel : null;

  function startSelecting(first?: string) {
    setSelecting(true);
    setPanel(null);
    setSelected(new Set(first ? [first] : []));
    anchor.current = first ?? null;
  }

  function stopSelecting() {
    setSelecting(false);
    setPanel(null);
    setSelected(new Set());
    anchor.current = null;
  }

  function onRowClick(e: MouseEvent, id: string) {
    if (!selecting) {
      // Ctrl/⌘+click starts picking right away, like in a file manager.
      if (e.ctrlKey || e.metaKey) startSelecting(id);
      else openEditor(id);
      return;
    }
    // Read the anchor now: React may run the updater later, after it has moved on.
    const from = anchor.current;
    const range = e.shiftKey;
    setSelected((s) => clickSelect(s, visibleIds, id, from, range));
    anchor.current = id;
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.code === 'KeyF') {
        e.preventDefault();
        searchRef.current?.focus();
      } else if (selecting && (e.metaKey || e.ctrlKey) && e.code === 'KeyA' && !isTyping(e)) {
        e.preventDefault();
        setSelected((s) => new Set([...s, ...visibleIds]));
      } else if (selecting && e.key === 'Escape') {
        e.preventDefault();
        if (openPanel) setPanel(null);
        else stopSelecting();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selecting, openPanel, visibleIds]);

  useEffect(() => {
    if (openPanel === 'topic') barRef.current?.querySelector('input')?.focus();
  }, [openPanel]);

  const now = Date.now();
  const endOfToday = dayStart(now) + DAY;
  const L = t().library;
  const ids = () => picked.map((c) => c.id);

  function openTopic() {
    const first = picked[0]?.topic ?? '';
    setTopicDraft(picked.every((c) => c.topic === first) ? first : '');
    setPanel('topic');
  }

  function applyTopic() {
    const topic = topicDraft.trim();
    const before = updateCards(ids(), { topic });
    setPanel(null);
    if (before.length === 0) return;
    toast(topic ? L.topicSet(before.length, topic) : L.topicCleared(before.length), {
      label: t().common.undo,
      run: () => revertCards(before, 'topic'),
    });
  }

  function reset() {
    const before = resetCards(ids());
    if (before.length) toast(L.resetDone(before.length), { label: t().common.undo, run: () => revertCards(before, 'progress') });
  }

  function remove() {
    const gone = deleteCards(ids());
    setPanel(null);
    setSelected(new Set());
    if (gone.length) toast(L.deletedMany(gone.length), { label: t().sheet.restore, run: () => restoreCards(gone) });
  }

  if (db.cards.length === 0) {
    return (
      <div className="empty">
        <h1>{L.emptyTitle}</h1>
        <p>{L.emptyText}</p>
        <div className="row">
          <button className="btn primary" onClick={() => navigate('add')}>
            {t().common.addWord}
          </button>
        </div>
      </div>
    );
  }

  const FILTERS: [Filter, string][] = [
    ['all', L.all],
    ['new', L.fresh],
    ['learning', L.learning],
    ['known', L.known],
  ];

  return (
    <div className="page">
      <div className="page-head">
        <h1 className="page-title">
          {L.title}<span className="count">{db.cards.length}</span>
        </h1>
        {selecting ? (
          <div className="select-actions">
            <button className="btn quiet" onClick={() => setSelected((s) => toggleAll(s, visibleIds))} disabled={visibleIds.length === 0}>
              {allVisiblePicked ? L.selectNone : L.selectAll(visibleIds.length)}
            </button>
            <button className="btn" onClick={stopSelecting}>
              {L.done}
            </button>
          </div>
        ) : (
          <button className="btn quiet" onClick={() => startSelecting()} title={L.selectTitle}>
            {L.select}
          </button>
        )}
      </div>
      <div className="toolbar">
        <div className="search">
          <Icon name="search" size={16} />
          <input
            ref={searchRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={L.search}
            aria-label={L.searchLabel}
            spellCheck={false}
          />
        </div>
        {topics.length > 0 && (
          <select
            className="select topic-select"
            value={topicFilter}
            onChange={(e) => setTopic(e.target.value)}
            aria-label={t().topic.label}
          >
            <option value="">{t().topic.all}</option>
            {topics.map(([name, n]) => (
              <option key={name} value={name}>
                {name} · {n}
              </option>
            ))}
            {topics.reduce((a, [, n]) => a + n, 0) < db.cards.length && <option value={NO_TOPIC}>{t().topic.none}</option>}
          </select>
        )}
        <select className="select" value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label={L.sort}>
          <option value="recent">{L.sortRecent}</option>
          <option value="alpha">{L.sortAlpha}</option>
          <option value="due">{L.sortDue}</option>
        </select>
      </div>
      <div className="filters" role="group" aria-label={L.filter}>
        {FILTERS.map(([f, label]) => (
          <button key={f} aria-pressed={filter === f} onClick={() => setFilter(f)}>
            {label}
            <span className="n">{byBucket[f]}</span>
          </button>
        ))}
      </div>

      {rows.length === 0 ? (
        <p className="list-empty">{L.nothing}</p>
      ) : (
        <ul className={`rows ${selecting ? 'selecting' : ''}`}>
          {rows.map((c) => {
            const s = c.srs.fwd;
            const due = s.state === 'new' ? L.newBadge : formatDue(s.due, now);
            const on = selecting && selected.has(c.id);
            return (
              <li key={c.id}>
                <button
                  onClick={(e) => onRowClick(e, c.id)}
                  // Shift+click picks a range; keep the browser from selecting the text in between.
                  onMouseDown={(e) => selecting && e.shiftKey && e.preventDefault()}
                  aria-pressed={selecting ? on : undefined}
                  className={on ? 'on' : undefined}
                >
                  {selecting && (
                    <span className="tick">
                      <Icon name="check" size={13} />
                    </span>
                  )}
                  <span className="w">
                    {c.article && <span className={`a art-${c.article}`}>{c.article}</span>}
                    {c.word}
                  </span>
                  <span className="t">
                    {c.ru}
                    {c.ru && c.en && <span className="sep">·</span>}
                    {c.en}
                  </span>
                  <span className={`due ${s.state !== 'new' && s.due < endOfToday ? 'now' : ''}`}>{due}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {selecting && (
        <div className="selbar" ref={barRef} role="toolbar" aria-label={L.select}>
          {openPanel === 'topic' ? (
            <form
              className="selbar-row"
              onSubmit={(e) => {
                e.preventDefault();
                applyTopic();
              }}
            >
              <span className="selbar-label">{L.topicFor(picked.length)}</span>
              <TopicField value={topicDraft} onChange={setTopicDraft} className="in-bar" />
              <span className="spacer" />
              <button type="button" className="btn quiet" onClick={() => setPanel(null)}>
                {L.cancel}
              </button>
              <button type="submit" className="btn primary" disabled={!topicDraft.trim() && !picked.some((c) => c.topic)}>
                {topicDraft.trim() ? L.apply : L.clearTopic}
              </button>
            </form>
          ) : openPanel === 'delete' ? (
            <div className="selbar-row">
              <span className="selbar-label">{L.confirmDelete(picked.length)}</span>
              <span className="spacer" />
              <button className="btn quiet" onClick={() => setPanel(null)}>
                {t().sheet.keep}
              </button>
              <button className="btn danger" onClick={remove}>
                {t().sheet.deleteForever}
              </button>
            </div>
          ) : (
            <div className="selbar-row">
              <span className="selbar-label">
                {L.picked(picked.length)}
                {picked.length > pickedVisible && <span className="muted"> · {L.hidden(picked.length - pickedVisible)}</span>}
              </span>
              <span className="spacer" />
              <button className="btn quiet" onClick={openTopic} disabled={picked.length === 0}>
                {L.setTopic}
              </button>
              <button className="btn quiet" onClick={reset} disabled={!canReset}>
                {L.resetMany}
              </button>
              <button className="btn quiet danger" onClick={() => setPanel('delete')} disabled={picked.length === 0}>
                {L.deleteMany}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
