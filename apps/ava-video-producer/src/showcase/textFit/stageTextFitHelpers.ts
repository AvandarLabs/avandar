/**
 * Pure stage-scene text-fit evaluator dispatching scene shell headings and
 * scene-family geometry checks with structured slot and token diagnostics.
 */
import { SceneGeometry } from "../../scenes/layout/SceneGeometry";
import { TextLayout } from "../../scenes/layout/TextLayout";
import { StageSceneGeometryValidation } from "../../storyboard/schema/storyboardSchema/validateStoryboard/StageSceneGeometryValidation";
import {
  evaluateGraphFamilyShot,
  evaluateTypographyOrMetricShot,
  runStageGeometryCheck,
  type StageBodyCheckOptions,
} from "./stageSceneCheckHelpers";
import type { Storyboard } from "../../storyboard/schema/schema";
import type { ResolvedVideoTheme } from "../../videoTheme/videoTheme.types";
import type { FilmTextFitIssue } from "./filmTextFit.types";

/** Inputs for evaluating one shot's stage-level heading and scene text fit. */
export type EvaluateStageShotOptions = {
  plan: Readonly<Storyboard>;
  shot: Storyboard["shots"][number];
  shotIndex: number;
  sceneHeight: number;
  theme: Readonly<ResolvedVideoTheme>;
  item: string;
  scopePath: string;
};

const SCENE_SHELL_SCENES = new Set([
  "graph",
  "flowchart",
  "metric",
  "typography",
  "bar-comparison",
  "brand-lockup",
  "stock",
]);

function _evaluateMediaShot(
  options: Readonly<StageBodyCheckOptions>,
): FilmTextFitIssue[] {
  const { plan, shot, shotIndex, theme, item, scopePath } = options;
  if (shot.scene !== "media") {
    return [];
  }
  return runStageGeometryCheck({
    check: () => {
      StageSceneGeometryValidation.checkMedia({
        shot,
        width: plan.width,
        theme,
      });
    },
    spec: {
      item,
      scopePath,
      slotId: "media",
      fieldPath: ["shots", shotIndex, "props"],
      tokenPath: "text.stage.cardTitle",
      role: theme.semantic.text.stage.cardTitle,
    },
  });
}

function _evaluateTitleShot(
  options: Readonly<StageBodyCheckOptions>,
): FilmTextFitIssue[] {
  const { shot, shotIndex, theme, item, scopePath } = options;
  if (shot.scene !== "title") {
    return [];
  }
  const stage = theme.semantic.text.stage;
  const pairs = [
    { key: "name" as const, role: stage.title, tokenPath: "text.stage.title" },
    {
      key: "kicker" as const,
      role: stage.kicker,
      tokenPath: "text.stage.kicker",
    },
  ];
  return pairs.flatMap(({ key, role, tokenPath }) => {
    const text = shot.props[key];
    return runStageGeometryCheck({
      check: () => {
        TextLayout.measureTextRun({ text, fontSize: role.fontSize, role });
      },
      spec: {
        item,
        scopePath,
        slotId: `title.${key}`,
        fieldPath: ["shots", shotIndex, "props", key],
        tokenPath,
        role,
        offendingText: text,
      },
    });
  });
}

function _evaluateBarOrWindowShot(
  options: Readonly<StageBodyCheckOptions>,
): FilmTextFitIssue[] {
  const { plan, shot, shotIndex, sceneHeight, bounds, theme, item, scopePath } =
    options;
  if (
    shot.scene !== "bar-comparison" &&
    shot.scene !== "tilted-window" &&
    shot.scene !== "brand-lockup"
  ) {
    return [];
  }
  const stage = theme.semantic.text.stage;
  const tokenPath =
    shot.scene === "bar-comparison"
      ? "text.stage.heroFigure"
      : shot.scene === "brand-lockup"
        ? "text.stage.wordmark"
        : "text.stage.windowHeadline";
  const role =
    shot.scene === "bar-comparison"
      ? stage.heroFigure
      : shot.scene === "brand-lockup"
        ? stage.wordmark
        : stage.windowHeadline;
  return runStageGeometryCheck({
    check: () => {
      StageSceneGeometryValidation.checkBarAndWindow({
        shot,
        width: plan.width,
        height: sceneHeight,
        bounds,
        theme,
      });
    },
    spec: {
      item,
      scopePath,
      slotId: shot.scene,
      fieldPath: ["shots", shotIndex, "props"],
      tokenPath,
      role,
    },
  });
}

/**
 * Evaluates stage heading and body geometry for one storyboard shot in its
 * effective scoped theme, reporting structured slot and token diagnostics.
 */
export function evaluateStageShotTextFit(
  options: Readonly<EvaluateStageShotOptions>,
): FilmTextFitIssue[] {
  const { plan, shot, shotIndex, sceneHeight, theme, item, scopePath } =
    options;
  if (plan.width < 960 || sceneHeight < 640) {
    return [];
  }
  const props = shot.props as { title?: string; kicker?: string };
  const headingIssues =
    SCENE_SHELL_SCENES.has(shot.scene) && props.title
      ? runStageGeometryCheck({
          check: () => {
            StageSceneGeometryValidation.checkHeading({
              title: props.title,
              width: plan.width,
              theme,
            });
          },
          spec: {
            item,
            scopePath,
            slotId: "heading",
            fieldPath: ["shots", shotIndex, "props", "title"],
            tokenPath: "text.stage.sceneHeading",
            role: theme.semantic.text.stage.sceneHeading,
            offendingText: props.title,
          },
        })
      : [];
  const bounds = SceneGeometry.sceneBounds({
    width: plan.width,
    height: sceneHeight,
    hasHeading: Boolean(props.title || props.kicker),
  });
  const bodyOptions = { ...options, bounds };
  return [
    ...headingIssues,
    ...evaluateGraphFamilyShot(bodyOptions),
    ..._evaluateMediaShot(bodyOptions),
    ...evaluateTypographyOrMetricShot(bodyOptions),
    ..._evaluateTitleShot(bodyOptions),
    ..._evaluateBarOrWindowShot(bodyOptions),
  ];
}
