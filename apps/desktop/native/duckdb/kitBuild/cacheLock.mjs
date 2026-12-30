/**
 * Cross-process cache lock acquisition, stale-lock recovery, and scratch
 * directory cleanup helpers used by `buildKit`.
 */
import fs from "node:fs";
import path from "node:path";
import {
  LOCK_POLL_MS,
  LOCK_TIMEOUT_MS,
  STALE_OWNERLESS_LOCK_MS,
} from "./constants.mjs";

function _tryRemoveEmptyDir(dirPath) {
  try {
    fs.rmdirSync(dirPath);
    return true;
  } catch (error) {
    if (error?.code === "ENOENT") {
      return true;
    }
    if (error?.code === "ENOTEMPTY" || error?.code === "EEXIST") {
      return false;
    }
    throw error;
  }
}

function _tryUnlinkAgedLockEntry(entryPath, staleLockMs) {
  try {
    const stat = fs.statSync(entryPath);
    if (!stat.isFile()) {
      return false;
    }
    if (Date.now() - stat.mtimeMs >= staleLockMs) {
      fs.rmSync(entryPath, { force: true });
      return true;
    }
    return false;
  } catch (error) {
    return error?.code === "ENOENT";
  }
}

function _tryClearLockEntry(lockDir, entryName, staleLockMs) {
  const entryPath = path.join(lockDir, entryName);
  let rawContent;
  try {
    rawContent = fs.readFileSync(entryPath, "utf8");
  } catch (error) {
    if (error?.code === "ENOENT") {
      return true;
    }
    return _tryUnlinkAgedLockEntry(entryPath, staleLockMs);
  }

  let owner;
  try {
    owner = JSON.parse(rawContent);
  } catch {
    return _tryUnlinkAgedLockEntry(entryPath, staleLockMs);
  }

  const hasValidPid =
    typeof owner?.pid === "number" &&
    Number.isInteger(owner.pid) &&
    owner.pid > 0;
  if (!hasValidPid) {
    return _tryUnlinkAgedLockEntry(entryPath, staleLockMs);
  }
  if (owner.pid === process.pid) {
    return false;
  }

  try {
    process.kill(owner.pid, 0);
    return false;
  } catch (error) {
    if (error?.code === "ESRCH") {
      fs.rmSync(entryPath, { force: true });
      return true;
    }
    return false;
  }
}

function _tryClearStaleLock(lockDir, staleLockMs = STALE_OWNERLESS_LOCK_MS) {
  let entries;
  try {
    entries = fs.readdirSync(lockDir);
  } catch (error) {
    if (error?.code === "ENOENT") {
      return true;
    }
    throw error;
  }

  if (entries.length === 0) {
    try {
      const stat = fs.statSync(lockDir);
      return Date.now() - stat.mtimeMs >= staleLockMs
        ? _tryRemoveEmptyDir(lockDir)
        : false;
    } catch (error) {
      if (error?.code === "ENOENT") {
        return true;
      }
      throw error;
    }
  }

  const clearedAnyEntry = entries.reduce((didClear, entryName) => {
    const entryCleared = _tryClearLockEntry(lockDir, entryName, staleLockMs);
    return didClear || entryCleared;
  }, false);

  return clearedAnyEntry ? _tryRemoveEmptyDir(lockDir) : false;
}

function _tryAtomicLockAcquire(options) {
  const { versionDir, lockDir, digestPrefix, ownerFileName, lockToken } =
    options;
  // Publish a pre-populated sibling directory via atomic rename so no
  // contender can observe a lock directory with a missing or empty owner file.
  const prepDir = path.join(
    versionDir,
    `.lock-prep-${digestPrefix}-${process.pid}-${lockToken}`,
  );
  fs.mkdirSync(prepDir);

  let acquired = false;
  try {
    fs.writeFileSync(
      path.join(prepDir, ownerFileName),
      `${JSON.stringify({ pid: process.pid, token: lockToken, createdAt: Date.now() })}\n`,
      "utf8",
    );
    try {
      fs.renameSync(prepDir, lockDir);
      acquired = true;
    } catch (error) {
      if (error?.code !== "ENOTEMPTY" && error?.code !== "EEXIST") {
        throw error;
      }
    }
  } finally {
    if (!acquired) {
      fs.rmSync(prepDir, { recursive: true, force: true });
    }
  }
  return acquired;
}

/**
 * Acquires the per-input-digest cache lock directory, polling and reclaiming
 * stale or dead-PID locks until acquired or `deadlineMs` expires. Called by
 * `buildKit`.
 */
export async function acquireKeyLock(options) {
  const {
    versionDir,
    lockDir,
    digestPrefix,
    ownerFileName,
    lockToken,
    lockPollMs = LOCK_POLL_MS,
    staleLockMs = STALE_OWNERLESS_LOCK_MS,
    deadlineMs = Date.now() + LOCK_TIMEOUT_MS,
  } = options;

  if (_tryAtomicLockAcquire(options)) {
    return;
  }
  if (Date.now() > deadlineMs) {
    throw new Error(`Timed out waiting for build lock: ${lockDir}`);
  }

  const cleared = _tryClearStaleLock(lockDir, staleLockMs);
  if (!cleared) {
    await new Promise((resolve) => {
      setTimeout(resolve, lockPollMs);
    });
  } else {
    await Promise.resolve();
  }

  return acquireKeyLock({
    versionDir,
    lockDir,
    digestPrefix,
    ownerFileName,
    lockToken,
    lockPollMs,
    staleLockMs,
    deadlineMs,
  });
}

/**
 * Releases this holder's cache lock by removing its unique owner file and
 * non-recursively removing the lock directory. Called by `buildKit`.
 */
export function releaseKeyLock(lockDir, ownerFileName) {
  fs.rmSync(path.join(lockDir, ownerFileName), { force: true });
  _tryRemoveEmptyDir(lockDir);
}

/**
 * Removes stale sibling subdirectories matching `prefix` inside `parentDir`.
 * Called by `buildKit` before starting a fresh build.
 */
export function removeMatchingSubdirs(parentDir, prefix) {
  if (!fs.existsSync(parentDir)) {
    return;
  }
  fs.readdirSync(parentDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && entry.name.startsWith(prefix))
    .forEach((entry) => {
      fs.rmSync(path.join(parentDir, entry.name), {
        recursive: true,
        force: true,
      });
    });
}
