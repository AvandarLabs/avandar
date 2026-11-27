import { ContinuityTimeline } from "../../../../continuity/ContinuityTimeline/ContinuityTimeline";
import { CaptionLayout } from "../../../../scenes/layout/CaptionLayout";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StoryboardCaptionOptions,
  StoryboardIssue,
  StoryboardPlan,
  StoryboardShot,
} from "./storyboardValidation.types";

function _getContinuityStageHeight({
  plan,
  theme,
  captionOptions,
}: Readonly<{
  plan: Readonly<StoryboardPlan>;
  theme?: Readonly<ResolvedVideoTheme>;
  captionOptions?: StoryboardCaptionOptions;
}>): number | undefined {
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

/** Checks the authored continuity scene and reports its issues in order. */
export function validateContinuityShot({
  plan,
  shot,
  issue,
  theme,
  captionOptions,
}: Readonly<{
  plan: Readonly<StoryboardPlan>;
  shot: Extract<StoryboardShot, { scene: "continuity" }>;
  issue: StoryboardIssue;
  theme?: Readonly<ResolvedVideoTheme>;
  captionOptions?: StoryboardCaptionOptions;
}>): void {
  const stageHeight = _getContinuityStageHeight({
    plan,
    theme,
    captionOptions,
  });
  if (
    stageHeight !== undefined &&
    (plan.width !== 1600 || stageHeight !== 840)
  ) {
    issue(`${shot.id}: continuity requires the validated 1600 by 840 stage`);
  }
  try {
    const beats = ContinuityTimeline.getContinuityTimeline(shot.props.beats);
    if (beats[beats.length - 1].end !== shot.durationInFrames) {
      issue(
        `${shot.id}: continuity shot must contain the complete beat schedule`,
      );
    }
  } catch {
    issue(`${shot.id}: invalid continuity overlap`);
  }
}
