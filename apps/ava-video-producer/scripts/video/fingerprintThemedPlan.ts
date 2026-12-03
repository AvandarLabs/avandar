import { getFontDependenciesFromStoryboard } from "../../src/showcase/fontDependencies/hostFontDependencyHelpers";
import { VideoThemeSnapshots } from "../../src/videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { fingerprintPlan } from "../lib/planHelpers/fingerprintPlan";
import { ROOT } from "./video.constants";
import type { Storyboard } from "../../src/storyboard/schema/schema";
import type { VideoThemeSnapshot } from "../../src/videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import type { PlanFingerprint } from "../lib/planHelpers/planHelpers.types";

/**
 * The plan fingerprint plus the resolved theme hash and scoped font signature,
 * so a preview only unlocks a render of the same theme and font closure.
 */
export async function fingerprintThemedPlan({
  plan,
  filename,
  workspace,
  theme,
}: Readonly<{
  plan: Storyboard;
  filename: string;
  workspace: string;
  theme: VideoThemeSnapshot;
}>): Promise<
  PlanFingerprint & {
    themeHash: string;
    filmFontSignature: string;
  }
> {
  const dependencies = getFontDependenciesFromStoryboard({
    plan,
    theme,
    showCaptions: plan.captions,
  });
  return {
    ...(await fingerprintPlan({
      root: ROOT,
      filename,
      plan,
      assetRoot: workspace,
      theme,
    })),
    themeHash: VideoThemeSnapshots.toResolvedTheme({
      snapshot: theme,
      overrideIds: [plan.id],
    }).hash,
    filmFontSignature: dependencies.filmFontSignature,
  };
}
