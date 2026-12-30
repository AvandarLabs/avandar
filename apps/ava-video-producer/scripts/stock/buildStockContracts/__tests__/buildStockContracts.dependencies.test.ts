/** Contract dependencies: renderer-free sources and metric or theme data. */
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { buildStockContracts } from "../buildStockContracts";
import {
  withContracts,
  writeMetricDependency,
  writeThemeDependency,
} from "./buildStockContracts.fixtures";

test("migrated NetworkGraph slots keep the real stock contract generation renderer-free", async () => {
  const generation = await buildStockContracts(
    path.resolve(import.meta.dirname, "../../../.."),
  );
  const parsed = generation.stockRequestSchema.parse({
    preset: "network-graph",
  });
  assert.equal(parsed.preset, "network-graph");
  assert.equal("nodes" in parsed.input && parsed.input.nodes.length, 7);
  assert.throws(() => {
    return generation.stockRequestSchema.parse({
      preset: "network-graph",
      input: {},
    });
  });
});

test("contract generations reject a renderer dependency before importing it", async () => {
  await withContracts(async (root) => {
    await fs.writeFile(
      path.join(root, "src/stock/picture.tsx"),
      "export const value = <svg />;",
    );
    await fs.writeFile(
      path.join(root, "src/stock/nested.ts"),
      'export { value } from "./picture";',
    );
    await assert.rejects(buildStockContracts(root), /renderer|tsx/i);
  });
});

test("renderer-free metric edits change contract defaults and their generation hash", async () => {
  await withContracts(async (root) => {
    const metricFile = await writeMetricDependency(root);
    await fs.writeFile(metricFile, "export const value = 180;");
    const original = await buildStockContracts(root);
    await fs.writeFile(metricFile, "export const value = 240;");
    const changed = await buildStockContracts(root);
    assert.equal(original.stockRequestSchema.parse({}).input, 180);
    assert.equal(changed.stockRequestSchema.parse({}).input, 240);
    assert.notEqual(changed.hash, original.hash);
    assert.notEqual(changed.sourceHash, original.sourceHash);
  });
});

test("metric dependencies cannot transitively import a TSX renderer", async () => {
  await withContracts(async (root) => {
    const metricFile = await writeMetricDependency(root);
    await fs.writeFile(metricFile, 'export { value } from "./Picture";');
    await fs.writeFile(
      path.join(path.dirname(metricFile), "Picture.tsx"),
      "export const value = <svg />;",
    );
    await assert.rejects(buildStockContracts(root), /renderer|tsx/i);
  });
});

test("metric dependencies cannot transitively import outside contract sources", async () => {
  await withContracts(async (root) => {
    const metricFile = await writeMetricDependency(root);
    await fs.mkdir(path.join(root, "src/scenes"), { recursive: true });
    await fs.writeFile(
      path.join(root, "src/scenes/value.ts"),
      "export const value = 180;",
    );
    await fs.writeFile(
      metricFile,
      'export { value } from "../../../scenes/value";',
    );
    await assert.rejects(buildStockContracts(root), /renderer-free/);
  });
});

test("the exact classic theme data remains a hashed renderer-free contract dependency", async () => {
  await withContracts(async (root) => {
    const themeFile = await writeThemeDependency(root);
    const original = await buildStockContracts(root);
    await fs.writeFile(themeFile, JSON.stringify({ value: 240 }));
    const changed = await buildStockContracts(root);
    assert.equal(original.stockRequestSchema.parse({}).input, 180);
    assert.equal(changed.stockRequestSchema.parse({}).input, 240);
    assert.notEqual(changed.hash, original.hash);
    assert.notEqual(changed.sourceHash, original.sourceHash);
    await fs.writeFile(
      themeFile,
      JSON.stringify({ value: 240, unused: "exact bytes" }),
    );
    const byteChanged = await buildStockContracts(root);
    assert.equal(byteChanged.stockRequestSchema.parse({}).input, 240);
    assert.notEqual(byteChanged.hash, changed.hash);
    assert.notEqual(byteChanged.sourceHash, changed.sourceHash);
  });
});

test("other theme data files remain outside the allowed contract dependency boundary", async () => {
  await withContracts(async (root) => {
    await writeThemeDependency(root, "other.theme.json");
    await assert.rejects(buildStockContracts(root), /renderer-free/);
  });
});

test("the exact classic theme path cannot admit an outside file through a symlink", async () => {
  await withContracts(async (root) => {
    const themeFile = await writeThemeDependency(root);
    await fs.mkdir(path.join(root, "src/scenes"), { recursive: true });
    const outside = path.join(root, "src/scenes/value.json");
    await fs.writeFile(outside, JSON.stringify({ value: 180 }));
    await fs.rm(themeFile);
    await fs.symlink(outside, themeFile);
    await assert.rejects(
      buildStockContracts(root),
      /renderer-free|symlink cannot escape/,
    );
  });
});
