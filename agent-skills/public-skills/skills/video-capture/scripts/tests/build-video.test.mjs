import assert from "node:assert/strict";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { commitPaths } from "../lib/build-video.mjs";

function withTempDir(run) {
  const dir = mkdtempSync(join(tmpdir(), "vc-commit-test-"));
  try {
    return run(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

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
