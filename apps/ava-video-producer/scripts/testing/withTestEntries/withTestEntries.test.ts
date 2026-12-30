import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import test, { type TestContext } from "node:test";
import { withTestEntries } from "./withTestEntries";
import type { TestGroup } from "../makeTestGroups/makeTestGroups";

type Outcome = { status: number | null; output: string };

/** Writes test files and runs them as groups, the way the suite does. */
function _runGroups({
  context,
  sources,
  groups = [{ files: Object.keys(sources), react: "production" }],
}: Readonly<{
  context: TestContext;
  sources: Readonly<Record<string, string>>;
  groups?: readonly TestGroup[];
}>): Outcome {
  const root = mkdtempSync(path.join(os.tmpdir(), "test entries-"));
  context.after(() => {
    rmSync(root, { recursive: true, force: true });
  });
  Object.entries(sources).forEach(([file, source]) => {
    writeFileSync(
      path.join(root, file),
      `import test from "node:test";\n${source}`,
    );
  });
  return withTestEntries({
    root,
    groups,
    run: (entries) => {
      const { status, stdout, stderr } = spawnSync(
        process.execPath,
        ["--test", "--test-reporter=tap", ...entries],
        {
          cwd: root,
          env: { SECRET: "do-not-print" },
          encoding: "utf8",
          timeout: 45_000,
        },
      );
      return { status, output: `${stdout}\n${stderr}` };
    },
  });
}

const PASSES = 'test("passes", () => {});';

test("a group runs in one process, with React's production build", (context) => {
  const report = (name: string) => {
    return `console.log("${name}", process.pid, process.env.NODE_ENV);
      test("${name} runs", () => {});`;
  };
  const { status, output } = _runGroups({
    context,
    sources: {
      "a.mjs": report("a"),
      "b.mjs": report("b"),
      "c.mjs": report("c"),
      "d.mjs": report("d"),
    },
    groups: [
      { files: ["a.mjs", "b.mjs"], react: "production" },
      { files: ["c.mjs"], react: "production" },
      { files: ["d.mjs"], react: "development" },
    ],
  });
  assert.equal(status, 0, output);
  const [a, b, c, d] = ["a", "b", "c", "d"].map((name) => {
    assert.match(output, new RegExp(`ok \\d+ - ${name} runs`));
    return new RegExp(`${name} (\\d+) (\\w+)`).exec(output)!.slice(1);
  });
  assert.deepEqual(a, b);
  assert.equal(new Set([a[0], c[0], d[0]]).size, 3);
  assert.deepEqual(
    [a[1], c[1], d[1]],
    ["production", "production", "undefined"],
  );
});

test("no test starts before every file of its group is loaded", (context) => {
  const { status, output } = _runGroups({
    context,
    sources: {
      "a.mjs": `test("mounts a page", async () => {
        globalThis.page = true;
        await new Promise((resolve) => setTimeout(resolve, 20));
        delete globalThis.page;
      });`,
      "b.mjs": `await new Promise((resolve) => setTimeout(resolve, 5));
        const seen = globalThis.page;
        test("saw no page", (context) => {
          context.assert.strictEqual(seen, undefined);
        });`,
    },
  });
  assert.equal(status, 0, output);
});

const BROKEN = {
  "a failing test": 'test("fails", () => { throw new Error("broken"); });',
  "an error as it loads": 'throw new Error("broken");',
  "an import that does not exist": 'import "./broken.mjs";',
};

Object.entries(BROKEN).forEach(([name, broken]) => {
  ["first", "last"].forEach((place) => {
    test(`${name} fails its group from the ${place} file`, (context) => {
      const { status, output } = _runGroups({
        context,
        sources:
          place === "first"
            ? { "a.mjs": broken, "b.mjs": PASSES }
            : { "a.mjs": PASSES, "b.mjs": broken },
      });
      assert.equal(status, 1, output);
      assert.match(output, /broken/);
    });
  });
});

const CHANGES = {
  "globalThis.page": "globalThis.page = true;",
  "globalThis.fetch": "globalThis.fetch = () => {};",
  "process.env.KEY": 'process.env.KEY = "do-not-print";',
  "process.env.SECRET": "delete process.env.SECRET;",
  "console.warn": "console.warn = () => {};",
  "process.cwd()": 'process.chdir("/");',
};

Object.entries(CHANGES).forEach(([name, change]) => {
  test(`a group that leaves ${name} changed fails and names it`, (context) => {
    const during = `test("changes", () => { ${change} });`;
    [during, change].forEach((source) => {
      const { status, output } = _runGroups({
        context,
        sources: { "a.mjs": source, "b.mjs": PASSES },
      });
      assert.equal(status, 1, output);
      assert.ok(output.includes(name), output);
      assert.ok(output.includes("a.mjs"), output);
      assert.ok(!output.includes("do-not-print"), output);
    });
  });
});

test("the temporary entries are removed when the runner fails", () => {
  let entry = "";
  assert.throws(() => {
    withTestEntries({
      root: process.cwd(),
      groups: [{ files: ["a.test.ts", "b.test.ts"], react: "production" }],
      run: (entries) => {
        [entry] = entries;
        assert.ok(existsSync(entry));
        throw new Error("runner failed");
      },
    });
  }, /runner failed/);
  assert.equal(existsSync(entry), false);
});
