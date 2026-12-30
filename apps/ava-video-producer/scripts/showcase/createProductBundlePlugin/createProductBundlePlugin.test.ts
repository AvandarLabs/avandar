import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { setTimeout as wait } from "node:timers/promises";
import { pathToFileURL } from "node:url";
import { build, type InlineConfig, type Rollup } from "vite";
import { createRealTempDirectory } from "../../../tests/createRealTempDirectory";
import { linkAppDependencies } from "../../../tests/linkAppDependencies";
import { waitForFirstWatchedBuild } from "../waitForFirstWatchedBuild/waitForFirstWatchedBuild";
import { createProductBundlePlugin } from "./createProductBundlePlugin";

/** Text only the stub product contains, to find where its source ends up. */
const PRODUCT_MARKER = "product-source-marker";

/** Source like the compiled product: ESM with React left as an import. */
const PRODUCT_SOURCE = `
import * as ReactRuntime from "react";
import { useState as useProductState } from "react";
const require = (id) => {
  if (id === "react") return ReactRuntime;
  throw new Error("Unexpected runtime dependency: " + id);
};
export const marker = "${PRODUCT_MARKER}";
export const productUseState = useProductState;
export const requiredUseState = require("react").useState;
`;

const PAGE_SOURCE = `
import { useState } from "react";
import {
  marker,
  productUseState,
  requiredUseState,
} from "./generated/product";
export const report = {
  marker,
  hasOneReact:
    productUseState === useState && requiredUseState === useState,
};
`;

/** What the fixture page reports after it runs with the built product. */
type PageReport = { marker: string; hasOneReact: boolean };

/** Writes a page that imports a stub product into `root`. */
async function _writePageFixture(root: string): Promise<void> {
  await linkAppDependencies(root);
  await fs.mkdir(path.join(root, "product"));
  await fs.writeFile(path.join(root, "product/product.js"), PRODUCT_SOURCE);
  await fs.writeFile(path.join(root, "page.js"), PAGE_SOURCE);
}

/** The Vite build that writes the fixture page into `<root>/site`. */
function _makePageBuildConfig({
  root,
  isMinified = false,
}: Readonly<{ root: string; isMinified?: boolean }>): InlineConfig {
  return {
    configFile: false,
    root,
    logLevel: "silent",
    css: { postcss: {} },
    plugins: [
      createProductBundlePlugin({
        productDirectory: path.join(root, "product"),
        bundlesDirectory: "bundles",
        isMinified,
      }),
    ],
    build: {
      outDir: path.join(root, "site"),
      assetsDir: "bundles",
      minify: false,
      rollupOptions: {
        input: path.join(root, "page.js"),
        preserveEntrySignatures: "strict",
        output: { entryFileNames: "bundles/page.js" },
      },
    },
  };
}

/** Builds the fixture page once, recording the code Rollup parsed. */
async function _buildPage(root: string): Promise<{
  output: Rollup.RollupOutput["output"];
  graphCode: string;
}> {
  await _writePageFixture(root);
  const moduleCode: string[] = [];
  const config = _makePageBuildConfig({ root });
  const result = await build({
    ...config,
    plugins: [
      ...(config.plugins ?? []),
      {
        name: "record-module-graph",
        moduleParsed: ({ code }) => {
          moduleCode.push(code ?? "");
        },
      },
    ],
  });
  assert.ok("output" in result);
  return { output: result.output, graphCode: moduleCode.join("\n") };
}

/** Runs the built page, resolving served paths to the built files. */
async function _runBuiltPage(root: string): Promise<PageReport> {
  const page = path.join(root, "site/bundles/page.js");
  const code = await fs.readFile(page, "utf8");
  await fs.writeFile(page, code.replaceAll('"/bundles/', '"./'));
  const { report }: { report: PageReport } = await import(
    pathToFileURL(page).href
  );
  return report;
}

test("a page runs the product with the page's own React", async () => {
  const root = await createRealTempDirectory("product-plugin-react-");
  try {
    await _buildPage(root);
    assert.deepEqual(await _runBuiltPage(root), {
      marker: PRODUCT_MARKER,
      hasOneReact: true,
    });
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});

test("a page runs a minified product with the page's own React", async () => {
  const root = await createRealTempDirectory("product-plugin-minified-");
  try {
    await _writePageFixture(root);
    await build(_makePageBuildConfig({ root, isMinified: true }));
    assert.deepEqual(await _runBuiltPage(root), {
      marker: PRODUCT_MARKER,
      hasOneReact: true,
    });
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});

test("the product's source never enters the Rollup module graph", async () => {
  const root = await createRealTempDirectory("product-plugin-graph-");
  try {
    const { output, graphCode } = await _buildPage(root);
    assert.ok(!graphCode.includes(PRODUCT_MARKER));
    const filesWithProduct = output.filter((file) => {
      return (file.type === "chunk" ? file.code : String(file.source)).includes(
        PRODUCT_MARKER,
      );
    });
    assert.equal(filesWithProduct.length, 1);
    assert.match(
      filesWithProduct[0].fileName,
      /^bundles\/product-[a-f0-9]{8}\.js$/,
    );
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});

test("a watched page picks up an edited product", async () => {
  const root = await createRealTempDirectory("product-plugin-watch-");
  await _writePageFixture(root);
  const config = _makePageBuildConfig({ root });
  const watcher = await build({
    ...config,
    build: { ...config.build, watch: { buildDelay: 20 } },
  });
  assert.ok("close" in watcher);
  try {
    let onRebuilt: () => void = () => {};
    await waitForFirstWatchedBuild({
      watcher,
      onBuilt: async () => {
        onRebuilt();
      },
    });
    const rebuilt = new Promise<void>((resolve) => {
      onRebuilt = resolve;
    });
    await fs.writeFile(
      path.join(root, "product/product.js"),
      PRODUCT_SOURCE.replace(PRODUCT_MARKER, "edited-product"),
    );
    await Promise.race([
      rebuilt,
      wait(15_000, undefined, { ref: false }).then(() => {
        throw new Error("The page was not rebuilt.");
      }),
    ]);
    assert.equal((await _runBuiltPage(root)).marker, "edited-product");
  } finally {
    await watcher.close();
    await fs.rm(root, { recursive: true, force: true });
  }
});
