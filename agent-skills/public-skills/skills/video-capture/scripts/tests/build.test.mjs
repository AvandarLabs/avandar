import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { withTempDir } from "./helpers/with-temp-dir.mjs";

const BUILD_SCRIPT = fileURLToPath(new URL("../build.mjs", import.meta.url));

describe("build.mjs failures", () => {
  it("says the earlier video was left untouched when the manifest is malformed", () => {
    withTempDir((outDir) => {
      const rawDir = join(outDir, "raw", "demo");
      mkdirSync(rawDir, { recursive: true });
      writeFileSync(join(rawDir, "segments.json"), "{bad json");
      const priorMp4 = join(outDir, "demo.mp4");
      writeFileSync(priorMp4, "prior-mp4");

      const { status, stderr } = spawnSync(
        process.execPath,
        [BUILD_SCRIPT, outDir, "demo"],
        { encoding: "utf8" },
      );

      assert.equal(status, 1);
      assert.match(stderr, /is from an earlier run and was left untouched/);
      assert.equal(readFileSync(priorMp4, "utf8"), "prior-mp4");
    });
  });
});
