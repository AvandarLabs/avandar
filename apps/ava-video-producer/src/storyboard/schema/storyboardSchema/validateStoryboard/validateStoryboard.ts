import { prop } from "@avandar/utils";
import { CaptionLayout } from "../../../../scenes/layout/CaptionLayout";
import { makeResolvedVideoThemeFromSource } from "../../../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { getScopedVideoThemeSource } from "../../../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { makeThemePatchesFromTheme } from "../../../StoryFilm/makeThemePatchesFromTheme/makeThemePatchesFromTheme";
import { checkUniqueStoryboardIds } from "./checkUniqueStoryboardIds";
import { validateStoryboardDimensions } from "./validateStoryboardDimensions";
import { validateStoryboardNarration } from "./validateStoryboardNarration";
import { validateStoryboardShot } from "./validateStoryboardShot";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StoryboardPlan,
  StoryboardShot,
  StoryboardValidationOptions,
} from "./storyboardValidation.types";
import type { z } from "zod";

function _resolveEffectivePlanTheme({
  plan,
  options,
}: Readonly<{
  plan: Readonly<StoryboardPlan>;
  options: StoryboardValidationOptions | undefined;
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

function _resolveEffectiveShotTheme({
  plan,
  shot,
  planTheme,
  options,
}: Readonly<{
  plan: Readonly<StoryboardPlan>;
  shot: StoryboardShot;
  planTheme: Readonly<ResolvedVideoTheme> | undefined;
  options: StoryboardValidationOptions | undefined;
}>): Readonly<ResolvedVideoTheme> | undefined {
  if (!options?.themeSource || !shot.theme) {
    return planTheme;
  }
  const planScoped = getScopedVideoThemeSource({
    outer: options.themeSource,
    inner: { patches: makeThemePatchesFromTheme(plan.theme) },
  });
  const shotScoped = getScopedVideoThemeSource({
    outer: planScoped,
    inner: { patches: makeThemePatchesFromTheme(shot.theme) },
  });
  return makeResolvedVideoThemeFromSource(shotScoped);
}

function _getSafeSceneHeight({
  plan,
  theme,
  options,
}: Readonly<{
  plan: Readonly<StoryboardPlan>;
  theme: Readonly<ResolvedVideoTheme> | undefined;
  options: StoryboardValidationOptions | undefined;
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
        ...options?.captionOptions,
      })
    );
  } catch {
    return undefined;
  }
}

function _validateAllShots({
  plan,
  planTheme,
  sceneHeight,
  options,
  issue,
}: Readonly<{
  plan: Readonly<StoryboardPlan>;
  planTheme: Readonly<ResolvedVideoTheme> | undefined;
  sceneHeight: number | undefined;
  options: StoryboardValidationOptions | undefined;
  issue: (message: string) => void;
}>): { starts: Map<string, number>; totalFrames: number } {
  let totalFrames = 0;
  const starts = new Map<string, number>();
  plan.shots.forEach((shot) => {
    starts.set(shot.id, totalFrames);
    totalFrames += shot.durationInFrames;
    const shotTheme = _resolveEffectiveShotTheme({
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
  issue: (message: string) => void;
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
  options?: StoryboardValidationOptions,
): void {
  const issue = (message: string): void => {
    return context.addIssue({ code: "custom", message });
  };
  const planTheme = _resolveEffectivePlanTheme({ plan, options });
  const sceneHeight = _getSafeSceneHeight({ plan, theme: planTheme, options });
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
