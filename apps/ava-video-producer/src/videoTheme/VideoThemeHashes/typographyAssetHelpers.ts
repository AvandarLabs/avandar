import { getFallbacksFromFontInstance } from "../videoFontRegistry/CuratedFontInstances";
import { VideoThemeError } from "../VideoThemeError";
import type {
  FontAssetDependency,
  FontInstanceDigest,
  FontRoleBinding,
} from "../typographyDependencies.types";
/**
 * Asset descriptors, fallback lookup, and deterministic comparators shared by
 * typography dependency extraction and canonical manifest hashing.
 */
import type { CURATED_FONT_INSTANCES } from "../videoFontRegistry/CuratedFontInstances";
import type {
  BundledVideoFont,
  VideoFontId,
} from "../videoFontRegistry/VideoFonts";

/**
 * Compatibility algorithm identifier for legacy Arial, Courier, and Figtree.
 */
export const CLASSIC_TYPOGRAPHY_ALGORITHM_VERSION = "classic-compatibility-v1";

/**
 * Pinned SHA-256 digests of legacy bundled WOFF2 font files under `public/`.
 */
export const BUNDLED_FONT_ASSET_SHA256: Readonly<Record<string, string>> = {
  figtree: "4ba7d3d096695818fe0686be4f1e82c6b05134e18a22260336130335027462dd",
};

/** Code-unit string comparator independent of host locale collation. */
export function compareCanonicalText(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

/** Deterministic sort order for font instance digests. */
export function compareFontDigests(
  left: Readonly<FontInstanceDigest>,
  right: Readonly<FontInstanceDigest>,
): number {
  return (
    compareCanonicalText(left.fontId, right.fontId) ||
    compareCanonicalText(left.instanceId, right.instanceId) ||
    compareCanonicalText(left.assetSha256, right.assetSha256) ||
    compareCanonicalText(left.metricsSha256 ?? "", right.metricsSha256 ?? "")
  );
}

/** Deterministic sort order for required local font assets. */
export function compareFontAssets(
  left: Readonly<FontAssetDependency>,
  right: Readonly<FontAssetDependency>,
): number {
  return (
    compareCanonicalText(left.fontId, right.fontId) ||
    compareCanonicalText(left.instanceId, right.instanceId) ||
    compareCanonicalText(left.assetPath, right.assetPath) ||
    compareCanonicalText(left.assetSha256, right.assetSha256) ||
    compareCanonicalText(left.metricsSha256 ?? "", right.metricsSha256 ?? "")
  );
}

/** Deterministic sort order for scoped role and stock-slot font bindings. */
export function compareFontBindings(
  left: Readonly<FontRoleBinding>,
  right: Readonly<FontRoleBinding>,
): number {
  return (
    compareCanonicalText(left.scopePath, right.scopePath) ||
    compareCanonicalText(
      left.overrideIds.join("\0"),
      right.overrideIds.join("\0"),
    ) ||
    compareCanonicalText(left.rolePath, right.rolePath) ||
    compareCanonicalText(left.slotId ?? "", right.slotId ?? "") ||
    compareCanonicalText(left.fontId, right.fontId) ||
    compareCanonicalText(left.instanceId, right.instanceId) ||
    left.weight - right.weight ||
    compareCanonicalText(left.style, right.style) ||
    compareCanonicalText(left.figures, right.figures)
  );
}

/** Converts one local font asset dependency into a compact delivery digest. */
export function makeDigestFromFontAsset(
  asset: Readonly<FontAssetDependency>,
): FontInstanceDigest {
  return {
    fontId: asset.fontId,
    instanceId: asset.instanceId,
    assetSha256: asset.assetSha256,
    ...(asset.metricsSha256 === undefined
      ? {}
      : { metricsSha256: asset.metricsSha256 }),
  };
}

/** Builds a local asset descriptor for one curated static font instance. */
export function makeAssetFromCuratedInstance(
  instance: (typeof CURATED_FONT_INSTANCES)[number],
): FontAssetDependency {
  const publicPath = instance.assetPath.startsWith("public/")
    ? instance.assetPath.slice("public/".length)
    : instance.assetPath;
  return {
    fontId: instance.fontId,
    instanceId: instance.instanceId,
    source: "curated",
    assetPath: instance.assetPath,
    publicPath,
    assetSha256: instance.assetSha256,
    metricsSha256: instance.metricsSha256,
    weight: instance.font.weight,
    style: instance.font.style,
    cssFamily: instance.font.provenance.familyName,
    algorithmVersion: instance.font.algorithmVersion,
  };
}

/** Builds a local asset descriptor for one legacy bundled font face. */
export function makeAssetFromBundledFont(
  options: Readonly<{ fontId: VideoFontId; font: Readonly<BundledVideoFont> }>,
): FontAssetDependency {
  const assetSha256 = BUNDLED_FONT_ASSET_SHA256[options.fontId];
  if (!assetSha256) {
    throw new VideoThemeError([
      {
        path: `font.${options.fontId}`,
        message: `Missing pinned SHA-256 digest for bundled font "${options.fontId}"`,
      },
    ]);
  }
  return {
    fontId: options.fontId,
    instanceId: options.font.weight,
    source: "bundled",
    assetPath: `public/${options.font.file}`,
    publicPath: options.font.file,
    assetSha256,
    weight: options.font.weight,
    style: "normal",
    cssFamily: options.font.face,
    algorithmVersion: CLASSIC_TYPOGRAPHY_ALGORITHM_VERSION,
  };
}

/** Deduplicated sorted fallback assets and digests for a curated instance. */
export function getFallbackAssetsFromCuratedInstance(
  options: Readonly<{
    fontId: string;
    instanceId: string;
    curatedInstances: typeof CURATED_FONT_INSTANCES;
  }>,
): { assets: FontAssetDependency[]; digests: FontInstanceDigest[] } {
  const assetByKey = new Map<string, FontAssetDependency>();
  getFallbacksFromFontInstance(options).forEach(({ binding }) => {
    const matched = options.curatedInstances.find((candidate) => {
      return (
        candidate.fontId === binding.fallbackFontId &&
        candidate.instanceId === binding.fallbackInstanceId
      );
    });
    if (!matched) {
      throw new VideoThemeError([
        {
          path: `font.${options.fontId}.${options.instanceId}`,
          message: `Missing fallback instance ${binding.fallbackFontId}/${binding.fallbackInstanceId}`,
        },
      ]);
    }
    const key = `${matched.fontId}\0${matched.instanceId}\0${matched.assetSha256}`;
    assetByKey.set(key, makeAssetFromCuratedInstance(matched));
  });
  const assets = [...assetByKey.values()].sort(compareFontAssets);
  return {
    assets,
    digests: assets.map(makeDigestFromFontAsset).sort(compareFontDigests),
  };
}
