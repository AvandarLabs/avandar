import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { withStockTestBatches } from "./withStockTestBatches";

test("stock files share a worker while scripts and the text-fit matrix stay isolated", () => {
  const root = mkdtempSync(path.join(os.tmpdir(), "stock fixtures-"));
  const files = [
    "src/stock/presets/One.test.mjs",
    "src/stock/__tests__/Two.test.mjs",
    "src/stock/textFit/__tests__/Three.test.mjs",
    "scripts/Other.test.mjs",
  ];
  try {
    files.forEach((file, index) => {
      const filename = path.join(root, file);
      mkdirSync(path.dirname(filename), { recursive: true });
      writeFileSync(
        filename,
        `console.log("file ${index} worker", process.pid);`,
      );
    });
    withStockTestBatches(root, files, (entries) => {
      const result = spawnSync(
        process.execPath,
        ["--test", "--test-reporter=tap", "--test-concurrency=1", ...entries],
        {
          cwd: root,
          env: {},
          encoding: "utf8",
          timeout: 45_000,
        },
      );
      assert.equal(result.status, 0, result.stderr);
      const records = [...result.stdout.matchAll(/file (\d+) worker (\d+)/g)];
      const workers = new Map(
        records.map(([, index, pid]) => {
          return [Number(index), pid];
        }),
      );
      assert.equal(records.length, files.length);
      assert.equal(workers.size, files.length);
      assert.equal(workers.get(0), workers.get(1));
      assert.equal(new Set(workers.values()).size, 3);
    });
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("large stock suites use bounded groups and remove their temporary entries on failure", () => {
  const files = Array.from({ length: 31 }, (_, index) => {
    return `src/stock/presets/${index}.test.ts`;
  });
  let generated: readonly string[] = [];
  assert.throws(() => {
    withStockTestBatches(process.cwd(), files, (entries) => {
      generated = entries;
      assert.ok(entries.length > 1 && entries.length < files.length);
      entries.forEach((entry) => {
        assert.ok(existsSync(entry));
      });
      throw new Error("runner failed");
    });
  }, /runner failed/);
  generated.forEach((entry) => {
    assert.equal(existsSync(entry), false);
  });
});
