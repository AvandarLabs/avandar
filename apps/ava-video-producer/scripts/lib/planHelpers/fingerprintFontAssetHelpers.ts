/**
 * Helpers for hashing selected font asset bytes and built-in theme documents
 * into storyboard plan fingerprints.
 */
import fs from "node:fs/promises";
import path from "node:path";
import {
  isDefined,
  promiseMapSequential,
  prop,
  sortObjList,
} from "@avandar/utils";
import { getFontDependenciesFromStoryboard } from "../../../src/showcase/fontDependencies/hostFontDependencyHelpers";
import { getSha256FromFile } from "../getSha256FromFile";
import { getPublicAssetPathFromAsset } from "./planHelpers";
import type { Storyboard } from "../../../src/storyboard/schema/schema";
import type { VideoThemeSnapshot } from "../../../src/videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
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

type HashSelectedFontAssetsOptions = {
  root: string;
  plan: Readonly<Storyboard>;
  theme?: Readonly<VideoThemeSnapshot>;
  assertNoSourceSymlinks: (filename: string) => Promise<void>;
};

/** Hashes each selected font file's actual bytes on disk under `root`. */
export async function hashSelectedFontAssetsFromPlan(
  options: Readonly<HashSelectedFontAssetsOptions>,
): Promise<PlanFingerprint["assets"]> {
  const { root, plan, theme, assertNoSourceSymlinks } = options;
  const dependencies = getFontDependenciesFromStoryboard({
    plan,
    theme,
    showCaptions: plan.captions,
  });
  const hashed = await promiseMapSequential(
    dependencies.assets,
    async (fontAsset) => {
      const candidate = path.join(root, "public", fontAsset.publicPath);
      try {
        await assertNoSourceSymlinks(candidate);
        const filename = await getPublicAssetPathFromAsset({
          root,
          asset: fontAsset.publicPath,
        });
        return {
          path: fontAsset.publicPath,
          sha256: await getSha256FromFile(filename),
        };
      } catch (error) {
        const isMissing =
          error instanceof Error && "code" in error && error.code === "ENOENT";
        if (isMissing && theme === undefined) {
          return undefined;
        }
        if (isMissing) {
          throw new Error(
            `Missing required font asset ${fontAsset.fontId}/${fontAsset.instanceId} (${fontAsset.publicPath})`,
          );
        }
        throw error;
      }
    },
  );
  return hashed.filter(isDefined);
}
