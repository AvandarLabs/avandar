import {
  TEXT_METRICS_ALGORITHM_VERSION,
  TEXT_METRICS_LIMITS,
} from "./textMetrics.constants";
import type { Result } from "./textMetrics.types";

/** Short identities for immutable font records, so keys stay small. */
const FONT_RECORD_IDS = new WeakMap<object, string>();
let nextFontRecordId = 0;

/** Replaces each font record with its identity instead of its tables. */
function _replaceFontRecords(key: string, value: unknown): unknown {
  if (key !== "font" || value === null || typeof value !== "object") {
    return value;
  }
  const known = FONT_RECORD_IDS.get(value);
  if (known !== undefined) {
    return known;
  }
  const id = `font-record:${nextFontRecordId++}`;
  FONT_RECORD_IDS.set(value, id);
  return id;
}

/** Disposable bounded caches isolate callers from cached mutable geometry. */
const CACHES = new Map<string, Map<string, unknown>>();

/**
 * Caches successful pure calculations by complete input and algorithm
 * identity.
 */
export function getCachedTextCalculation<Value>({
  namespace,
  input,
  calculate,
}: Readonly<{
  namespace: string;
  input: unknown;
  calculate: () => Result<Value>;
}>): Result<Value> {
  const key = JSON.stringify(
    [TEXT_METRICS_ALGORITHM_VERSION, input],
    _replaceFontRecords,
  );
  const cache = CACHES.get(namespace) ?? new Map<string, unknown>();
  CACHES.set(namespace, cache);
  if (cache.has(key)) {
    return { ok: true, value: structuredClone(cache.get(key)) as Value };
  }
  const result = calculate();
  if (result.ok && key.length <= TEXT_METRICS_LIMITS.cacheKeyLength) {
    if (cache.size >= TEXT_METRICS_LIMITS.cacheEntries) {
      cache.delete(cache.keys().next().value!);
    }
    cache.set(key, structuredClone(result.value));
  }
  return result;
}
