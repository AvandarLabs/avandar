import path from "node:path";
import { getFontDependenciesFromStoryboard } from "../../src/showcase/fontDependencies/hostFontDependencyHelpers";
import { getAssetReferencesFromPlan } from "../lib/planHelpers/planHelpers";
import { stageSelectedPublicAssets } from "../lib/stageSelectedPublicAssets";
import { ROOT } from "./video.constants";
import type { Storyboard } from "../../src/storyboard/schema/schema";
import type { VideoThemeSnapshot } from "../../src/videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";

type StageAssetsOptions = {
  plan: Storyboard;
  directory: string;
  workspace: string;
  theme?: VideoThemeSnapshot;
  fontRoot?: string;
};

/**
 * Stages an isolated public directory with only the storyboard's selected
 * font assets from the producer root and its referenced media from `workspace`.
 */
export async function stageAssets({
  plan,
  directory,
  workspace,
  theme,
  fontRoot = ROOT,
}: Readonly<StageAssetsOptions>): Promise<string> {
  const target = path.join(directory, "bundle-public");
  const dependencies = getFontDependenciesFromStoryboard({
    plan,
    theme,
    showCaptions: plan.captions,
  });
  await stageSelectedPublicAssets({
    targetDirectory: target,
    fontRoot,
    mediaRoot: workspace,
    fontAssets: dependencies.assets,
    mediaAssets: getAssetReferencesFromPlan(plan),
  });
  return target;
}
