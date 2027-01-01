import { cacheByContent } from "../cacheByContent/cacheByContent";
import { getOrInsertCacheEntry } from "../getOrInsertCacheEntry";

/**
 * Remembers a pure calculation that also depends on an object that stays the
 * same for as long as it is used, such as a theme's type style or its motion.
 * Results are kept by that object itself and by the content of the input (see
 * `cacheByContent`), and are dropped along with the object.
 */
export function cacheByOwnerAndContent<Owner extends object, Input, Value>(
  calculate: (owner: Owner, input: Input) => Value,
): (owner: Owner, input: Input) => Value {
  const calculations = new WeakMap<Owner, (input: Input) => Value>();
  return (owner, input) => {
    const calculateForOwner = getOrInsertCacheEntry({
      cache: calculations,
      key: owner,
      create: () => {
        return cacheByContent((content: Input) => {
          return calculate(owner, content);
        });
      },
    });
    return calculateForOwner(input);
  };
}
