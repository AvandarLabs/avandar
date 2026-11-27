import { CaptionLayout } from "../../../../scenes/layout/CaptionLayout";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StoryboardCaptionOptions,
  StoryboardPlan,
} from "./storyboardValidation.types";

type SafeSceneHeightOptions = {
  plan: Readonly<StoryboardPlan>;
  theme?: Readonly<ResolvedVideoTheme>;
  captionOptions?: StoryboardCaptionOptions;
};

/** Computes plan-level safe scene height after reserving the caption band. */
export function getSafeSceneHeight({
  plan,
  theme,
  captionOptions,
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
        ...captionOptions,
      })
    );
  } catch {
    return undefined;
  }
}
