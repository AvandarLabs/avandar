import { isUndefined } from "@utils/guards/isUndefined/isUndefined.ts";
import { constant } from "@utils/misc/constant/constant.ts";
import { swapDeep } from "@utils/objects/swapDeep/swapDeep.ts";
import type { SwapDeep } from "@utils/types/utilities.types.ts";

/**
 * Swaps all `undefined` values to `null` in a value recursively. It takes an
 * object, such as a database row, or any other JSON value, such as the contents
 * of one column.
 *
 * @param value The value to swap undefineds to nulls.
 * @returns The value with all undefineds swapped to nulls.
 */
export function undefinedsToNullsDeep<T>(
  value: T,
): SwapDeep<T, undefined, null> {
  return swapDeep(value, {
    isTypeToSwap: isUndefined,
    swapWith: constant(null),
  });
}
