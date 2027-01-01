import { setBoundedCacheEntry } from "../setBoundedCacheEntry/setBoundedCacheEntry";

/** Most contents that keep their id. */
const MAX_CONTENTS = 4096;

/**
 * Gives objects with equal content the same short id, for the keys of a cache.
 * Use it for the large part of a key that many entries share, for example the
 * type style of every label in a frame. An object is only read the first time
 * it is seen, so it must not change afterwards. An id is never given out for
 * other content, even after its own content was forgotten.
 */
export function makeContentIds(
  serialize: (content: object) => string,
): (content: object) => string {
  const idsByContent = new Map<string, string>();
  const idsByObject = new WeakMap<object, string>();
  const counter = { nextId: 0 };
  return (content) => {
    const known = idsByObject.get(content);
    if (known !== undefined) {
      return known;
    }
    const serialized = serialize(content);
    const id = idsByContent.get(serialized) ?? `#${counter.nextId++}`;
    setBoundedCacheEntry({
      cache: idsByContent,
      key: serialized,
      value: id,
      maxEntries: MAX_CONTENTS,
    });
    idsByObject.set(content, id);
    return id;
  };
}
