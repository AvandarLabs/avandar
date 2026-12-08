import type {
  ArrayValueOperator,
  FilterOperator,
  FiltersByColumn,
  NullOperator,
  SingleValueOperator,
} from "@utils/filters/filters.ts";
import type { UnknownObject } from "@utils/types/common.types.ts";

/** Where available to where callers. */
export function where<T extends UnknownObject, K extends keyof T>(
  column: K,
  operator: SingleValueOperator,
  value: T[K] | undefined,
): { where: FiltersByColumn<T> };
export function where<T extends UnknownObject, K extends keyof T>(
  column: K,
  operator: ArrayValueOperator,
  value: ReadonlyArray<T[K] | undefined>,
): { where: FiltersByColumn<T> };
export function where<T extends UnknownObject, K extends keyof T>(
  column: K,
  operator: NullOperator,
  value: null,
): { where: FiltersByColumn<T> };
export function where<T extends UnknownObject, K extends keyof T>(
  column: K,
  operator: FilterOperator,
  value: T[K] | ReadonlyArray<T[K] | undefined> | null,
): { where: FiltersByColumn<T> } {
  return {
    where: {
      [column]: {
        [operator]: value,
      },
    } as FiltersByColumn<T>,
  };
}
