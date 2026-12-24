import assert from "node:assert/strict";
import { mkdirSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import {
  assertSafeName,
  assertSafeRealPath,
  getPathWithinDir,
} from "../lib/paths.mjs";
import { withTempDir } from "./helpers/with-temp-dir.mjs";

describe("assertSafeName", () => {
  it("accepts single safe names starting with a letter or digit", () => {
    assert.equal(assertSafeName("repro"), "repro");
    assert.equal(assertSafeName("team-tasks_v2.webm"), "team-tasks_v2.webm");
    assert.equal(assertSafeName("01-step"), "01-step");
  });

  it("rejects traversal segments, separators, empty values, and leading dots", () => {
    [
      "",
      ".",
      "..",
      "../escape",
      "a/b",
      "a\\b",
      ".hidden",
      "-dash",
      "has space",
      null,
      undefined,
    ].forEach((invalidName) => {
      assert.throws(
        () => assertSafeName(invalidName, "video name"),
        /Invalid video name/,
      );
    });
  });
});

describe("getPathWithinDir", () => {
  it("resolves nested paths strictly inside baseDir", () => {
    const resolved = getPathWithinDir({
      baseDir: "/tmp/out",
      parts: ["raw", "demo"],
      label: "raw directory",
    });
    assert.equal(resolved, "/tmp/out/raw/demo");
  });

  it("rejects paths that equal or escape baseDir", () => {
    assert.throws(
      () => getPathWithinDir({ baseDir: "/tmp/out", parts: ["."] }),
      /escapes output directory/,
    );
    assert.throws(
      () => getPathWithinDir({ baseDir: "/tmp/out", parts: ["..", "other"] }),
      /escapes output directory/,
    );
    assert.throws(
      () => getPathWithinDir({ baseDir: "/tmp/out", parts: ["/etc/passwd"] }),
      /escapes output directory/,
    );
  });
});

describe("assertSafeRealPath", () => {
  it("accepts real nested and not-yet-created paths inside baseDir", () => {
    withTempDir((root) => {
      const outDir = join(root, "out");
      mkdirSync(join(outDir, "raw"), { recursive: true });
      assert.equal(
        assertSafeRealPath({
          baseDir: outDir,
          targetPath: join(outDir, "raw", "demo"),
          label: "raw directory",
        }),
        join(outDir, "raw", "demo"),
      );
    });
  });

  it("rejects symlinked ancestors and symlinked file targets inside baseDir", () => {
    withTempDir((root) => {
      const outDir = join(root, "out");
      const outside = join(root, "outside");
      mkdirSync(outDir, { recursive: true });
      mkdirSync(outside, { recursive: true });
      writeFileSync(join(outside, "secret.webm"), "secret");
      symlinkSync(outside, join(outDir, "raw"));
      symlinkSync(join(outside, "secret.webm"), join(outDir, "demo.mp4"));

      assert.throws(
        () =>
          assertSafeRealPath({
            baseDir: outDir,
            targetPath: join(outDir, "raw", "demo"),
            label: "raw directory",
          }),
        /Refusing to follow symlink/,
      );
      assert.throws(
        () =>
          assertSafeRealPath({
            baseDir: outDir,
            targetPath: join(outDir, "demo.mp4"),
            label: "video path",
          }),
        /Refusing to follow symlink/,
      );
    });
  });
});
