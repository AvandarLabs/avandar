import { VideoThemeSnapshots } from "../../src/videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { fingerprintPlan } from "../lib/planHelpers/fingerprintPlan";
import { ROOT } from "./video.constants";
import type { Storyboard } from "../../src/storyboard/schema/schema";
import type { VideoThemeSnapshot } from "../../src/videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import type { PlanFingerprint } from "../lib/planHelpers/planHelpers.types";

type FingerprintThemedPlanOptions = {
  plan: Storyboard;
  filename: string;
  workspace: string;
  theme: VideoThemeSnapshot;
};

/**
 * The plan fingerprint plus the resolved theme hash, so a preview only unlocks
 * a render of the same theme.
 */
export async function fingerprintThemedPlan({
  plan,
  filename,
  workspace,
  theme,
}: Readonly<FingerprintThemedPlanOptions>): Promise<
  PlanFingerprint & {
    themeHash: string;
  }
> {
  return {
    ...(await fingerprintPlan({
      root: ROOT,
      filename,
      plan,
      assetRoot: workspace,
    })),
    themeHash: VideoThemeSnapshots.toResolvedTheme({
      snapshot: theme,
      overrideIds: [plan.id],
    }).hash,
  };
}
