import { freezeDeep } from "../../../textMetrics/freezeDeep/freezeDeep";
import { setBoundedCacheEntry } from "../../../textMetrics/setBoundedCacheEntry/setBoundedCacheEntry";
import { getContentKey } from "../getContentKey/getContentKey";

/** Most results each calculation keeps. */
const MAX_ENTRIES = 256;

/**
 * Remembers a pure calculation by the content of its input, and shares one
 * frozen result between equal inputs. Use it for a plan that a graphic works
 * out once for a whole clip, for example the way a marker is carried: every
 * frame that is drawn on its own mounts the graphic again, and `useMemo`
 * forgets what the last mount knew.
 *
 * The input must hold plain data only. Use `cacheByOwnerAndContent` for a
 * calculation that also depends on a theme's curves or its type.
 */
export function cacheByContent<Input, Value>(
  calculate: (input: Input) => Value,
): (input: Input) => Value {
  const results = new Map<string, { value: Value }>();
  return (input) => {
    const key = getContentKey(input);
    const known = results.get(key);
    if (known) {
      return known.value;
    }
    const value = freezeDeep(calculate(input));
    setBoundedCacheEntry({
      cache: results,
      key,
      value: { value },
      maxEntries: MAX_ENTRIES,
    });
    return value;
  };
}
