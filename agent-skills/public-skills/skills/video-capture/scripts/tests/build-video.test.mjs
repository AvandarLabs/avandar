import assert from "node:assert/strict";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { buildVideo } from "../lib/build-video/build-video.mjs";
import { withTempDir } from "./helpers/with-temp-dir.mjs";

function _withFakeMediaTools(root, run) {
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
  const originalFfmpeg = process.env.FFMPEG;
  const originalFfprobe = process.env.FFPROBE;
  process.env.FFMPEG = fakeFfmpeg;
  process.env.FFPROBE = fakeFfprobe;
  try {
    return run();
  } finally {
    if (originalFfmpeg === undefined) {
      delete process.env.FFMPEG;
    } else {
      process.env.FFMPEG = originalFfmpeg;
    }
    if (originalFfprobe === undefined) {
      delete process.env.FFPROBE;
    } else {
      process.env.FFPROBE = originalFfprobe;
    }
  }
}

describe("buildVideo failure and cleanup boundaries", () => {
  it("retains the backup staging directory when rollback fails instead of deleting backups", () => {
    withTempDir((root) => {
      _withFakeMediaTools(root, () => {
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
      _withFakeMediaTools(root, () => {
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
});
