/**
 * Helpers for hashing every shipped font file and built-in theme documents
 * into storyboard plan fingerprints.
 */
import fs from "node:fs/promises";
import path from "node:path";
import { promiseMapSequential, prop, sortObjList } from "@avandar/utils";
import { VideoFontSet } from "../../../src/videoTheme/videoFontRegistry/VideoFontSet/VideoFontSet";
import { getSha256FromFile } from "../getSha256FromFile";
import { getPublicAssetPathFromAsset } from "./planHelpers";
import type { FontAssetDependency } from "../../../src/videoTheme/typographyDependencies.types";
import type { PlanFingerprint } from "./planHelpers.types";
import type { Dirent } from "node:fs";

/** Built-in `themes/*.theme.json` files under `root`, rejecting symlinks. */
export async function listBuiltInThemeFilesFromRoot(
  options: Readonly<{
    root: string;
    assertNoSourceSymlinks: (filename: string) => Promise<void>;
  }>,
): Promise<string[]> {
  const { root, assertNoSourceSymlinks } = options;
  const themesDir = path.join(root, "themes");
  const entries = await (async (): Promise<Dirent[]> => {
    try {
      await assertNoSourceSymlinks(themesDir);
      return await fs.readdir(themesDir, { withFileTypes: true });
    } catch (error) {
      if (
        error instanceof Error &&
        "code" in error &&
        error.code === "ENOENT"
      ) {
        return [];
      }
      throw error;
    }
  })();
  return sortObjList(
    entries.filter((entry) => {
      return !entry.name.startsWith(".") && entry.name.endsWith(".theme.json");
    }),
    { sortBy: prop("name") },
  ).map((entry) => {
    if (entry.isSymbolicLink()) {
      throw new Error("Renderer source cannot contain symlinks");
    }
    return `themes/${entry.name}`;
  });
}

type HashFontSetOptions = {
  root: string;
  assertNoSourceSymlinks: (filename: string) => Promise<void>;
};

async function _hashFontSetFile(
  options: Readonly<
    HashFontSetOptions & { fontAsset: Readonly<FontAssetDependency> }
  >,
): Promise<string> {
  const { root, fontAsset, assertNoSourceSymlinks } = options;
  try {
    await assertNoSourceSymlinks(
      path.join(root, "public", fontAsset.publicPath),
    );
    const filename = await getPublicAssetPathFromAsset({
      root,
      asset: fontAsset.publicPath,
    });
    return await getSha256FromFile(filename);
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") {
      throw new Error(
        `Missing required font asset ${fontAsset.fontId}/${fontAsset.instanceId} (${fontAsset.publicPath})`,
      );
    }
    throw error;
  }
}

/**
 * Hashes the actual bytes of every file of the shipped font set under
 * `root/public`. A missing file stops every plan with a named error.
 */
export async function hashFontSetFromRoot(
  options: Readonly<HashFontSetOptions>,
): Promise<PlanFingerprint["assets"]> {
  return promiseMapSequential(VideoFontSet.assets, async (fontAsset) => {
    return {
      path: fontAsset.publicPath,
      sha256: await _hashFontSetFile({ ...options, fontAsset }),
    };
  });
}
