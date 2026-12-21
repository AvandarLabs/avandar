import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { assertSafeName, resolveWithinDir } from "../lib/paths.mjs";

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
