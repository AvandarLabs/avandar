import { isNull } from "@utils/guards/isNull/isNull.ts";
import { constant } from "@utils/misc/constant/constant.ts";
import { swapDeep } from "@utils/objects/swapDeep/swapDeep.ts";
import type { SwapDeep } from "@utils/types/utilities.types.ts";

/**
 * Swaps all `null` values to `undefined` in a value recursively. It takes an
 * object, such as a database row, or any other JSON value, such as the contents
 * of one column.
 *
 * @param value The value to swap nulls to undefined.
 * @returns The value with all nulls swapped to undefined.
 */
export function nullsToUndefinedDeep<T>(
  value: T,
): SwapDeep<T, null, undefined> {
  return swapDeep(value, {
    isTypeToSwap: isNull,
    swapWith: constant(undefined),
  });
}
