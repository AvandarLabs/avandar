import assert from "node:assert/strict";
import test from "node:test";
import { VideoFontSet } from "../../../src/videoTheme/videoFontRegistry/VideoFontSet/VideoFontSet";
import { makeFontSetDigestFromAssets } from "./makeFontSetDigestFromAssets";

test("the font-set digest is a lowercase hex SHA-256 independent of asset order", () => {
  const digest = makeFontSetDigestFromAssets(VideoFontSet.assets);
  assert.match(digest, /^[0-9a-f]{64}$/);
  assert.equal(
    makeFontSetDigestFromAssets([...VideoFontSet.assets].reverse()),
    digest,
  );
});

test("changing one file digest or one metrics digest changes the font-set digest", () => {
  const digest = makeFontSetDigestFromAssets(VideoFontSet.assets);
  const [firstAsset, ...remainingAssets] = VideoFontSet.assets;
  const assetsWithChangedFile = [
    { ...firstAsset, assetSha256: "0".repeat(64) },
    ...remainingAssets,
  ];
  const assetsWithChangedMetrics = [
    { ...firstAsset, metricsSha256: "1".repeat(64) },
    ...remainingAssets,
  ];
  assert.notEqual(makeFontSetDigestFromAssets(assetsWithChangedFile), digest);
  assert.notEqual(
    makeFontSetDigestFromAssets(assetsWithChangedMetrics),
    digest,
  );
});
