// Checks on what exists at a path, without following symlinks.
import { lstatSync } from "node:fs";

/**
 * Returns the file stats at `targetPath`, or null when nothing is there. Use
 * it to look at an output path before writing to it, for example to decide
 * whether an earlier version needs a backup.
 */
export function lstatOrNull(targetPath) {
  try {
    return lstatSync(targetPath);
  } catch (error) {
    if (error?.code === "ENOENT" || error?.code === "ENOTDIR") {
      return null;
    }
    throw error;
  }
}

/**
 * Returns whether `targetPath` is a regular file. False for a symlink or a
 * directory. Use it to tell whether an earlier run left a video behind.
 */
export function isExistingRegularFile(targetPath) {
  return Boolean(lstatOrNull(targetPath)?.isFile());
}
