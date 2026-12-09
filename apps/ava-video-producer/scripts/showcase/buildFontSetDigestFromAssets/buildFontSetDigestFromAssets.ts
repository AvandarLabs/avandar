import { createHash } from "node:crypto";
import {
  compareFontDigests,
  makeDigestFromFontAsset,
} from "../../../src/videoTheme/VideoThemeHashes/typographyAssetHelpers";
import { VideoThemeHashes } from "../../../src/videoTheme/VideoThemeHashes/VideoThemeHashes";
import type { FontAssetDependency } from "../../../src/videoTheme/typographyDependencies.types";

/**
 * The lowercase hex SHA-256 of the canonical JSON of each asset's font id,
 * instance id, file digest and metrics digest, sorted, so one value names the
 * whole shipped font set whatever order the assets arrive in. Delivery
 * metadata records it.
 */
export function buildFontSetDigestFromAssets(
  assets: readonly FontAssetDependency[],
): string {
  const digests = assets
    .map((asset) => {
      return makeDigestFromFontAsset(asset);
    })
    .sort(compareFontDigests);
  return createHash("sha256")
    .update(VideoThemeHashes.makeCanonicalJsonFromValue(digests))
    .digest("hex");
}
