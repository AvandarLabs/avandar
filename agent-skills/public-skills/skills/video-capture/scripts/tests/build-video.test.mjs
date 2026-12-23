import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
  buildVideo,
  commitPaths,
  formatBuildFailure,
} from "../lib/build-video.mjs";

const BUILD_SCRIPT = fileURLToPath(new URL("../build.mjs", import.meta.url));
const CAPTURE_SCRIPT = fileURLToPath(
  new URL("../capture.mjs", import.meta.url),
);

function withTempDir(run) {
  const dir = mkdtempSync(join(tmpdir(), "vc-commit-test-"));
  try {
    return run(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function withFakeMediaTools(root, run) {
  const fakeFfmpeg = join(root, "fake-ffmpeg.mjs");
  const fakeFfprobe = join(root, "fake-ffprobe.mjs");
  writeFileSync(
    fakeFfmpeg,
    `#!${process.execPath}\nimport { writeFileSync } from "node:fs";\nwriteFileSync(process.argv.at(-1), "new-encoded-mp4");\n`,
  );
  writeFileSync(
    fakeFfprobe,
    `#!${process.execPath}\nconsole.log("0.200000");\n`,
  );
  chmodSync(fakeFfmpeg, 0o755);
  chmodSync(fakeFfprobe, 0o755);
  const prevFfmpeg = process.env.FFMPEG;
  const prevFfprobe = process.env.FFPROBE;
  process.env.FFMPEG = fakeFfmpeg;
  process.env.FFPROBE = fakeFfprobe;
  try {
    return run();
  } finally {
    if (prevFfmpeg === undefined) {
      delete process.env.FFMPEG;
    } else {
      process.env.FFMPEG = prevFfmpeg;
    }
    if (prevFfprobe === undefined) {
      delete process.env.FFPROBE;
    } else {
      process.env.FFPROBE = prevFfprobe;
    }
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

describe("buildVideo failure and cleanup boundaries", () => {
  it("retains the backup staging directory when rollback fails instead of deleting backups", () => {
    withTempDir((root) => {
      withFakeMediaTools(root, () => {
        const outDir = join(root, "out");
        const rawDir = join(root, "raw");
        mkdirSync(outDir, { recursive: true });
        mkdirSync(rawDir, { recursive: true });
        writeFileSync(join(rawDir, "seg.webm"), "fake-webm");

        const priorMp4 = join(outDir, "demo.mp4");
        const priorSrt = join(outDir, "demo.srt");
        writeFileSync(priorMp4, "prior-mp4");
        writeFileSync(priorSrt, "prior-srt");

        const doubleFaultRename = (from, to) => {
          if (to === priorSrt && !from.endsWith("backup-1")) {
            throw new Error("Simulated SRT promote failure");
          }
          if (to === priorSrt && from.endsWith("backup-1")) {
            throw new Error("Simulated SRT restore failure");
          }
          return renameSync(from, to);
        };

        let caught = null;
        try {
          buildVideo({
            outDir,
            rawDir,
            name: "demo",
            segments: [
              {
                file: "seg.webm",
                trimStart: 0,
                trimEnd: 0.2,
                captions: [{ start: 0, end: 0.2, text: "Hi" }],
              },
            ],
            withReviewFrames: false,
            rename: doubleFaultRename,
          });
        } catch (error) {
          caught = error;
        }

        assert.ok(caught);
        assert.equal(caught.rollbackFailed, true);
        assert.equal(caught.priorVideoUntouched, false);
        assert.ok(existsSync(caught.backupDir));
        assert.equal(
          readFileSync(join(caught.backupDir, "backup-1"), "utf8"),
          "prior-srt",
        );
        assert.deepEqual(caught.unrecoveredTargets, [priorSrt]);
      });
    });
  });

  it("reports post-commit staging cleanup failure as a warning without claiming the prior video was untouched", () => {
    withTempDir((root) => {
      withFakeMediaTools(root, () => {
        const outDir = join(root, "out");
        const rawDir = join(root, "raw");
        mkdirSync(outDir, { recursive: true });
        mkdirSync(rawDir, { recursive: true });
        writeFileSync(join(rawDir, "seg.webm"), "fake-webm");

        const priorMp4 = join(outDir, "demo.mp4");
        writeFileSync(priorMp4, "prior-mp4");

        const result = buildVideo({
          outDir,
          rawDir,
          name: "demo",
          segments: [
            {
              file: "seg.webm",
              trimStart: 0,
              trimEnd: 0.2,
              captions: [{ start: 0, end: 0.2, text: "New caption" }],
            },
          ],
          withReviewFrames: false,
          removeStageDir: () => new Error("ENOTEMPTY: simulated locked backup"),
        });

        assert.equal(result.cleanupWarnings.length, 1);
        assert.match(result.cleanupWarnings[0].message, /ENOTEMPTY/);
        assert.ok(existsSync(result.cleanupWarnings[0].dir));
        assert.equal(readFileSync(priorMp4, "utf8"), "new-encoded-mp4");
        assert.match(
          readFileSync(join(outDir, "demo.srt"), "utf8"),
          /New caption/,
        );
      });
    });
  });

  it("prints the untouched earlier-video note on preflight and malformed-manifest failures in build.mjs and capture.mjs", () => {
    withTempDir((root) => {
      const outDir = join(root, "out");
      mkdirSync(join(outDir, "raw", "demo"), { recursive: true });
      const priorMp4 = join(outDir, "demo.mp4");
      writeFileSync(priorMp4, "prior-mp4");
      writeFileSync(join(outDir, "raw", "demo", "segments.json"), "{bad json");

      let buildStderr = "";
      try {
        execFileSync(process.execPath, [BUILD_SCRIPT, outDir, "demo"], {
          stdio: "pipe",
        });
        assert.fail("Expected build.mjs to fail on malformed manifest");
      } catch (error) {
        buildStderr = error.stderr.toString();
      }
      assert.match(
        buildStderr,
        /is from an earlier run and was left untouched/,
      );
      assert.equal(readFileSync(priorMp4, "utf8"), "prior-mp4");

      const captureOut = join(root, "capture-out");
      const outside = join(root, "outside");
      mkdirSync(captureOut, { recursive: true });
      mkdirSync(outside, { recursive: true });
      const capturePriorMp4 = join(captureOut, "demo.mp4");
      writeFileSync(capturePriorMp4, "prior-capture-mp4");
      symlinkSync(outside, join(captureOut, "raw"));
      const scenePath = join(root, "scene.mjs");
      writeFileSync(
        scenePath,
        'export const video = { name: "demo" };\nexport default async function record() {}\n',
      );

      let captureStderr = "";
      try {
        execFileSync(
          process.execPath,
          [CAPTURE_SCRIPT, scenePath, "--out", captureOut],
          { stdio: "pipe" },
        );
        assert.fail("Expected capture.mjs to fail on symlinked out/raw");
      } catch (error) {
        captureStderr = error.stderr.toString();
      }
      assert.match(captureStderr, /Refusing to follow symlink/);
      assert.match(
        captureStderr,
        /is from an earlier run and was left untouched/,
      );
      assert.equal(readFileSync(capturePriorMp4, "utf8"), "prior-capture-mp4");
    });
  });

  it("removes the capture stage and keeps the untouched note when a scene throws a value that cannot carry properties", () => {
    withTempDir((root) => {
      const playwrightDir = join(root, "node_modules", "playwright");
      mkdirSync(playwrightDir, { recursive: true });
      writeFileSync(
        join(playwrightDir, "index.js"),
        "exports.chromium = { launch: async () => ({ close: async () => {} }) };\n",
      );
      const outDir = join(root, "out");
      mkdirSync(outDir, { recursive: true });
      const priorMp4 = join(outDir, "demo.mp4");
      writeFileSync(priorMp4, "prior-mp4");
      const scenePath = join(root, "scene.mjs");

      const thrownValues = [
        { expression: "null", shown: /null/ },
        { expression: '"scene gave up"', shown: /scene gave up/ },
        {
          expression: 'Object.freeze(new Error("frozen failure"))',
          shown: /frozen failure/,
        },
      ];
      for (const { expression, shown } of thrownValues) {
        writeFileSync(
          scenePath,
          `export const video = { name: "demo" };\nexport default async function record() { throw ${expression}; }\n`,
        );
        const { status, stderr } = spawnSync(
          process.execPath,
          [CAPTURE_SCRIPT, scenePath, "--out", outDir],
          { cwd: root, encoding: "utf8" },
        );
        assert.equal(status, 1);
        assert.doesNotMatch(stderr, /TypeError/);
        assert.match(stderr, shown);
        assert.match(stderr, /is from an earlier run and was left untouched/);
        assert.deepEqual(readdirSync(outDir), ["demo.mp4"]);
        assert.equal(readFileSync(priorMp4, "utf8"), "prior-mp4");
      }
    });
  });
});
