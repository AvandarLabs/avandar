/**
 * Stores a value and drops the oldest entries once a cache holds more than
 * `maxEntries`. Use it for caches of pure calculations that live as long as
 * the page, for example text widths, so an editor session cannot grow them
 * without end.
 */
export function setBoundedCacheEntry<Key, Value>({
  cache,
  key,
  value,
  maxEntries,
}: Readonly<{
  cache: Map<Key, Value>;
  key: Key;
  value: Value;
  maxEntries: number;
}>): void {
  if (!cache.has(key) && cache.size >= maxEntries) {
    cache.delete(cache.keys().next().value!);
  }
  cache.set(key, value);
}
