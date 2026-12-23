import assert from "node:assert/strict";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { buildVideo } from "../lib/build-video/build-video.mjs";
import { withTempDir } from "./helpers/with-temp-dir.mjs";

function _writeFakeFfprobe({
  toolPath,
  mp4Duration,
  mp4Size,
  recordingDuration,
}) {
  writeFileSync(
    toolPath,
    [
      `#!${process.execPath}`,
      "const isSizeProbe = process.argv.includes('stream=width,height');",
      "const isMp4 = process.argv.at(-1).endsWith('.mp4');",
      `const mp4Output = isSizeProbe ? "${mp4Size}" : "${mp4Duration}";`,
      `const recordingOutput = isSizeProbe ? "320x200" : "${recordingDuration}";`,
      "console.log(isMp4 ? mp4Output : recordingOutput);",
      "",
    ].join("\n"),
  );
}

/**
 * Runs `run` with a fake ffmpeg and ffprobe. `mp4Duration` and `mp4Size` are
 * what ffprobe prints for an encoded mp4, and `recordingDuration` what it
 * prints for a recording.
 */
function _withFakeMediaTools(
  root,
  run,
  {
    mp4Duration = "0.200000",
    mp4Size = "320x200",
    recordingDuration = "0.200000",
  } = {},
) {
  const fakeFfmpeg = join(root, "fake-ffmpeg.mjs");
  const fakeFfprobe = join(root, "fake-ffprobe.mjs");
  writeFileSync(
    fakeFfmpeg,
    `#!${process.execPath}\nimport { writeFileSync } from "node:fs";\nwriteFileSync(process.argv.at(-1), "new-encoded-mp4");\n`,
  );
  _writeFakeFfprobe({
    toolPath: fakeFfprobe,
    mp4Duration,
    mp4Size,
    recordingDuration,
  });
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

/**
 * Builds one "demo" segment without review frames, over an earlier video that
 * has some, next to another video's. Returns what happened.
 */
function _rebuildDemo({ root, trimStart = 0, trimEnd = 0.2, media }) {
  return _withFakeMediaTools(
    root,
    () => {
      const outDir = join(root, "out");
      const rawDir = join(root, "raw");
      mkdirSync(outDir);
      mkdirSync(rawDir);
      writeFileSync(join(rawDir, "seg.webm"), "fake-webm");
      writeFileSync(join(outDir, "demo.mp4"), "prior-mp4");
      ["demo", "other"].forEach((name) => {
        mkdirSync(join(outDir, "review", name), { recursive: true });
        writeFileSync(join(outDir, "review", name, "frame-01.jpg"), "prior");
      });
      let caught = null;
      try {
        buildVideo({
          outDir,
          rawDir,
          name: "demo",
          segments: [
            {
              file: "seg.webm",
              trimStart,
              trimEnd,
              captions: [{ start: 0, end: 5, text: "Hi" }],
            },
          ],
          withReviewFrames: false,
        });
      } catch (error) {
        caught = error;
      }
      return {
        caught,
        outDir,
        mp4: readFileSync(join(outDir, "demo.mp4"), "utf8"),
      };
    },
    media,
  );
}

describe("buildVideo trims and promotion", () => {
  it("builds a trim that slightly overshoots the recording, with captions ending on time", () => {
    withTempDir((root) => {
      const { caught, outDir, mp4 } = _rebuildDemo({ root, trimEnd: 0.27 });
      assert.equal(caught, null);
      assert.equal(mp4, "new-encoded-mp4");
      assert.match(
        readFileSync(join(outDir, "demo.srt"), "utf8"),
        /00:00:00,000 --> 00:00:00,200/,
      );
    });
  });

  it("removes only its own earlier review frames when it makes no new ones", () => {
    withTempDir((root) => {
      const { caught, outDir } = _rebuildDemo({ root });
      assert.equal(caught, null);
      assert.deepEqual(readdirSync(join(outDir, "review")), ["other"]);
      assert.deepEqual(readdirSync(join(outDir, "review", "other")), [
        "frame-01.jpg",
      ]);
      assert.deepEqual(readdirSync(outDir).sort(), [
        "demo.mp4",
        "demo.srt",
        "review",
      ]);
    });
  });

  it("keeps the earlier review frames when the build fails", () => {
    withTempDir((root) => {
      const { caught, outDir } = _rebuildDemo({
        root,
        media: { mp4Size: "" },
      });
      assert.ok(caught);
      assert.deepEqual(readdirSync(join(outDir, "review", "demo")), [
        "frame-01.jpg",
      ]);
    });
  });

  it("keeps the earlier video when a trim starts after the recording ends", () => {
    withTempDir((root) => {
      const { caught, mp4 } = _rebuildDemo({ root, trimStart: 2, trimEnd: 3 });
      assert.match(caught.message, /starts its trim at 2 s/);
      assert.equal(caught.priorVideoUntouched, true);
      assert.equal(mp4, "prior-mp4");
    });
  });

  it("keeps the earlier video when a recording's length cannot be read", () => {
    withTempDir((root) => {
      const { caught, mp4 } = _rebuildDemo({
        root,
        media: { recordingDuration: "N/A" },
      });
      assert.match(caught?.message ?? "", /"seg\.webm" could not be read/);
      assert.equal(caught.priorVideoUntouched, true);
      assert.equal(mp4, "prior-mp4");
    });
  });

  [
    { reason: "no duration", media: { mp4Duration: "N/A" } },
    { reason: "a zero duration", media: { mp4Duration: "0.000000" } },
    { reason: "no video stream", media: { mp4Size: "" } },
  ].forEach(({ reason, media }) => {
    it(`keeps the earlier video when the new one has ${reason}`, () => {
      withTempDir((root) => {
        const { caught, mp4 } = _rebuildDemo({ root, media });
        assert.match(caught?.message ?? "", /has nothing to play/);
        assert.equal(mp4, "prior-mp4");
      });
    });
  });
});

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
