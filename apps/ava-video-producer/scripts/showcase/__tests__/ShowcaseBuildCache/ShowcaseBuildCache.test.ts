import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { createRealTempDirectory } from "../../../../tests/createRealTempDirectory";
import { ShowcaseBuildCache } from "./ShowcaseBuildCache";

type Checkout = { root: string; appRoot: string; directory: string };

const APP = "apps/ava-video-producer";
const SITE_FILE = `${APP}/out/showcase/browser/index.html`;
const PRODUCT_FILE = `${APP}/out/showcase/product/product.js`;

type FileChange = Readonly<{ root: string; file: string; contents: string }>;

async function _write({ root, file, contents }: FileChange): Promise<void> {
  await fs.mkdir(path.dirname(path.join(root, file)), { recursive: true });
  await fs.writeFile(path.join(root, file), contents);
}

/** Changes a file and records it in the checkout's git index. */
async function _commit(change: FileChange): Promise<void> {
  const { root, file } = change;
  await _write(change);
  execFileSync("git", ["add", file], { cwd: root });
}

async function _withCheckout(
  check: (checkout: Checkout) => Promise<void>,
): Promise<void> {
  const root = await createRealTempDirectory("showcase-cache-");
  try {
    execFileSync("git", ["init", "--quiet"], { cwd: root });
    await fs.writeFile(path.join(root, ".git/info/exclude"), "out/\ncache/\n");
    await Promise.all(
      [
        `${APP}/src/page.ts`,
        `${APP}/src/page.test.ts`,
        "src/product.ts",
        "pnpm-lock.yaml",
        "docs/guide.md",
      ].map((file) => {
        return _write({ root, file, contents: "first" });
      }),
    );
    execFileSync("git", ["add", "."], { cwd: root });
    await _write({ root, file: SITE_FILE, contents: "site" });
    await _write({ root, file: PRODUCT_FILE, contents: "product" });
    await check({
      root,
      appRoot: path.join(root, APP),
      directory: path.join(root, "cache"),
    });
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
}

test("a saved build comes back with its output when no input changed", async () => {
  await _withCheckout(async ({ root, appRoot, directory }) => {
    const first = await ShowcaseBuildCache.open({ appRoot, directory });
    assert.equal(first.restoredOutput, undefined);
    await first.save("Built Avandar components");
    await fs.rm(path.join(appRoot, "out"), { recursive: true });
    await _commit({ root, file: `${APP}/src/page.test.ts`, contents: "next" });
    await _commit({ root, file: "docs/guide.md", contents: "next" });
    const second = await ShowcaseBuildCache.open({ appRoot, directory });
    assert.equal(second.restoredOutput, "Built Avandar components");
    assert.equal(await fs.readFile(path.join(root, SITE_FILE), "utf8"), "site");
    assert.equal(
      await fs.readFile(path.join(root, PRODUCT_FILE), "utf8"),
      "product",
    );
  });
});

test("a saved build is dropped when an input of the site changed", async () => {
  await _withCheckout(async ({ root, appRoot, directory }) => {
    const changes = [`${APP}/src/page.ts`, "src/product.ts", "pnpm-lock.yaml"];
    await changes.reduce(async (previous, file) => {
      await previous;
      await (await ShowcaseBuildCache.open({ appRoot, directory })).save("ok");
      await _commit({ root, file, contents: "next" });
      const reopened = await ShowcaseBuildCache.open({ appRoot, directory });
      assert.equal(reopened.restoredOutput, undefined, file);
      assert.deepEqual(await fs.readdir(directory), []);
    }, Promise.resolve());
  });
});
