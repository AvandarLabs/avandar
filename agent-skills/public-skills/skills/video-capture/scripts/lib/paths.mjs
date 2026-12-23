// Path safety helpers for video names, segment names, and snapshot labels.
// Every user- or manifest-supplied name is validated as one safe path segment
// and checked for both lexical containment and real (non-symlink) containment
// before any read, write, promotion, or recursive cleanup.
import { lstatSync, realpathSync } from "node:fs";
import { isAbsolute, join, relative, resolve, sep } from "node:path";

const SAFE_NAME_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

/**
 * Validates that `value` is a single safe path component with no path
 * separators or dot-traversal segments, and returns it unchanged. Use it on
 * any name that becomes a file or folder name, such as a video's name.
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

/** Whether `path.relative` output points strictly below its base directory. */
function _isStrictlyInside(relativePath) {
  return (
    relativePath !== "" &&
    !relativePath.startsWith("..") &&
    !isAbsolute(relativePath)
  );
}

/**
 * Joins `parts` onto `baseDir` and returns the absolute path. Throws when it
 * escapes or equals `baseDir`. Use it to build any path from a supplied name,
 * for example a segment's recording inside the raw folder.
 */
export function getPathWithinDir({ baseDir, parts, label = "path" }) {
  const root = resolve(baseDir);
  const target = resolve(root, ...parts);
  if (!_isStrictlyInside(relative(root, target))) {
    throw new Error(
      `Resolved ${label} "${target}" escapes output directory "${root}".`,
    );
  }
  return target;
}

function _getComponentStat(componentPath) {
  try {
    return lstatSync(componentPath);
  } catch (error) {
    if (error?.code === "ENOENT") {
      return null;
    }
    throw error;
  }
}

/**
 * Throws when an existing path component is a symlink or really lives outside
 * `realRoot`. Returns whether the component exists.
 */
function _assertSafeComponent({ componentPath, realRoot, label }) {
  const stat = _getComponentStat(componentPath);
  if (!stat) {
    return false;
  }
  if (stat.isSymbolicLink()) {
    throw new Error(
      `Refusing to follow symlink at ${label} component "${componentPath}".`,
    );
  }
  const realComponentPath = realpathSync(componentPath);
  if (!_isStrictlyInside(relative(realRoot, realComponentPath))) {
    throw new Error(
      `Real ${label} "${realComponentPath}" escapes directory "${realRoot}".`,
    );
  }
  return true;
}

/**
 * Verifies that `targetPath` stays strictly inside `baseDir` without passing
 * through or targeting a symlink, and returns it as an absolute path. The
 * target does not have to exist yet. Use it right before touching the disk,
 * for example before replacing an earlier video.
 */
export function assertSafeRealPath({ baseDir, targetPath, label = "path" }) {
  const root = resolve(baseDir);
  const target = resolve(targetPath);
  const relativePath = relative(root, target);
  if (!_isStrictlyInside(relativePath)) {
    throw new Error(
      `Resolved ${label} "${target}" escapes directory "${root}".`,
    );
  }
  const realRoot = realpathSync(root);
  const componentPaths = relativePath
    .split(sep)
    .map((_component, index, components) => {
      return join(root, ...components.slice(0, index + 1));
    });
  // Stops at the first component that does not exist: nothing is below it.
  componentPaths.every((componentPath) => {
    return _assertSafeComponent({ componentPath, realRoot, label });
  });
  return target;
}
