import { VideoThemeSnapshots } from "../../src/videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { fingerprintPlan } from "../lib/planHelpers/fingerprintPlan";
import { ROOT } from "./video.constants";
import type { Storyboard } from "../../src/storyboard/schema/schema";
import type { VideoThemeSnapshot } from "../../src/videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import type { PlanFingerprint } from "../lib/planHelpers/planHelpers.types";

/**
 * The plan fingerprint, which covers every shipped font file, plus the
 * resolved theme hash, so a preview only unlocks a render of the same theme
 * and the same font files.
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
}>): Promise<PlanFingerprint & { themeHash: string }> {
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
