import { ContinuityTimeline } from "../../../../continuity/ContinuityTimeline/ContinuityTimeline";
import { getSafeSceneHeight } from "./getSafeSceneHeight";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StoryboardCaptionOptions,
  StoryboardIssue,
  StoryboardPlan,
  StoryboardShot,
} from "./storyboardValidation.types";

type ValidateContinuityShotOptions = {
  plan: Readonly<StoryboardPlan>;
  shot: Extract<StoryboardShot, { scene: "continuity" }>;
  issue: StoryboardIssue;
  theme?: Readonly<ResolvedVideoTheme>;
  captionOptions?: StoryboardCaptionOptions;
  sceneHeight?: number;
};

/** Checks the authored continuity scene and reports its issues in order. */
export function validateContinuityShot({
  plan,
  shot,
  issue,
  theme,
  captionOptions,
  sceneHeight,
}: Readonly<ValidateContinuityShotOptions>): void {
  const stageHeight =
    sceneHeight ?? getSafeSceneHeight({ plan, theme, captionOptions });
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
