// Path safety helpers for video names, segment names, and snapshot labels.
// Every user- or manifest-supplied name is validated as one safe path segment
// and checked for containment before any write or recursive cleanup.
import { isAbsolute, relative, resolve } from "node:path";

const SAFE_NAME_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

/**
 * Validates that `value` is a single safe path component with no path
 * separators or dot-traversal segments. Returns `value` unchanged.
 */
export function assertSafeName(value, label = "name") {
  if (
    typeof value !== "string" ||
    value === "." ||
    value === ".." ||
    !SAFE_NAME_PATTERN.test(value)
  ) {
    throw new Error(
      `Invalid ${label} "${value}". Use a single name starting with a letter or digit (letters, digits, ".", "_", "-").`,
    );
  }
  return value;
}

/**
 * Resolves `parts` under `baseDir` and verifies the resulting path stays
 * strictly inside `baseDir`. Throws if the resolved path escapes or equals
 * `baseDir`.
 */
export function resolveWithinDir({ baseDir, parts, label = "path" }) {
  const root = resolve(baseDir);
  const target = resolve(root, ...parts);
  const rel = relative(root, target);
  if (!rel || rel.startsWith("..") || isAbsolute(rel)) {
    throw new Error(
      `Resolved ${label} "${target}" escapes output directory "${root}".`,
    );
  }
  return target;
}
