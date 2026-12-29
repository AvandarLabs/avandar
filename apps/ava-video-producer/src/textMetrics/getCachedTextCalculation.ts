import { freezeDeep } from "./freezeDeep/freezeDeep";
import { setBoundedCacheEntry } from "./setBoundedCacheEntry/setBoundedCacheEntry";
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

/**
 * Serialized text styles. One style measures every label of a frame, so it is
 * only read again when it is another object.
 */
const STYLE_KEYS = new WeakMap<object, string>();

function _getKeyFromStyle(style: object): string {
  const known = STYLE_KEYS.get(style);
  if (known !== undefined) {
    return known;
  }
  const key = JSON.stringify(style, _replaceFontRecords);
  STYLE_KEYS.set(style, key);
  return key;
}

function _getKeyFromInput(input: unknown): string {
  if (input === null || typeof input !== "object" || !("style" in input)) {
    return JSON.stringify(input, _replaceFontRecords);
  }
  const { style, ...rest } = input;
  return style === null || typeof style !== "object"
    ? JSON.stringify(input, _replaceFontRecords)
    : `${_getKeyFromStyle(style)} ${JSON.stringify(rest, _replaceFontRecords)}`;
}

/** Disposable bounded caches of frozen values, which callers share. */
const CACHES = new Map<string, Map<string, unknown>>();

/**
 * Caches successful pure calculations by complete input and algorithm
 * identity. Every caller gets the same frozen value, so changing a result
 * throws instead of changing what the next caller reads.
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
  const key = `${TEXT_METRICS_ALGORITHM_VERSION} ${_getKeyFromInput(input)}`;
  const cache = CACHES.get(namespace) ?? new Map<string, unknown>();
  CACHES.set(namespace, cache);
  if (cache.has(key)) {
    return { ok: true, value: cache.get(key) as Value };
  }
  const result = calculate();
  if (!result.ok) {
    return result;
  }
  freezeDeep(result.value);
  if (key.length <= TEXT_METRICS_LIMITS.cacheKeyLength) {
    setBoundedCacheEntry({
      cache,
      key,
      value: result.value,
      maxEntries: TEXT_METRICS_LIMITS.cacheEntries,
    });
  }
  return result;
}
