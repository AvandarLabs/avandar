import assert from "node:assert/strict";
import test from "node:test";
import { VideoFontSet } from "../../../src/videoTheme/videoFontRegistry/VideoFontSet/VideoFontSet";
import { buildFontSetDigestFromAssets } from "./buildFontSetDigestFromAssets";

test("the font-set digest is a lowercase hex SHA-256 independent of asset order", () => {
  const digest = buildFontSetDigestFromAssets(VideoFontSet.assets);
  assert.match(digest, /^[0-9a-f]{64}$/);
  assert.equal(
    buildFontSetDigestFromAssets([...VideoFontSet.assets].reverse()),
    digest,
  );
});

test("changing one file digest or one metrics digest changes the font-set digest", () => {
  const digest = buildFontSetDigestFromAssets(VideoFontSet.assets);
  const [first, ...rest] = VideoFontSet.assets;
  const changedFile = [{ ...first, assetSha256: "0".repeat(64) }, ...rest];
  const changedMetrics = [{ ...first, metricsSha256: "1".repeat(64) }, ...rest];
  assert.notEqual(buildFontSetDigestFromAssets(changedFile), digest);
  assert.notEqual(buildFontSetDigestFromAssets(changedMetrics), digest);
});
