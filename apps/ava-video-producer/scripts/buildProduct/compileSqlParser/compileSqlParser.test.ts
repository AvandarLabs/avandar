import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { createRealTempDirectory } from "../../../tests/createRealTempDirectory";
import { compileSqlParser } from "./compileSqlParser";
import type { OnLoadArgs } from "esbuild";

/** The load arguments esbuild passes for one file. */
function _makeLoadArgsFromPath(file: string): OnLoadArgs {
  return {
    path: file,
    namespace: "file",
    suffix: "",
    pluginData: undefined,
    with: {},
  };
}

/** Compiles `source` as the parser entry file and returns its code bytes. */
async function _compileSource(
  options: Readonly<{ file: string; source: string }>,
): Promise<Uint8Array> {
  await fs.writeFile(options.file, options.source);
  const { contents } = await compileSqlParser(
    _makeLoadArgsFromPath(options.file),
  );
  assert.ok(contents instanceof Uint8Array);
  return contents;
}

test("a reserved word listed twice is bundled once", async () => {
  const root = await createRealTempDirectory("sql-parser-keywords-");
  try {
    const contents = await _compileSource({
      file: path.join(root, "index.js"),
      source: "const words = { SELECT: !0, FROM: !0, SELECT: !0 };",
    });
    assert.equal(
      new TextDecoder().decode(contents),
      "const words={SELECT:!0,FROM:!0};",
    );
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});

test("a rebuild reuses the compiled parser until its source changes", async () => {
  const root = await createRealTempDirectory("sql-parser-rebuild-");
  const file = path.join(root, "index.js");
  try {
    const first = await _compileSource({ file, source: "const words = 1;" });
    const rebuilt = await _compileSource({ file, source: "const words = 1;" });
    // The same bytes object, so the parser was not compiled a second time.
    assert.strictEqual(rebuilt, first);
    const edited = await _compileSource({ file, source: "const words = 2;" });
    assert.equal(new TextDecoder().decode(edited), "const words=2;");
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});
