import path from "node:path";
import { bundle } from "@remotion/bundler";
import { buildProduct } from "../buildProduct/buildProduct";
import { makeWorkspaceWebpackConfigFromConfig } from "../lib/makeWorkspaceWebpackConfigFromConfig";
import { getAssetReferencesFromPlan } from "../lib/planHelpers/planHelpers";
import { stageSelectedPublicAssets } from "../lib/stageSelectedPublicAssets";
import { appRoot } from "./ShowcaseFilms/ShowcaseFilms";
import type { Film } from "../../src/showcase/showcase.types";

/**
 * Headless Chrome options for rendering showcase stills. Every still script
 * uses the same options so two runs on one machine render identical pixels,
 * for example Atlas posters and theme parity frames.
 */
export const SHOWCASE_STILL_BROWSER_OPTIONS = {
  /** Chrome mode exposed by `SHOWCASE_STILL_BROWSER_OPTIONS`. */
  chromeMode: "headless-shell",
  /** Chromium options exposed by `SHOWCASE_STILL_BROWSER_OPTIONS`. */
  chromiumOptions: { headless: true, gl: "angle" },
  /** Log level exposed by `SHOWCASE_STILL_BROWSER_OPTIONS`. */
  logLevel: "error",
} as const;

/**
 * Bundles the showcase render entry with one isolated public directory that
 * holds every shipped font file and the media required by `films`. Use it
 * before a batch of `renderStill` calls, for example poster or parity frames.
 */
export async function bundleShowcaseFilms({
  films,
  directory,
}: Readonly<{
  films: readonly Film[];
  directory: string;
}>): Promise<string> {
  const publicDir = path.join(directory, "public");
  const mediaAssets = films.flatMap((film) => {
    return film.plan ? getAssetReferencesFromPlan(film.plan) : [];
  });
  await stageSelectedPublicAssets({
    targetDirectory: publicDir,
    fontRoot: appRoot,
    mediaRoot: appRoot,
    mediaAssets,
  });
  await buildProduct();
  return bundle({
    webpackOverride: makeWorkspaceWebpackConfigFromConfig,
    entryPoint: path.join(appRoot, "src/showcase/render-entry.tsx"),
    rootDir: appRoot,
    outDir: path.join(directory, "bundle"),
    publicDir,
  });
}
