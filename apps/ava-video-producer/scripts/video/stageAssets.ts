import path from "node:path";
import { getAssetReferencesFromPlan } from "../lib/planHelpers/planHelpers";
import { stageSelectedPublicAssets } from "../lib/stageSelectedPublicAssets";
import { ROOT } from "./video.constants";
import type { Storyboard } from "../../src/storyboard/schema/schema";

type StageAssetsOptions = {
  plan: Storyboard;
  directory: string;
  workspace: string;
  fontRoot?: string;
};

/**
 * Stages an isolated public directory with every shipped font file from the
 * producer root and the storyboard's referenced media from `workspace`.
 */
export async function stageAssets({
  plan,
  directory,
  workspace,
  fontRoot = ROOT,
}: Readonly<StageAssetsOptions>): Promise<string> {
  const target = path.join(directory, "bundle-public");
  await stageSelectedPublicAssets({
    targetDirectory: target,
    fontRoot,
    mediaRoot: workspace,
    mediaAssets: getAssetReferencesFromPlan(plan),
  });
  return target;
}
