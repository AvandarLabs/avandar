// Path safety helpers for video names, segment names, and snapshot labels.
// Every user- or manifest-supplied name is validated as one safe path segment
// and checked for both lexical containment and real (non-symlink) containment
// before any read, write, promotion, or recursive cleanup.
import { lstatSync, realpathSync } from "node:fs";
import { isAbsolute, join, relative, resolve, sep } from "node:path";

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

/**
 * Verifies that `targetPath` stays strictly inside `baseDir` without passing
 * through or targeting any symbolic link under `baseDir`. Every existing
 * component is also checked via `realpathSync` against `realpathSync(baseDir)`.
 */
export function assertSafeRealPath({ baseDir, targetPath, label = "path" }) {
  const root = resolve(baseDir);
  const target = resolve(targetPath);
  const rel = relative(root, target);
  if (!rel || rel.startsWith("..") || isAbsolute(rel)) {
    throw new Error(
      `Resolved ${label} "${target}" escapes directory "${root}".`,
    );
  }
  const realRoot = realpathSync(root);
  const segments = rel.split(sep).filter(Boolean);
  let current = root;
  for (const part of segments) {
    current = join(current, part);
    let stat = null;
    try {
      stat = lstatSync(current);
    } catch (error) {
      if (error?.code === "ENOENT") {
        break;
      }
      throw error;
    }
    if (stat.isSymbolicLink()) {
      throw new Error(
        `Refusing to follow symlink at ${label} component "${current}".`,
      );
    }
    const realCurrent = realpathSync(current);
    const realRel = relative(realRoot, realCurrent);
    if (!realRel || realRel.startsWith("..") || isAbsolute(realRel)) {
      throw new Error(
        `Real ${label} "${realCurrent}" escapes directory "${realRoot}".`,
      );
    }
  }
  return target;
}
