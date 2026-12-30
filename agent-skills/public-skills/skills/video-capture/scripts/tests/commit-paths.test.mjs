import assert from "node:assert/strict";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { formatBuildFailure } from "../lib/build-video/build-failure.mjs";
import { commitPaths } from "../lib/build-video/commit-paths.mjs";
import { withTempDir } from "./helpers/with-temp-dir.mjs";

describe("commitPaths", () => {
  it("rolls back all earlier swaps when a later rename fails", () => {
    withTempDir((root) => {
      const outDir = join(root, "out");
      const stageDir = join(outDir, ".stage");
      mkdirSync(join(outDir, "raw", "demo"), { recursive: true });
      mkdirSync(join(stageDir, "raw"), { recursive: true });

      const mp4Target = join(outDir, "demo.mp4");
      const srtTarget = join(outDir, "demo.srt");
      const rawTarget = join(outDir, "raw", "demo");
      writeFileSync(mp4Target, "take-A-mp4");
      writeFileSync(srtTarget, "take-A-srt");
      writeFileSync(join(rawTarget, "segments.json"), "take-A-raw");

      const mp4Stage = join(stageDir, "demo.mp4");
      const srtStage = join(stageDir, "demo.srt");
      const rawStage = join(stageDir, "raw");
      writeFileSync(mp4Stage, "take-B-mp4");
      writeFileSync(srtStage, "take-B-srt");
      writeFileSync(join(rawStage, "segments.json"), "take-B-raw");

      let failedOnce = false;
      const flakyRename = (from, to) => {
        if (!failedOnce && to === srtTarget) {
          failedOnce = true;
          throw new Error("Simulated EPERM on SRT promotion");
        }
        return renameSync(from, to);
      };

      assert.throws(
        () =>
          commitPaths({
            baseDir: outDir,
            backupDir: stageDir,
            rename: flakyRename,
            operations: [
              {
                sourcePath: mp4Stage,
                targetPath: mp4Target,
                expectedKind: "file",
                label: "video path",
              },
              {
                sourcePath: srtStage,
                targetPath: srtTarget,
                expectedKind: "file",
                label: "SRT path",
              },
              {
                sourcePath: rawStage,
                targetPath: rawTarget,
                expectedKind: "directory",
                label: "raw directory",
              },
            ],
          }),
        /Simulated EPERM on SRT promotion/,
      );

      assert.equal(readFileSync(mp4Target, "utf8"), "take-A-mp4");
      assert.equal(readFileSync(srtTarget, "utf8"), "take-A-srt");
      assert.equal(
        readFileSync(join(rawTarget, "segments.json"), "utf8"),
        "take-A-raw",
      );
    });
  });

  describe("with an operation that only removes its target", () => {
    const commitWithRemoval = ({ outDir, removedDir, rename }) => {
      const stageDir = join(outDir, ".stage");
      mkdirSync(stageDir, { recursive: true });
      writeFileSync(join(stageDir, "demo.mp4"), "new-mp4");
      commitPaths({
        baseDir: outDir,
        backupDir: stageDir,
        rename,
        operations: [
          {
            sourcePath: join(stageDir, "demo.mp4"),
            targetPath: join(outDir, "demo.mp4"),
            expectedKind: "file",
          },
          {
            sourcePath: null,
            targetPath: removedDir,
            expectedKind: "directory",
          },
        ],
      });
    };

    it("puts the target back when a later move fails", () => {
      withTempDir((outDir) => {
        const removedDir = join(outDir, "review", "demo");
        mkdirSync(removedDir, { recursive: true });
        writeFileSync(join(removedDir, "frame-01.jpg"), "prior");
        const rename = (from, to) => {
          if (to === join(outDir, "demo.mp4")) {
            throw new Error("Simulated promotion failure");
          }
          return renameSync(from, to);
        };
        assert.throws(() => {
          commitWithRemoval({ outDir, removedDir, rename });
        }, /Simulated promotion failure/);
        assert.equal(
          readFileSync(join(removedDir, "frame-01.jpg"), "utf8"),
          "prior",
        );
      });
    });

    it("creates no folder when there is nothing to remove", () => {
      withTempDir((outDir) => {
        const removedDir = join(outDir, "review", "demo");
        commitWithRemoval({ outDir, removedDir });
        assert.equal(existsSync(join(outDir, "review")), false);
      });
    });

    /** Commits while `review/`, which holds another video's, is read-only. */
    const commitWithReadOnlyReview = ({ outDir, removedDir }) => {
      const reviewDir = join(outDir, "review");
      mkdirSync(join(reviewDir, "other"), { recursive: true });
      chmodSync(reviewDir, 0o555);
      try {
        commitWithRemoval({ outDir, removedDir });
      } finally {
        chmodSync(reviewDir, 0o755);
      }
    };

    it("needs no write access when there is nothing to remove", () => {
      withTempDir((outDir) => {
        const removedDir = join(outDir, "review", "demo");
        commitWithReadOnlyReview({ outDir, removedDir });
        assert.equal(readFileSync(join(outDir, "demo.mp4"), "utf8"), "new-mp4");
        assert.equal(existsSync(join(outDir, "review", "other")), true);
      });
    });

    // Nothing is read-only to the root user.
    const isRoot = process.getuid?.() === 0;
    it(
      "moves nothing when it may not remove the target",
      { skip: isRoot },
      () => {
        withTempDir((outDir) => {
          const removedDir = join(outDir, "review", "demo");
          mkdirSync(removedDir, { recursive: true });
          writeFileSync(join(outDir, "demo.mp4"), "prior-mp4");
          assert.throws(() => {
            commitWithReadOnlyReview({ outDir, removedDir });
          }, /EACCES/);
          assert.equal(
            readFileSync(join(outDir, "demo.mp4"), "utf8"),
            "prior-mp4",
          );
          assert.equal(existsSync(removedDir), true);
        });
      },
    );
  });

  it("records backupDir and unrecovered targets when both promotion and rollback fail", () => {
    withTempDir((root) => {
      const outDir = join(root, "out");
      const stageDir = join(outDir, ".stage");
      mkdirSync(stageDir, { recursive: true });

      const mp4Target = join(outDir, "demo.mp4");
      const srtTarget = join(outDir, "demo.srt");
      writeFileSync(mp4Target, "old-mp4");
      writeFileSync(srtTarget, "old-srt");
      const mp4Stage = join(stageDir, "demo.mp4");
      const srtStage = join(stageDir, "demo.srt");
      writeFileSync(mp4Stage, "new-mp4");
      writeFileSync(srtStage, "new-srt");

      const doubleFaultRename = (from, to) => {
        if (from === srtStage && to === srtTarget) {
          throw new Error("Simulated promotion failure on SRT");
        }
        if (from === join(stageDir, "backup-1") && to === srtTarget) {
          throw new Error("Simulated restore failure on SRT backup");
        }
        return renameSync(from, to);
      };

      let caught = null;
      try {
        commitPaths({
          baseDir: outDir,
          backupDir: stageDir,
          rename: doubleFaultRename,
          operations: [
            {
              sourcePath: mp4Stage,
              targetPath: mp4Target,
              expectedKind: "file",
              label: "video path",
            },
            {
              sourcePath: srtStage,
              targetPath: srtTarget,
              expectedKind: "file",
              label: "SRT path",
            },
          ],
        });
      } catch (error) {
        caught = error;
      }

      assert.ok(caught);
      assert.equal(caught.rollbackFailed, true);
      assert.equal(caught.backupDir, stageDir);
      assert.deepEqual(caught.unrecoveredTargets, [srtTarget]);
      assert.equal(readFileSync(mp4Target, "utf8"), "old-mp4");
      assert.equal(readFileSync(join(stageDir, "backup-1"), "utf8"), "old-srt");
      const formatted = formatBuildFailure(caught);
      assert.match(formatted, /Recovery: rollback failed/);
      assert.doesNotMatch(formatted, /was left untouched/);
    });
  });

  it("reports a clean rollback when restoring a backup recovers a target whose reversal failed", () => {
    withTempDir((root) => {
      const outDir = join(root, "out");
      const stageDir = join(outDir, ".stage");
      mkdirSync(stageDir, { recursive: true });

      const mp4Target = join(outDir, "demo.mp4");
      const srtTarget = join(outDir, "demo.srt");
      writeFileSync(mp4Target, "old-mp4");
      writeFileSync(srtTarget, "old-srt");
      const mp4Stage = join(stageDir, "demo.mp4");
      const srtStage = join(stageDir, "demo.srt");
      writeFileSync(mp4Stage, "new-mp4");
      writeFileSync(srtStage, "new-srt");

      const flakyRename = (from, to) => {
        if (from === srtStage && to === srtTarget) {
          throw new Error("Simulated promotion failure on SRT");
        }
        if (from === mp4Target && to === mp4Stage) {
          throw new Error("Simulated reversal failure on MP4");
        }
        return renameSync(from, to);
      };

      let caught = null;
      try {
        commitPaths({
          baseDir: outDir,
          backupDir: stageDir,
          rename: flakyRename,
          operations: [
            {
              sourcePath: mp4Stage,
              targetPath: mp4Target,
              expectedKind: "file",
              label: "video path",
            },
            {
              sourcePath: srtStage,
              targetPath: srtTarget,
              expectedKind: "file",
              label: "SRT path",
            },
          ],
        });
      } catch (error) {
        caught = error;
      }

      assert.ok(caught);
      assert.equal(readFileSync(mp4Target, "utf8"), "old-mp4");
      assert.equal(readFileSync(srtTarget, "utf8"), "old-srt");
      assert.equal(caught.rollbackFailed, false);
      assert.equal(caught.unrecoveredTargets, undefined);
      assert.equal(caught.backupDir, undefined);
      assert.equal(caught.message, "Simulated promotion failure on SRT");
    });
  });

  it("does not claim backups were kept when the unrecovered target never had one", () => {
    withTempDir((root) => {
      const outDir = join(root, "out");
      const stageDir = join(outDir, ".stage");
      mkdirSync(stageDir, { recursive: true });

      const mp4Target = join(outDir, "demo.mp4");
      const srtTarget = join(outDir, "demo.srt");
      const mp4Stage = join(stageDir, "demo.mp4");
      const srtStage = join(stageDir, "demo.srt");
      writeFileSync(mp4Stage, "new-mp4");
      writeFileSync(srtStage, "new-srt");

      const flakyRename = (from, to) => {
        if (from === srtStage || from === mp4Target) {
          throw new Error("Simulated rename failure");
        }
        return renameSync(from, to);
      };

      let caught = null;
      try {
        commitPaths({
          baseDir: outDir,
          backupDir: stageDir,
          rename: flakyRename,
          operations: [
            {
              sourcePath: mp4Stage,
              targetPath: mp4Target,
              expectedKind: "file",
              label: "video path",
            },
            {
              sourcePath: srtStage,
              targetPath: srtTarget,
              expectedKind: "file",
              label: "SRT path",
            },
          ],
        });
      } catch (error) {
        caught = error;
      }

      assert.ok(caught);
      assert.equal(caught.rollbackFailed, true);
      assert.deepEqual(caught.unrecoveredTargets, [mp4Target]);
      assert.equal(caught.backupDir, undefined);
      const formatted = formatBuildFailure(caught);
      assert.match(formatted, /Recovery: rollback failed \(.*demo\.mp4\)/);
      assert.doesNotMatch(formatted, /backup files were/);
    });
  });

  it("refuses to overwrite a directory occupying a file target without deleting it", () => {
    withTempDir((root) => {
      const outDir = join(root, "out");
      const stageDir = join(outDir, ".stage");
      const dirOccupyingMp4 = join(outDir, "demo.mp4");
      mkdirSync(dirOccupyingMp4, { recursive: true });
      mkdirSync(stageDir, { recursive: true });
      writeFileSync(join(dirOccupyingMp4, "keep.txt"), "important");
      const mp4Stage = join(stageDir, "demo.mp4");
      writeFileSync(mp4Stage, "new-mp4");

      assert.throws(
        () =>
          commitPaths({
            baseDir: outDir,
            backupDir: stageDir,
            operations: [
              {
                sourcePath: mp4Stage,
                targetPath: dirOccupyingMp4,
                expectedKind: "file",
                label: "video path",
              },
            ],
          }),
        /Expected target path .* to be a regular file/,
      );
      assert.equal(
        readFileSync(join(dirOccupyingMp4, "keep.txt"), "utf8"),
        "important",
      );
    });
  });

  it("rejects symlinked parent directories pointing outside outDir without touching the victim", () => {
    withTempDir((root) => {
      const outDir = join(root, "out");
      const victimDir = join(root, "victim");
      const stageDir = join(outDir, ".stage");
      mkdirSync(join(victimDir, "demo"), { recursive: true });
      writeFileSync(join(victimDir, "demo", "keep.txt"), "untouched");
      mkdirSync(join(stageDir, "raw"), { recursive: true });
      writeFileSync(join(stageDir, "raw", "segments.json"), "staged");
      symlinkSync(victimDir, join(outDir, "raw"));

      assert.throws(
        () =>
          commitPaths({
            baseDir: outDir,
            backupDir: stageDir,
            operations: [
              {
                sourcePath: join(stageDir, "raw"),
                targetPath: join(outDir, "raw", "demo"),
                expectedKind: "directory",
                label: "raw directory",
              },
            ],
          }),
        /Refusing to follow symlink/,
      );
      assert.equal(
        readFileSync(join(victimDir, "demo", "keep.txt"), "utf8"),
        "untouched",
      );
    });
  });
});
