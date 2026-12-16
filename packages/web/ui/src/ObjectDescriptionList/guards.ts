import { isArray, isPlainObject } from "@avandar/utils";
import type {
  DescribableObject,
  PrimitiveValue,
} from "./ObjectDescriptionList.types";

/** Checks whether primitive describable value applies. */
export function isPrimitiveDescribableValue(
  value: unknown,
): value is PrimitiveValue {
  return (
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean" ||
    value instanceof Date ||
    value === null ||
    value === undefined
  );
}

/** Checks whether describable value array applies. */
export function isDescribableValueArray(
  value: unknown,
): value is readonly unknown[] {
  return isArray(value);
}

/**
 * A DescribableObject must be a plain object. We do not allow
 * objects that are not plain objects, like Maps, Sets, etc.
 */
export function isDescribableObject(
  value: unknown,
): value is DescribableObject {
  return isPlainObject(value);
}

/** Checks whether string or number applies. */
export function isStringOrNumber(value: unknown): value is string | number {
  return typeof value === "string" || typeof value === "number";
}
