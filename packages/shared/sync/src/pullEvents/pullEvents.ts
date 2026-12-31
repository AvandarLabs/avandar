type TableWatcher = {
  tables: ReadonlySet<string>;
  onRefresh: () => void;
};

const watchers = new Set<TableWatcher>();
let lastSeq = 0;

/**
 * Calls `onRefresh` whenever one of the tables may hold different rows. Use it
 * to read a query again that depends on those tables.
 *
 * @returns A function that stops watching.
 */
export function watchTables(
  options: Readonly<{ tables: readonly string[]; onRefresh: () => void }>,
): () => void {
  const watcher: TableWatcher = {
    tables: new Set(options.tables),
    onRefresh: options.onRefresh,
  };
  watchers.add(watcher);
  return () => {
    watchers.delete(watcher);
  };
}

/**
 * Tells the watchers of the changed tables to refresh. Pass it to
 * `SyncHost.observe`, which sends each change with the next sequence number.
 *
 * Every watcher refreshes when the number is not the next one, because the
 * tables of the missed changes are unknown. The same number again repeats a
 * change that was already received, so only its tables refresh.
 *
 * @throws An `AggregateError` with what each failed watcher threw, after every
 * watcher had its turn.
 */
export function refreshTables(seq: number, tables: readonly string[]): void {
  const isComplete = seq === lastSeq || seq === lastSeq + 1;
  lastSeq = seq;
  const failures: unknown[] = [];
  [...watchers].forEach((watcher) => {
    const isAffected = tables.some((table) => {
      return watcher.tables.has(table);
    });
    if (!isComplete || isAffected) {
      try {
        watcher.onRefresh();
      } catch (error) {
        failures.push(error);
      }
    }
  });
  if (failures.length > 0) {
    throw new AggregateError(failures, "Some table watchers failed to refresh");
  }
}
