/** The part of a `Map` or `WeakMap` a cache lookup needs. */
type CacheMap<Key, Value> = {
  get: (key: Key) => Value | undefined;
  set: (key: Key, value: Value) => unknown;
};

type Options<Key, Value> = {
  cache: CacheMap<Key, Value>;
  key: Key;
  create: () => Value;
};

/** Returns the cached value for `key`, creating and storing it on a miss. */
export function getOrInsertCacheEntry<Key, Value>({
  cache,
  key,
  create,
}: Readonly<Options<Key, Value>>): Value {
  const cached = cache.get(key);
  if (cached !== undefined) {
    return cached;
  }
  const created = create();
  cache.set(key, created);
  return created;
}
