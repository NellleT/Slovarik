// Picking several words in the dictionary: click toggles one, Shift+click
// sets everything between the last clicked word and this one the same way.

/**
 * The selection after a click on `id`. `order` is the list as it is shown;
 * with `range` and an `anchor` still in the list, every word from the anchor
 * to `id` takes the state the clicked word gets.
 */
export function clickSelect(
  selected: ReadonlySet<string>,
  order: readonly string[],
  id: string,
  anchor: string | null,
  range: boolean,
): Set<string> {
  const next = new Set(selected);
  const on = !selected.has(id);
  const from = range && anchor !== null ? order.indexOf(anchor) : -1;
  const to = order.indexOf(id);
  if (from === -1 || to === -1) {
    if (on) next.add(id);
    else next.delete(id);
    return next;
  }
  const [a, b] = from < to ? [from, to] : [to, from];
  for (let i = a; i <= b; i++) {
    if (on) next.add(order[i]);
    else next.delete(order[i]);
  }
  return next;
}

/** Adds all of `ids` when any of them is missing from the selection, otherwise takes them all out. */
export function toggleAll(selected: ReadonlySet<string>, ids: readonly string[]): Set<string> {
  const next = new Set(selected);
  const all = ids.length > 0 && ids.every((id) => selected.has(id));
  for (const id of ids) {
    if (all) next.delete(id);
    else next.add(id);
  }
  return next;
}
