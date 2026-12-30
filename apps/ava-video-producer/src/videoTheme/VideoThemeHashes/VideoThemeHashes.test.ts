import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { BUNDLED_FONT_ASSET_SHA256 } from "./typographyAssetHelpers";
import { VideoThemeHashes } from "./VideoThemeHashes";

const SAMPLE_MANIFEST = {
  algorithmVersion: "text-layout-v1",
  profile: "generic",
  assetSha256: "aaa",
  metricsSha256: "bbb",
  features: { kerning: false, ligatures: false },
};

test("canonical JSON sorts object keys at every depth and drops undefined", () => {
  assert.equal(
    VideoThemeHashes.makeCanonicalJsonFromValue({
      b: 1,
      a: { d: [2, { f: 3, e: undefined }], c: true },
    }),
    '{"a":{"c":true,"d":[2,{"f":3}]},"b":1}',
  );
});

test("fromContent matches the pinned cyrb53 golden vector", () => {
  assert.equal(
    VideoThemeHashes.fromContent({ accent: "#50a7fe" }),
    "0696aeef0a6bce0659a132f2f8d6",
  );
});

test("the hash ignores key order", () => {
  assert.equal(
    VideoThemeHashes.fromContent({ accent: "#51a7ff", ground: "#0b1219" }),
    VideoThemeHashes.fromContent({ ground: "#0b1219", accent: "#51a7ff" }),
  );
});

test("the hash changes when a value changes", () => {
  assert.notEqual(
    VideoThemeHashes.fromContent({ accent: "#51a7ff" }),
    VideoThemeHashes.fromContent({ accent: "#51a7fe" }),
  );
});

test("typography signature is stable under nested object key order", () => {
  const reordered = {
    features: { ligatures: false, kerning: false },
    metricsSha256: "bbb",
    assetSha256: "aaa",
    profile: "generic",
    algorithmVersion: "text-layout-v1",
  };
  assert.equal(
    VideoThemeHashes.fromTypographyDependencies(SAMPLE_MANIFEST),
    VideoThemeHashes.fromTypographyDependencies(reordered),
  );
});

test("typography signature changes when an asset digest changes", () => {
  assert.notEqual(
    VideoThemeHashes.fromTypographyDependencies(SAMPLE_MANIFEST),
    VideoThemeHashes.fromTypographyDependencies({
      ...SAMPLE_MANIFEST,
      assetSha256: "ccc",
    }),
  );
});

test("typography signature changes when rendering features change", () => {
  assert.notEqual(
    VideoThemeHashes.fromTypographyDependencies(SAMPLE_MANIFEST),
    VideoThemeHashes.fromTypographyDependencies({
      ...SAMPLE_MANIFEST,
      features: { ...SAMPLE_MANIFEST.features, kerning: true },
    }),
  );
});

test("typography signature changes when algorithm version changes", () => {
  assert.notEqual(
    VideoThemeHashes.fromTypographyDependencies(SAMPLE_MANIFEST),
    VideoThemeHashes.fromTypographyDependencies({
      ...SAMPLE_MANIFEST,
      algorithmVersion: "text-layout-v2",
    }),
  );
});

test("pinned bundled figtree SHA-256 matches the actual public font bytes", async () => {
  const fontFile = fileURLToPath(
    new URL("../../../public/fonts/figtree-latin.woff2", import.meta.url),
  );
  const actualSha256 = createHash("sha256")
    .update(await fs.readFile(fontFile))
    .digest("hex");
  assert.equal(BUNDLED_FONT_ASSET_SHA256.figtree, actualSha256);
});
