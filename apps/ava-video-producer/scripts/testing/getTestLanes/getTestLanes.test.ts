import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import test, { type TestContext } from "node:test";
import { getTestLanes } from "./getTestLanes";

/** Writes a small source tree and returns the lane of each of its tests. */
function _getLanes({
  context,
  sources,
}: Readonly<{
  context: TestContext;
  sources: Readonly<Record<string, string>>;
}>): Record<string, string> {
  const root = mkdtempSync(path.join(os.tmpdir(), "test-lanes-"));
  context.after(() => {
    rmSync(root, { recursive: true, force: true });
  });
  Object.entries(sources).forEach(([file, source]) => {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    writeFileSync(path.join(root, file), source);
  });
  const files = Object.keys(sources).filter((file) => {
    return file.includes(".test.");
  });
  return Object.fromEntries(
    [...getTestLanes({ root, files })].map(([file, { id }]) => {
      return [file, id];
    }),
  );
}

const STATE_CHANGES = {
  "a global": "globalThis.window = page;",
  "a cast global": "(globalThis as Page).window = page;",
  "the environment": 'process.env.KEY = "value";',
  "the exit code": "process.exitCode = 0;",
  "the working directory": "process.chdir(folder);",
  "a mock of the whole process": 'mock.method(console, "log");',
  "a console method": "console.warn = record;",
  "a hook around every test": "beforeEach(() => {});",
  "how weak maps work": 'import { RuleTester } from "oxlint/plugins-dev";',
};

Object.entries(STATE_CHANGES).forEach(([name, source]) => {
  test(`a test that changes ${name} keeps its own process`, (context) => {
    const lanes = _getLanes({
      context,
      sources: {
        "src/plain.test.ts": "",
        "src/direct.test.ts": source,
        "src/__tests__/helper.ts": source,
        "src/__tests__/indirect.test.ts": 'import { a } from "./middle";',
        "src/__tests__/middle.ts": 'export * from "./helper";',
        "src/lazy.test.tsx": 'await import("./__tests__/helper");',
      },
    });
    assert.deepEqual(lanes, {
      "src/plain.test.ts": "production",
      "src/direct.test.ts": "src/direct.test.ts",
      "src/__tests__/indirect.test.ts": "src/__tests__/indirect.test.ts",
      "src/lazy.test.tsx": "src/lazy.test.tsx",
    });
  });
});

test("a test that puts its state back, or only reads it, shares a process", (context) => {
  const lanes = _getLanes({
    context,
    sources: {
      "src/mocks.test.ts": 'context.mock.method(console, "log");',
      "src/child.test.ts": "spawn(node, { env: { ...process.env, KEY: 1 } });",
      "src/frame.test.ts": "Object.assign(globalThis, { __testFrame: 1 });",
      "src/comment.test.ts": "/* globalThis */\n  // process.env.KEY = 1;",
      "src/type.test.ts": 'import type { A } from "./__tests__/helper";',
      "src/__tests__/helper.ts": "globalThis.window = page;",
      "src/restored.test.ts": 'import { a } from "./__tests__/page";',
      "src/__tests__/page.ts":
        "/** @restores-process */\nglobalThis.window = page;",
    },
  });
  assert.deepEqual(new Set(Object.values(lanes)), new Set(["production"]));
});

test("tests share a process with those that load modules through the same hooks", (context) => {
  const lanes = _getLanes({
    context,
    sources: {
      "src/plain.test.ts": "",
      "src/one.test.ts": 'import "../tests/hooks";',
      "src/two.test.ts": 'import "./__tests__/film";',
      "src/both.test.ts": 'import "../tests/hooks"; import "../tests/marks";',
      "src/itself.test.ts": 'import { registerHooks } from "node:module";',
      "src/__tests__/film.ts": 'import "../../tests/hooks";',
      "tests/hooks.ts": 'import { register } from "node:module";',
      "tests/marks.ts": 'import { register } from "node:module";',
    },
  });
  assert.deepEqual(lanes, {
    "src/plain.test.ts": "production",
    "src/one.test.ts": "production tests/hooks.ts",
    "src/two.test.ts": "production tests/hooks.ts",
    "src/both.test.ts": "production tests/hooks.ts tests/marks.ts",
    "src/itself.test.ts": "production src/itself.test.ts",
  });
});

test("stock drawing tests share a process though they mount a page", (context) => {
  const lanes = _getLanes({
    context,
    sources: {
      "src/stock/presets/A/A.test.ts": "globalThis.window = page;",
      "src/stock/__tests__/B.test.ts": "globalThis.window = page;",
      "src/stock/textFit/C.test.ts": "globalThis.window = page;",
    },
  });
  assert.deepEqual(lanes, {
    "src/stock/presets/A/A.test.ts": "production",
    "src/stock/__tests__/B.test.ts": "production",
    "src/stock/textFit/C.test.ts": "src/stock/textFit/C.test.ts",
  });
});

test("a test that listens to React or uses its act runs its development build", (context) => {
  const lanes = _getLanes({
    context,
    sources: {
      "src/plain.test.ts": 'import { createElement } from "react";',
      "src/act.test.ts": 'import React, { act } from "react";',
      "src/mock.test.ts": 'context.mock.method(console, "error");',
      "src/helper.test.ts": 'import { a } from "./__tests__/errors";',
      "src/__tests__/errors.ts":
        "/** @restores-process */\nconsole.error = record;",
    },
  });
  assert.deepEqual(lanes, {
    "src/plain.test.ts": "production",
    "src/act.test.ts": "development",
    "src/mock.test.ts": "development",
    "src/helper.test.ts": "development",
  });
});
