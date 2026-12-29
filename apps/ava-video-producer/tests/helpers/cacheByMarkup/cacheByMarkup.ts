import { hash } from "node:crypto";
import { freezeDeep } from "../../../src/textMetrics/freezeDeep/freezeDeep";
import { setBoundedCacheEntry } from "../../../src/textMetrics/setBoundedCacheEntry/setBoundedCacheEntry";

/** Most frames kept for each reader. */
const MAX_FRAMES = 512;

/**
 * Makes a reader of a frame's markup return the same frozen result for the
 * same markup. Use it for helpers that parse a whole frame, for example to
 * list its text or its lines: tests ask several of them about one frame, and
 * the frames of a still stretch are all the same markup.
 *
 * Do not key a `Map` by the markup itself. V8 hashes a string of more than
 * 16383 characters by its length alone, so all frames of one length end up in
 * one bucket and every lookup compares them one by one.
 */
export function cacheByMarkup<Value>(
  read: (markup: string) => Value,
): (markup: string) => Value {
  const values = new Map<string, { value: Value }>();
  return (markup) => {
    const key = hash("sha1", markup, "base64");
    const known = values.get(key);
    if (known) {
      return known.value;
    }
    const value = freezeDeep(read(markup));
    setBoundedCacheEntry({
      cache: values,
      key,
      value: { value },
      maxEntries: MAX_FRAMES,
    });
    return value;
  };
}
