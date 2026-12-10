import { CaptionLayout } from "../../../../scenes/layout/CaptionLayout";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { StoryboardPlan } from "./storyboardValidation.types";

type SafeSceneHeightOptions = {
  plan: Readonly<StoryboardPlan>;
  theme?: Readonly<ResolvedVideoTheme>;
};

/** Computes plan-level safe scene height after reserving the caption band. */
export function getSafeSceneHeight({
  plan,
  theme,
}: Readonly<SafeSceneHeightOptions>): number | undefined {
  if (!plan.captions) {
    return plan.height;
  }
  try {
    return (
      plan.height -
      CaptionLayout.captionBand({
        cues: plan.narration,
        width: plan.width,
        height: plan.height,
        theme,
      })
    );
  } catch {
    return undefined;
  }
}
