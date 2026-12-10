import { ContinuityThemePlans } from "../../continuity/ContinuityThemePlans/ContinuityThemePlans";
import { makeThemePatchesFromTheme } from "../../storyboard/StoryFilm/makeThemePatchesFromTheme/makeThemePatchesFromTheme";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { VideoThemeSnapshots } from "../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import {
  evaluateContinuityShotTextFit,
  mergeStockFitEvaluations,
} from "./continuityTextFitHelpers";
import { evaluateCaptionsTextFit } from "./evaluateCaptionsTextFit";
import { evaluateStageShotTextFit } from "./evaluateStageShotTextFit";
import {
  evaluateStockRequestTextFit,
  type StockFitEvaluation,
} from "./evaluateStockRequestTextFit";
import type { Storyboard } from "../../storyboard/schema/schema";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type {
  FilmTextFitReport,
  StoryboardTextFitOptions,
} from "./filmTextFit.types";

type ShotEvaluationOptions = {
  frameCoverage?: StoryboardTextFitOptions["frameCoverage"];
  plan: Storyboard;
  shot: Storyboard["shots"][number];
  shotIndex: number;
  planSource: VideoThemeSource;
  sceneHeight: number;
  item: string;
};

type ThemedPlanContextOptions = {
  plan: Storyboard;
  theme: StoryboardTextFitOptions["theme"];
  overrideIds: string[];
};

type EvaluatePlanShotsOptions = {
  frameCoverage?: StoryboardTextFitOptions["frameCoverage"];
  plan: Storyboard;
  planSource: VideoThemeSource;
  sceneHeight: number;
  item: string;
};

function _evaluateShot(
  options: Readonly<ShotEvaluationOptions>,
): StockFitEvaluation {
  const { plan, shot, shotIndex, planSource, item } = options;
  const shotSource = getScopedVideoThemeSource({
    outer: planSource,
    inner: { patches: makeThemePatchesFromTheme(shot.theme) },
  });
  const scopePath = `shot:${shotIndex}:${shot.id}`;
  if (shot.scene === "continuity") {
    return evaluateContinuityShotTextFit({
      ...options,
      planWidth: plan.width,
      shot,
      shotSource,
      scopePath,
    });
  }
  const stageIssues = evaluateStageShotTextFit({
    ...options,
    theme: makeResolvedVideoThemeFromSource(shotSource),
    scopePath,
  });
  if (shot.scene !== "stock") {
    return { layouts: {}, issues: stageIssues };
  }
  const stockPart = evaluateStockRequestTextFit({
    outerSource: shotSource,
    request: shot.props,
    item,
    scopePath: `${scopePath}:stock:${shot.props.preset}`,
    fieldPrefix: ["shots", shotIndex, "props", "input"],
    frameCoverage: options.frameCoverage,
  });
  return mergeStockFitEvaluations([
    { layouts: {}, issues: stageIssues },
    stockPart,
  ]);
}

function _prepareThemedPlanContext(
  options: Readonly<ThemedPlanContextOptions>,
): {
  themedPlan: Storyboard;
  planSource: VideoThemeSource;
} {
  const { plan, theme, overrideIds } = options;
  VideoThemeSnapshots.toResolvedTheme({ snapshot: theme, overrideIds });
  const filmSource = VideoThemeSnapshots.toSource({
    snapshot: theme,
    overrideIds,
  });
  const themedPlan = ContinuityThemePlans.fromVideoThemeSnapshot({
    plan,
    snapshot: theme,
    overrideIds,
  });
  const planSource = getScopedVideoThemeSource({
    outer: filmSource,
    inner: { patches: makeThemePatchesFromTheme(themedPlan.theme) },
  });
  return { themedPlan, planSource };
}

function _evaluatePlanShots(
  options: Readonly<EvaluatePlanShotsOptions>,
): StockFitEvaluation {
  return mergeStockFitEvaluations(
    options.plan.shots.map((shot, shotIndex) => {
      return _evaluateShot({ ...options, shot, shotIndex });
    }),
  );
}

/**
 * Computes a deterministic themed text-fit report across captions, stage text,
 * stock shots, and nested continuity stock beats for a storyboard plan.
 */
export function getStoryboardTextFitReport(
  options: Readonly<StoryboardTextFitOptions>,
): FilmTextFitReport {
  const {
    plan,
    theme,
    showCaptions = plan.captions,
    captionOptions,
    item = plan.id,
    overrideIds = [plan.id],
  } = options;
  const { themedPlan, planSource } = _prepareThemedPlanContext({
    plan,
    theme,
    overrideIds,
  });
  const captionEvaluation = evaluateCaptionsTextFit({
    plan: themedPlan,
    planTheme: makeResolvedVideoThemeFromSource(planSource),
    item,
    showCaptions,
    captionOptions,
  });
  const shotEvaluation = _evaluatePlanShots({
    plan: themedPlan,
    planSource,
    sceneHeight: captionEvaluation.sceneHeight,
    frameCoverage: options.frameCoverage,
    item,
  });
  const issues = [...captionEvaluation.issues, ...shotEvaluation.issues];
  return {
    frameCoverage: options.frameCoverage ?? "sampled",
    ok: issues.length === 0,
    item,
    captionBand: captionEvaluation.captionBand,
    captions: captionEvaluation.captions,
    layouts: shotEvaluation.layouts,
    issues,
  };
}
