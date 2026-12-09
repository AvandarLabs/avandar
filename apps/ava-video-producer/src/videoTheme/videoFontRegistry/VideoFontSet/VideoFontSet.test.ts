import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";
import manifest from "../../../textMetrics/data/manifest.json";
import { VideoFontSet } from "./VideoFontSet";

const APP_ROOT = new URL("../../../../", import.meta.url);

test("the font set lists every curated manifest instance and the bundled legacy face", () => {
  const expected = [
    ...manifest.instances.map((instance) => {
      return instance.assetPath;
    }),
    "public/fonts/figtree-latin.woff2",
  ].sort();
  const actual = VideoFontSet.assets
    .map((asset) => {
      return asset.assetPath;
    })
    .sort();
  assert.deepEqual(actual, expected);
  assert.equal(actual.length, 15);
});

test("every font set digest matches the bytes of the shipped file", () => {
  VideoFontSet.assets.forEach((asset) => {
    const bytes = readFileSync(new URL(asset.assetPath, APP_ROOT));
    const actual = createHash("sha256").update(bytes).digest("hex");
    assert.equal(actual, asset.assetSha256, asset.assetPath);
  });
});

test("a host that keeps legacy Figtree unloaded gets the curated faces only", () => {
  const curated = VideoFontSet.getHostAssets({ loadBundledLegacyFonts: false });
  assert.equal(curated.length, 14);
  assert.equal(
    curated.some((asset) => {
      return asset.source === "bundled";
    }),
    false,
  );
  assert.equal(
    VideoFontSet.getHostAssets({ loadBundledLegacyFonts: true }),
    VideoFontSet.assets,
  );
});
