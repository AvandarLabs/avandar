import assert from "node:assert/strict";
import {
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import {
  assertSafeName,
  assertSafeRealPath,
  resolveWithinDir,
} from "../lib/paths.mjs";

describe("assertSafeName", () => {
  it("accepts single safe names starting with a letter or digit", () => {
    assert.equal(assertSafeName("repro"), "repro");
    assert.equal(assertSafeName("team-tasks_v2.webm"), "team-tasks_v2.webm");
    assert.equal(assertSafeName("01-step"), "01-step");
  });

  it("rejects traversal segments, separators, empty values, and leading dots", () => {
    for (const invalid of [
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
    ]) {
      assert.throws(
        () => assertSafeName(invalid, "video name"),
        /Invalid video name/,
      );
    }
  });
});

describe("resolveWithinDir", () => {
  it("resolves nested paths strictly inside baseDir", () => {
    const resolved = resolveWithinDir({
      baseDir: "/tmp/out",
      parts: ["raw", "demo"],
      label: "raw directory",
    });
    assert.equal(resolved, "/tmp/out/raw/demo");
  });

  it("rejects paths that equal or escape baseDir", () => {
    assert.throws(
      () => resolveWithinDir({ baseDir: "/tmp/out", parts: ["."] }),
      /escapes output directory/,
    );
    assert.throws(
      () => resolveWithinDir({ baseDir: "/tmp/out", parts: ["..", "other"] }),
      /escapes output directory/,
    );
    assert.throws(
      () => resolveWithinDir({ baseDir: "/tmp/out", parts: ["/etc/passwd"] }),
      /escapes output directory/,
    );
  });
});

describe("assertSafeRealPath", () => {
  it("accepts real nested and not-yet-created paths inside baseDir", () => {
    const root = mkdtempSync(join(tmpdir(), "vc-paths-test-"));
    try {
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
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("rejects symlinked ancestors and symlinked file targets inside baseDir", () => {
    const root = mkdtempSync(join(tmpdir(), "vc-paths-symlink-"));
    try {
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
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
