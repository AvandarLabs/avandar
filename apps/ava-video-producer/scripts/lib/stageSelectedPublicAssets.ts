import fs from "node:fs/promises";
import path from "node:path";
import { promiseMapSequential } from "@avandar/utils";
import { getSha256FromFile } from "./getSha256FromFile";
import { getPublicAssetPathFromAsset } from "./planHelpers/planHelpers";
import type { FontAssetDependency } from "../../src/videoTheme/typographyDependencies.types";

type StageSelectedPublicAssetsOptions = {
  targetDirectory: string;
  fontRoot: string;
  mediaRoot: string;
  fontAssets: readonly FontAssetDependency[];
  mediaAssets: readonly string[];
};

function _deduplicateFontAssets(
  fontAssets: readonly FontAssetDependency[],
): FontAssetDependency[] {
  const byPath = new Map<string, FontAssetDependency>();
  fontAssets.forEach((asset) => {
    byPath.set(asset.publicPath, asset);
  });
  return [...byPath.values()].sort((left, right) => {
    return left.publicPath < right.publicPath
      ? -1
      : left.publicPath > right.publicPath
        ? 1
        : 0;
  });
}

function _assertNoMediaCollisions(
  options: Readonly<{
    mediaAssets: readonly string[];
    reservedFontPaths: ReadonlySet<string>;
  }>,
): void {
  options.mediaAssets.forEach((mediaAsset) => {
    if (
      mediaAsset.startsWith("fonts/") ||
      options.reservedFontPaths.has(mediaAsset)
    ) {
      throw new Error(
        `Storyboard media collides with reserved font asset path: ${mediaAsset}`,
      );
    }
  });
}

async function _stageOneFontAsset(
  options: Readonly<{
    targetDirectory: string;
    fontRoot: string;
    fontAsset: Readonly<FontAssetDependency>;
  }>,
): Promise<void> {
  const { targetDirectory, fontRoot, fontAsset } = options;
  let sourcePath: string;
  try {
    sourcePath = await getPublicAssetPathFromAsset({
      root: fontRoot,
      asset: fontAsset.publicPath,
    });
  } catch {
    throw new Error(
      `Missing required font asset ${fontAsset.fontId}/${fontAsset.instanceId} (${fontAsset.publicPath})`,
    );
  }
  const actualSha256 = (await getSha256FromFile(sourcePath)).toLowerCase();
  const expectedSha256 = fontAsset.assetSha256.toLowerCase();
  if (actualSha256 !== expectedSha256) {
    throw new Error(
      `SHA-256 digest mismatch for required font asset ${fontAsset.fontId}/${fontAsset.instanceId} (${fontAsset.publicPath}): expected ${expectedSha256}, got ${actualSha256}`,
    );
  }
  const destination = path.join(targetDirectory, fontAsset.publicPath);
  await fs.mkdir(path.dirname(destination), { recursive: true });
  await fs.copyFile(sourcePath, destination, fs.constants.COPYFILE_EXCL);
}

async function _stageOneMediaAsset(
  options: Readonly<{
    targetDirectory: string;
    mediaRoot: string;
    mediaAsset: string;
  }>,
): Promise<void> {
  const destination = path.join(options.targetDirectory, options.mediaAsset);
  await fs.mkdir(path.dirname(destination), { recursive: true });
  await fs.copyFile(
    await getPublicAssetPathFromAsset({
      root: options.mediaRoot,
      asset: options.mediaAsset,
    }),
    destination,
    fs.constants.COPYFILE_EXCL,
  );
}

/**
 * Stages an isolated public directory containing only the exact verified font
 * assets copied from `fontRoot` and referenced media copied from `mediaRoot`.
 *
 * Rejects storyboard-media collisions against the reserved `fonts/` namespace,
 * missing required font instances, and on-disk font byte digest mismatches.
 * Shared by `stageAssets`, `bundleShowcaseFilms`, `renderFilm`, and stock CLI
 * renderers.
 */
export async function stageSelectedPublicAssets(
  options: Readonly<StageSelectedPublicAssetsOptions>,
): Promise<void> {
  const uniqueFonts = _deduplicateFontAssets(options.fontAssets);
  const uniqueMedia = [...new Set(options.mediaAssets)].sort();
  const reservedFontPaths = new Set(
    uniqueFonts.map((asset) => {
      return asset.publicPath;
    }),
  );
  _assertNoMediaCollisions({
    mediaAssets: uniqueMedia,
    reservedFontPaths,
  });
  await fs.rm(options.targetDirectory, { recursive: true, force: true });
  await fs.mkdir(options.targetDirectory, { recursive: true });
  await promiseMapSequential(uniqueFonts, (fontAsset) => {
    return _stageOneFontAsset({
      targetDirectory: options.targetDirectory,
      fontRoot: options.fontRoot,
      fontAsset,
    });
  });
  await promiseMapSequential(uniqueMedia, (mediaAsset) => {
    return _stageOneMediaAsset({
      targetDirectory: options.targetDirectory,
      mediaRoot: options.mediaRoot,
      mediaAsset,
    });
  });
}
