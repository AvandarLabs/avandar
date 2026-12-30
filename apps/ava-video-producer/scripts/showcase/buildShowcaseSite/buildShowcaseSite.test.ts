import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { assertPageLoadsBuiltAssets } from "../../../tests/assertPageLoadsBuiltAssets";
import { createShowcaseFixture } from "../../../tests/createShowcaseFixture";
import { getLocalAssetPathsFromHtml } from "../../../tests/getLocalAssetPathsFromHtml";
import { SHOWCASE_PAGES } from "../makeShowcaseViteConfigFromAppRoot";
import { buildShowcaseSite } from "./buildShowcaseSite";

/** Builds the fixture site, checks it, and removes the fixture. */
async function _withBuiltSite(
  check: (site: string) => Promise<void>,
): Promise<void> {
  const root = await createShowcaseFixture("showcase-build-");
  const site = path.join(root, "out/showcase/browser");
  try {
    await fs.mkdir(site, { recursive: true });
    await fs.writeFile(path.join(site, "stale.html"), "An earlier build");
    await buildShowcaseSite(root);
    await check(site);
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
}

test("the Vite production build emits every showcase page with its scripts and styles", async () => {
  await _withBuiltSite(async (site) => {
    await Promise.all(
      SHOWCASE_PAGES.map(async (page) => {
        const html = await fs.readFile(path.join(site, `${page}.html`), "utf8");
        const assets = getLocalAssetPathsFromHtml(html);
        assertPageLoadsBuiltAssets({ page, assets });
        await Promise.all(
          assets.map((asset) => {
            return fs.access(path.join(site, asset));
          }),
        );
      }),
    );
  });
});

test("the Vite production build replaces an earlier build's files", async () => {
  await _withBuiltSite(async (site) => {
    await assert.rejects(fs.access(path.join(site, "stale.html")), /ENOENT/);
  });
});

test("the Vite production build minifies the page and product scripts", async () => {
  await _withBuiltSite(async (site) => {
    const bundles = path.join(site, "bundles");
    const scripts = (await fs.readdir(bundles)).filter((file) => {
      return file.endsWith(".js");
    });
    const contents = await Promise.all(
      scripts.map((file) => {
        return fs.readFile(path.join(bundles, file), "utf8");
      }),
    );
    const built = contents.join("\n");
    // The strings survive minification, and the local names do not.
    ["product", "page"].forEach((kind) => {
      assert.ok(
        built.includes(`fixture ${kind} text`),
        `The site holds no ${kind} script`,
      );
    });
    ["fixtureProductLocal", "fixturePageLocal"].forEach((name) => {
      assert.ok(!built.includes(name), `${name} was not minified`);
    });
  });
});
