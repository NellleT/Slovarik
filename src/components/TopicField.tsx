import { useId, useMemo } from 'react';
import { t } from '../lib/i18n';
import { useDb } from '../lib/store';
import { topicSuggestions } from '../lib/topics';
import { Icon } from './Icon';

interface Props {
  value: string;
  onChange: (topic: string) => void;
  id?: string;
  className?: string;
  placeholder?: string;
}

/** Text field for a topic, suggesting the topics in use and the built-in ones. */
export function TopicField({ value, onChange, id, className = '', placeholder }: Props) {
  const db = useDb();
  const listId = useId();
  const options = useMemo(() => topicSuggestions(db.cards.map((c) => c.topic)), [db.cards]);
  const L = t().topic;
  return (
    <span className={`topic-field ${className}`}>
      <input
        id={id}
        list={listId}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder ?? L.placeholder}
        spellCheck={false}
        autoComplete="off"
        aria-label={L.label}
      />
      <datalist id={listId}>
        {options.map((o) => (
          <option key={o} value={o} />
        ))}
      </datalist>
      {value && (
        <button type="button" className="clear" onClick={() => onChange('')} title={L.clear} aria-label={L.clear}>
          <Icon name="close" size={14} />
        </button>
      )}
    </span>
  );
}
