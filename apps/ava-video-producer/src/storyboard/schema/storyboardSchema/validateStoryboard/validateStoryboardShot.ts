import { match, P } from "ts-pattern";
import { makeVideoMotionFromTokens } from "../../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { StoryboardValidation } from "../StoryboardValidation";
import { validateAvandarShot } from "./validateAvandarShot";
import { validateContinuityShot } from "./validateContinuityShot";
import { validateFlowchartShot } from "./validateFlowchartShot";
import { validateGraphShot } from "./validateGraphShot";
import { validateMediaShot } from "./validateMediaShot";
import { validateStageShotGeometry } from "./validateStageShotGeometry";
import { validateTiltedWindowShot } from "./validateTiltedWindowShot";
import { validateTitleShot } from "./validateTitleShot";
import { validateTypographyShot } from "./validateTypographyShot";
import type {
  ResolvedVideoTheme,
  VideoThemeSource,
} from "../../../../videoTheme/videoTheme.types";
import type {
  StoryboardCaptionOptions,
  StoryboardIssue,
  StoryboardPlan,
  StoryboardShot,
} from "./storyboardValidation.types";

type ShotValidationOptions = {
  plan: Readonly<StoryboardPlan>;
  shot: StoryboardShot;
  issue: StoryboardIssue;
  theme?: Readonly<ResolvedVideoTheme>;
  shotSource?: VideoThemeSource;
  captionOptions?: StoryboardCaptionOptions;
  sceneHeight?: number;
};

function _checkScene({
  plan,
  shot: sourceShot,
  issue,
  theme,
  captionOptions,
  sceneHeight,
}: Readonly<ShotValidationOptions>): void {
  const shared = { plan, issue, theme, captionOptions, sceneHeight };
  match(sourceShot)
    .with({ scene: "continuity" }, (shot) => {
      validateContinuityShot({ ...shared, shot });
    })
    .with({ scene: "avandar" }, (shot) => {
      validateAvandarShot({ ...shared, shot });
    })
    .with({ scene: "typography" }, (shot) => {
      validateTypographyShot({ shot, issue });
    })
    .with({ scene: "tilted-window" }, (shot) => {
      validateTiltedWindowShot({ shot, issue });
    })
    .with({ scene: "title" }, (shot) => {
      validateTitleShot({ shot, issue });
    })
    .with({ scene: "graph" }, (shot) => {
      validateGraphShot({ shot, issue });
    })
    .with({ scene: "flowchart" }, (shot) => {
      validateFlowchartShot({ shot, issue });
    })
    .with({ scene: "media" }, (shot) => {
      validateMediaShot({ shot, issue });
    })
    .with(
      { scene: P.union("bar-comparison", "brand-lockup", "metric", "stock") },
      () => {
        return undefined;
      },
    )
    .exhaustive();
}

/** Runs shared timing checks before the selected scene-specific checks. */
export function validateStoryboardShot({
  plan,
  shot,
  issue,
  theme,
  shotSource,
  captionOptions,
  sceneHeight,
}: Readonly<ShotValidationOptions>): void {
  if (shot.transitionInFrames >= shot.durationInFrames) {
    issue(`${shot.id}: transition must be shorter than the shot`);
  }
  StoryboardValidation.checkShotTransition({
    shot,
    isFirstShot: shot === plan.shots[0],
    motion: theme
      ? makeVideoMotionFromTokens(theme.semantic.motion)
      : undefined,
  }).forEach(issue);
  if (
    (shot.scene === "bar-comparison" || shot.scene === "brand-lockup") &&
    shot.props.exit &&
    shot.props.exit.atFrame >= shot.durationInFrames
  ) {
    issue(`${shot.id}: the exit must start inside the shot`);
  }
  _checkScene({ plan, shot, issue, theme, captionOptions, sceneHeight });
  validateStageShotGeometry({
    plan,
    shot,
    sceneHeight,
    theme,
    shotSource,
    issue,
  });
}
