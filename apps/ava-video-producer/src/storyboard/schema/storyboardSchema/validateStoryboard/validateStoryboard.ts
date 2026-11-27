import { prop } from "@avandar/utils";
import { makeResolvedVideoThemeFromSource } from "../../../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { getScopedVideoThemeSource } from "../../../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { makeThemePatchesFromTheme } from "../../../StoryFilm/makeThemePatchesFromTheme/makeThemePatchesFromTheme";
import { checkUniqueStoryboardIds } from "./checkUniqueStoryboardIds";
import { getSafeSceneHeight } from "./getSafeSceneHeight";
import { validateStoryboardDimensions } from "./validateStoryboardDimensions";
import { validateStoryboardNarration } from "./validateStoryboardNarration";
import { validateStoryboardShot } from "./validateStoryboardShot";
import type {
  ResolvedVideoTheme,
  VideoThemeSource,
} from "../../../../videoTheme/videoTheme.types";
import type {
  StoryboardIssue,
  StoryboardPlan,
  StoryboardShot,
  StoryboardValidationOptions,
} from "./storyboardValidation.types";
import type { z } from "zod";

type EffectiveShotThemeOptions = {
  plan: Readonly<StoryboardPlan>;
  shot: StoryboardShot;
  planTheme: Readonly<ResolvedVideoTheme> | undefined;
  options: Readonly<StoryboardValidationOptions> | undefined;
};

type ValidateAllShotsOptions = {
  plan: Readonly<StoryboardPlan>;
  planTheme: Readonly<ResolvedVideoTheme> | undefined;
  sceneHeight: number | undefined;
  options: Readonly<StoryboardValidationOptions> | undefined;
  issue: StoryboardIssue;
};

function _getEffectivePlanTheme({
  plan,
  options,
}: Readonly<{
  plan: Readonly<StoryboardPlan>;
  options: Readonly<StoryboardValidationOptions> | undefined;
}>): Readonly<ResolvedVideoTheme> | undefined {
  if (options?.theme) {
    return options.theme;
  }
  if (!options?.themeSource) {
    return undefined;
  }
  const scoped = getScopedVideoThemeSource({
    outer: options.themeSource,
    inner: { patches: makeThemePatchesFromTheme(plan.theme) },
  });
  return makeResolvedVideoThemeFromSource(scoped);
}

function _getEffectiveShotSource({
  plan,
  shot,
  options,
}: Readonly<Pick<EffectiveShotThemeOptions, "plan" | "shot" | "options">>):
  | VideoThemeSource
  | undefined {
  if (!options?.themeSource) {
    return undefined;
  }
  const planScoped = getScopedVideoThemeSource({
    outer: options.themeSource,
    inner: { patches: makeThemePatchesFromTheme(plan.theme) },
  });
  return shot.theme
    ? getScopedVideoThemeSource({
        outer: planScoped,
        inner: { patches: makeThemePatchesFromTheme(shot.theme) },
      })
    : planScoped;
}

function _getEffectiveShotTheme({
  plan,
  shot,
  planTheme,
  options,
}: Readonly<EffectiveShotThemeOptions>):
  | Readonly<ResolvedVideoTheme>
  | undefined {
  if (!options?.themeSource || !shot.theme) {
    return planTheme;
  }
  const shotScoped = _getEffectiveShotSource({ plan, shot, options });
  return shotScoped ? makeResolvedVideoThemeFromSource(shotScoped) : planTheme;
}

function _validateAllShots({
  plan,
  planTheme,
  sceneHeight,
  options,
  issue,
}: Readonly<ValidateAllShotsOptions>): {
  starts: Map<string, number>;
  totalFrames: number;
} {
  let totalFrames = 0;
  const starts = new Map<string, number>();
  plan.shots.forEach((shot) => {
    starts.set(shot.id, totalFrames);
    totalFrames += shot.durationInFrames;
    const shotSource = _getEffectiveShotSource({ plan, shot, options });
    const shotTheme = _getEffectiveShotTheme({
      plan,
      shot,
      planTheme,
      options,
    });
    validateStoryboardShot({
      plan,
      shot,
      issue,
      theme: shotTheme,
      shotSource,
      captionOptions: options?.captionOptions,
      sceneHeight,
    });
  });
  return { starts, totalFrames };
}

function _checkUniquePlanIds({
  plan,
  issue,
}: Readonly<{
  plan: Readonly<StoryboardPlan>;
  issue: StoryboardIssue;
}>): void {
  checkUniqueStoryboardIds({
    ids: plan.shots.map(prop("id")),
    name: "Shot",
    issue,
  });
  checkUniqueStoryboardIds({
    ids: plan.narration.map(prop("id")),
    name: "Narration cue",
    issue,
  });
  checkUniqueStoryboardIds({
    ids: plan.soundEffects.map(prop("id")),
    name: "Sound effect",
    issue,
  });
}

/** Reports cross-field storyboard issues in their original validation order. */
export function validateStoryboard(
  plan: StoryboardPlan,
  context: z.RefinementCtx,
  options?: Readonly<StoryboardValidationOptions>,
): void {
  const issue = (message: string): void => {
    return context.addIssue({ code: "custom", message });
  };
  const planTheme = _getEffectivePlanTheme({ plan, options });
  const sceneHeight = getSafeSceneHeight({
    plan,
    theme: planTheme,
    captionOptions: options?.captionOptions,
  });
  _checkUniquePlanIds({ plan, issue });
  validateStoryboardDimensions({
    plan,
    issue,
    theme: planTheme,
    captionOptions: options?.captionOptions,
  });
  const { starts, totalFrames } = _validateAllShots({
    plan,
    planTheme,
    sceneHeight,
    options,
    issue,
  });
  validateStoryboardNarration({ plan, starts, issue });
  if (plan.narrationTrack && plan.narrationTrack.startFrame >= totalFrames) {
    issue("Narration track starts after the film ends");
  }
  if (
    plan.soundEffects.some((sound) => {
      return sound.atFrame >= totalFrames;
    })
  ) {
    issue("Sound effect starts after the film ends");
  }
}
