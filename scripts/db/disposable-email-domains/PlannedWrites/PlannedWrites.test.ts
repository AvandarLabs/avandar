import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { RefreshFailure } from "../RefreshFailure/RefreshFailure";
import { PlannedWrites } from "./PlannedWrites";
import type { PlannedWrite } from "./PlannedWrites";

let scratchDirectory = "";

beforeEach(() => {
  scratchDirectory = mkdtempSync(join(tmpdir(), "planned-writes-"));
});

afterEach(() => {
  rmSync(scratchDirectory, { recursive: true, force: true });
});

/** Runs a callback, returning the error it throws, or undefined. */
function _captureError(run: () => unknown): unknown {
  try {
    run();
  } catch (error) {
    return error;
  }
  return undefined;
}

/** The fix a stop carries, or a marker when the error is not a stop. */
function _fixOf(error: unknown): string {
  return RefreshFailure.isFailure(error) ? error.fix : "not a refresh failure";
}

/** The upstream, migration, and effective writes, in the refresh's order. */
function _makeListWrites(
  options: Readonly<{
    upstreamPath: string;
    migrationPath: string;
    effectivePath: string;
  }>,
): PlannedWrite[] {
  return [
    { targetPath: options.upstreamPath, fileContents: "new upstream" },
    { targetPath: options.migrationPath, fileContents: "migration" },
    { targetPath: options.effectivePath, fileContents: "new effective" },
  ];
}

describe("PlannedWrites.keepChangedWrites", () => {
  it("drops a write whose target already holds the planned text", () => {
    const targetPath = join(scratchDirectory, "list.txt");
    writeFileSync(targetPath, "same text");

    const keptWrites = PlannedWrites.keepChangedWrites({
      writes: [{ targetPath, fileContents: "same text" }],
    });

    expect(keptWrites).toEqual([]);
  });

  it("keeps a write whose target holds different text", () => {
    const write = {
      targetPath: join(scratchDirectory, "list.txt"),
      fileContents: "new text",
    };
    writeFileSync(write.targetPath, "old text");

    const keptWrites = PlannedWrites.keepChangedWrites({ writes: [write] });

    expect(keptWrites).toEqual([write]);
  });

  it("keeps a write whose target does not exist yet", () => {
    const write = {
      targetPath: join(scratchDirectory, "new.sql"),
      fileContents: "create table",
    };

    const keptWrites = PlannedWrites.keepChangedWrites({ writes: [write] });

    expect(keptWrites).toEqual([write]);
  });
});

describe("PlannedWrites.applyInOrder", () => {
  it("returns the names of the files it updated, in the order it wrote them", () => {
    const writes = [
      { targetPath: join(scratchDirectory, "a.txt"), fileContents: "a" },
      { targetPath: join(scratchDirectory, "b.txt"), fileContents: "b" },
    ];

    const updatedFileNames = PlannedWrites.applyInOrder({ writes });

    expect(updatedFileNames).toEqual(["a.txt", "b.txt"]);
  });

  it("writes the upstream list before the migration", () => {
    const upstreamPath = join(scratchDirectory, "upstream-blocklist.txt");
    const migrationPath = join(scratchDirectory, "20261207_sync.sql");
    const effectivePath = join(scratchDirectory, "effective.txt");
    writeFileSync(upstreamPath, "old upstream");
    writeFileSync(effectivePath, "old effective");
    // A directory in the way makes the migration's rename fail.
    mkdirSync(migrationPath);

    _captureError(() => {
      return PlannedWrites.applyInOrder({
        writes: _makeListWrites({ upstreamPath, migrationPath, effectivePath }),
      });
    });

    expect(readFileSync(upstreamPath, "utf8")).toBe("new upstream");
  });

  it("leaves effective.txt unchanged when the migration cannot be written", () => {
    const upstreamPath = join(scratchDirectory, "upstream-blocklist.txt");
    const migrationPath = join(scratchDirectory, "20261207_sync.sql");
    const effectivePath = join(scratchDirectory, "effective.txt");
    writeFileSync(upstreamPath, "old upstream");
    writeFileSync(effectivePath, "old effective");
    mkdirSync(migrationPath);

    _captureError(() => {
      return PlannedWrites.applyInOrder({
        writes: _makeListWrites({ upstreamPath, migrationPath, effectivePath }),
      });
    });

    expect(readFileSync(effectivePath, "utf8")).toBe("old effective");
  });

  it("removes every staged file when staging fails", () => {
    const firstPath = join(scratchDirectory, "a.txt");
    const unstageablePath = join(
      scratchDirectory,
      "missing-directory",
      "b.txt",
    );

    _captureError(() => {
      return PlannedWrites.applyInOrder({
        writes: [
          { targetPath: firstPath, fileContents: "a" },
          { targetPath: unstageablePath, fileContents: "b" },
        ],
      });
    });

    expect(existsSync(`${firstPath}.tmp`)).toBe(false);
  });

  it("removes the staged files that were not renamed when a rename fails", () => {
    const blockedPath = join(scratchDirectory, "b.txt");
    const laterPath = join(scratchDirectory, "c.txt");
    mkdirSync(blockedPath);

    _captureError(() => {
      return PlannedWrites.applyInOrder({
        writes: [
          { targetPath: join(scratchDirectory, "a.txt"), fileContents: "a" },
          { targetPath: blockedPath, fileContents: "b" },
          { targetPath: laterPath, fileContents: "c" },
        ],
      });
    });

    expect(existsSync(`${blockedPath}.tmp`)).toBe(false);
    expect(existsSync(`${laterPath}.tmp`)).toBe(false);
  });

  it("names the fix planned for a write that completed before a later write failed", () => {
    const blockedEffectivePath = join(scratchDirectory, "effective.txt");
    mkdirSync(blockedEffectivePath);

    const error = _captureError(() => {
      return PlannedWrites.applyInOrder({
        writes: [
          {
            targetPath: join(scratchDirectory, "migration.sql"),
            fileContents: "migration",
            fixIfLaterWriteFails: "Delete the migration first.",
          },
          { targetPath: blockedEffectivePath, fileContents: "effective" },
        ],
      });
    });

    expect(_fixOf(error)).toBe("Delete the migration first.");
  });

  it("names the files already updated when a later write fails without a planned fix", () => {
    const blockedPath = join(scratchDirectory, "effective.txt");
    mkdirSync(blockedPath);

    const error = _captureError(() => {
      return PlannedWrites.applyInOrder({
        writes: [
          {
            targetPath: join(scratchDirectory, "upstream-blocklist.txt"),
            fileContents: "upstream",
          },
          { targetPath: blockedPath, fileContents: "effective" },
        ],
      });
    });

    expect(_fixOf(error)).toContain("Already updated: upstream-blocklist.txt");
  });
});
