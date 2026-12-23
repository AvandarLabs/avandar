import {
  accessSync,
  constants,
  lstatSync,
  mkdirSync,
  renameSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { lstatOrNull } from "../file-checks.mjs";
import { assertSafeRealPath } from "../paths.mjs";

function _assertEntryKind({ stat, expectedKind, path, role }) {
  if (stat.isSymbolicLink()) {
    throw new Error(`Refusing to operate on symlink ${role} "${path}".`);
  }
  if (expectedKind === "file" && !stat.isFile()) {
    throw new Error(
      `Expected ${role} "${path}" to be a regular file, found another entry type.`,
    );
  }
  if (expectedKind === "directory" && !stat.isDirectory()) {
    throw new Error(
      `Expected ${role} "${path}" to be a directory, found another entry type.`,
    );
  }
}

function _assertSafeTarget({ baseDir, operation }) {
  assertSafeRealPath({
    baseDir,
    targetPath: operation.targetPath,
    label: operation.label ?? "output path",
  });
}

function _validateOperation({ baseDir, operation }) {
  const { sourcePath, targetPath, expectedKind } = operation;
  if (sourcePath !== null) {
    _assertEntryKind({
      stat: lstatSync(sourcePath),
      expectedKind,
      path: sourcePath,
      role: "staged source",
    });
  }
  _assertSafeTarget({ baseDir, operation });
  const targetStat = lstatOrNull(targetPath);
  if (sourcePath === null && !targetStat) {
    // Nothing to move or remove, so a read-only parent does no harm.
    return;
  }
  const parentDir = dirname(targetPath);
  if (lstatOrNull(parentDir)) {
    accessSync(parentDir, constants.W_OK);
  }
  if (targetStat) {
    _assertEntryKind({
      stat: targetStat,
      expectedKind,
      path: targetPath,
      role: "target path",
    });
  }
}

function _tryRename({ from, to, rename }) {
  try {
    rename(from, to);
    return true;
  } catch {
    return false;
  }
}

/**
 * Undoes a partly applied commit, newest swap first, and records on `error`
 * what could not be recovered.
 */
function _rollBack({ error, promoted, backups, backupDir, rename }) {
  const unrecoveredTargets = new Set();
  let hasRetainedBackups = false;
  [...promoted].reverse().forEach(({ sourcePath, targetPath }) => {
    if (!_tryRename({ from: targetPath, to: sourcePath, rename })) {
      unrecoveredTargets.add(targetPath);
    }
  });
  [...backups].reverse().forEach(({ targetPath, backupPath }) => {
    if (_tryRename({ from: backupPath, to: targetPath, rename })) {
      // The restore replaced whatever a failed reversal left behind.
      unrecoveredTargets.delete(targetPath);
    } else {
      unrecoveredTargets.add(targetPath);
      hasRetainedBackups = true;
    }
  });
  error.rollbackFailed = unrecoveredTargets.size > 0;
  if (error.rollbackFailed) {
    error.unrecoveredTargets = [...unrecoveredTargets];
    error.message = `${error.message} Rollback failed for ${error.unrecoveredTargets.join(", ")}.`;
  }
  if (hasRetainedBackups) {
    error.backupDir = backupDir;
    error.message = `${error.message} Backup files were preserved in "${backupDir}".`;
  }
}

/**
 * Moves a batch of staged files and directories into `baseDir`, all or
 * nothing, so `buildVideo` never leaves a new video beside old captions. An
 * operation whose `sourcePath` is null only removes what is at its target.
 *
 * When a move fails, every earlier version is put back and the error is
 * rethrown with `rollbackFailed`. If some could not be put back, the error
 * also lists `unrecoveredTargets`, and names `backupDir` when it still holds
 * their earlier versions, so the caller must keep that directory.
 */
export function commitPaths({
  baseDir,
  operations,
  backupDir,
  rename = renameSync,
}) {
  operations.forEach((operation) => {
    _validateOperation({ baseDir, operation });
  });
  const backups = [];
  const promoted = [];
  try {
    // Every target is backed up before any new output is placed.
    operations.forEach((operation, index) => {
      const { sourcePath, targetPath } = operation;
      if (sourcePath !== null) {
        mkdirSync(dirname(targetPath), { recursive: true });
      }
      _assertSafeTarget({ baseDir, operation });
      if (lstatOrNull(targetPath)) {
        const backupPath = join(backupDir, `backup-${index}`);
        rename(targetPath, backupPath);
        backups.push({ targetPath, backupPath });
      }
    });
    operations
      .filter((operation) => operation.sourcePath !== null)
      .forEach((operation) => {
        rename(operation.sourcePath, operation.targetPath);
        promoted.push(operation);
      });
  } catch (error) {
    _rollBack({ error, promoted, backups, backupDir, rename });
    throw error;
  }
}
