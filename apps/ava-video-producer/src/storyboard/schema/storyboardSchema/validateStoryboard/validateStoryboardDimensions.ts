import { CaptionLayout } from "../../../../scenes/layout/CaptionLayout";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StoryboardCaptionOptions,
  StoryboardIssue,
  StoryboardPlan,
} from "./storyboardValidation.types";

function _checkCaptionBandSpace({
  plan,
  issue,
  theme,
  captionOptions,
}: Readonly<{
  plan: Readonly<StoryboardPlan>;
  issue: StoryboardIssue;
  theme?: Readonly<ResolvedVideoTheme>;
  captionOptions?: StoryboardCaptionOptions;
}>): void {
  try {
    const band = CaptionLayout.captionBand({
      cues: plan.narration,
      width: plan.width,
      height: plan.height,
      theme,
      ...captionOptions,
    });
    if (plan.height - band < 640) {
      issue(
        "Captioned films need at least 640px scene height after reserving the tallest caption; increase canvas height or shorten the cues",
      );
    }
  } catch (error) {
    issue(
      error instanceof Error
        ? error.message
        : "Caption text cannot fit legibly",
    );
  }
}

/** Checks canvas size, caption space, and delivery aspect ratio. */
export function validateStoryboardDimensions({
  plan,
  issue,
  theme,
  captionOptions,
}: Readonly<{
  plan: Readonly<StoryboardPlan>;
  issue: StoryboardIssue;
  theme?: Readonly<ResolvedVideoTheme>;
  captionOptions?: StoryboardCaptionOptions;
}>): void {
  const dims = [
    plan.width,
    plan.height,
    plan.delivery.width,
    plan.delivery.height,
  ];
  if (
    dims.some((value) => {
      return value % 2;
    })
  ) {
    issue("Canvas and delivery dimensions must be even");
  }
  if (plan.captions && plan.narration.length) {
    _checkCaptionBandSpace({ plan, issue, theme, captionOptions });
  }
  if (plan.width * plan.delivery.height !== plan.height * plan.delivery.width) {
    issue("Delivery and canvas aspect ratios must match");
  }
}
