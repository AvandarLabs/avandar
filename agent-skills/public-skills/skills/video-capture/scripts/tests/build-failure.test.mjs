import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { describe, it } from "node:test";
import { formatBuildFailure } from "../lib/build-video/build-failure.mjs";

describe("formatBuildFailure", () => {
  it("prints a rebuild command that a shell reads back unchanged", () => {
    const stageDir = '/tmp/it\'s $HOME `x` "out"/.vc-capture-abc';
    const error = new Error("no ffmpeg");
    error.keptRawDir = join(stageDir, "raw", "demo");
    const command = formatBuildFailure(error)
      .split("\n")
      .find((line) => line.startsWith("  node "));

    // Prints the arguments instead of running the rebuild.
    const output = execFileSync(
      "sh",
      ["-c", command.replace("node", "printf '%s\\n'")],
      { encoding: "utf8" },
    );
    const [script, ...args] = output.trimEnd().split("\n");
    assert.match(script, /\/scripts\/build\.mjs$/);
    assert.deepEqual(args, [stageDir, "demo"]);
  });
});
