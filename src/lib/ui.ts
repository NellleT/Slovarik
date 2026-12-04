// App-wide UI state: current screen, open overlays, toast.

import { useSyncExternalStore } from 'react';

export type Screen = 'review' | 'add' | 'library' | 'stats';

export interface Toast {
  id: number;
  text: string;
  action?: { label: string; run: () => void };
}

interface UiState {
  screen: Screen;
  editing: string | null;
  settings: boolean;
  toast: Toast | null;
  /** word to prefill on the Add screen */
  addDraft: string | null;
  /** topic to filter the dictionary by when it opens ('' = words without a topic) */
  libraryTopic: string | null;
  /** topic the Learn screen is limited to ('' = words without a topic, null = all) */
  reviewTopic: string | null;
}

// The Learn screen's topic is a choice made on this device, so it lives here and
// not in the synced settings; remembered between launches.
const REVIEW_TOPIC_KEY = 'slovarik.reviewTopic';

function loadReviewTopic(): string | null {
  try {
    const v = localStorage.getItem(REVIEW_TOPIC_KEY);
    return v === null ? null : (JSON.parse(v) as string | null);
  } catch {
    return null;
  }
}

let state: UiState = {
  screen: 'review',
  editing: null,
  settings: false,
  toast: null,
  addDraft: null,
  libraryTopic: null,
  reviewTopic: loadReviewTopic(),
};
const listeners = new Set<() => void>();

function set(patch: Partial<UiState>) {
  state = { ...state, ...patch };
  for (const l of listeners) l();
}

export function useUi(): UiState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
  );
}

export const navigate = (screen: Screen) => set({ screen });
export const openEditor = (id: string | null) => set({ editing: id });
export const openSettings = (open: boolean) => set({ settings: open });
export const addWithDraft = (word: string) => set({ screen: 'add', addDraft: word });
export const takeAddDraft = () => {
  const d = state.addDraft;
  if (d !== null) state = { ...state, addDraft: null };
  return d;
};

export const openLibrary = (topic: string) => set({ screen: 'library', libraryTopic: topic });
export const takeLibraryTopic = () => {
  const t = state.libraryTopic;
  if (t !== null) state = { ...state, libraryTopic: null };
  return t;
};

export function setReviewTopic(topic: string | null) {
  set({ reviewTopic: topic });
  try {
    if (topic === null) localStorage.removeItem(REVIEW_TOPIC_KEY);
    else localStorage.setItem(REVIEW_TOPIC_KEY, JSON.stringify(topic));
  } catch {
    // no storage: the choice lasts until the app closes
  }
}

let toastTimer: ReturnType<typeof setTimeout> | undefined;
let toastSeq = 0;

export function toast(text: string, action?: Toast['action']) {
  clearTimeout(toastTimer);
  set({ toast: { id: ++toastSeq, text, action } });
  toastTimer = setTimeout(() => set({ toast: null }), action ? 6000 : 3200);
}

export const dismissToast = () => set({ toast: null });

/** True while focus is in a text field, so single-key shortcuts stay out of the way. */
export function isTyping(e: KeyboardEvent): boolean {
  const t = e.target as HTMLElement | null;
  if (!t) return false;
  return t.isContentEditable || t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT';
}

export const isMac = typeof navigator !== 'undefined' && /Mac/i.test(navigator.platform || navigator.userAgent);
export const modKey = isMac ? '⌘' : 'Ctrl';
