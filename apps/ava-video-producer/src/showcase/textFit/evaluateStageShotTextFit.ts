import { SceneGeometry } from "../../scenes/layout/SceneGeometry";
import { TextLayout } from "../../scenes/layout/TextLayout";
import { SceneHeaderLayout } from "../../scenes/SceneShell/SceneHeader/SceneHeaderLayout";
import { StageSceneGeometryValidation } from "../../storyboard/schema/storyboardSchema/validateStoryboard/StageSceneGeometryValidation";
import { evaluateBarOrWindowShot } from "./evaluateBarOrWindowShot";
import { evaluateGraphFamilyShot } from "./evaluateGraphFamilyShot";
import { evaluateMediaShot } from "./evaluateMediaShot";
import {
  evaluateTypographyOrMetricShot,
  runStageGeometryCheck,
  type StageBodyCheckOptions,
} from "./stageSceneCheckHelpers";
import type { Storyboard } from "../../storyboard/schema/schema";
import type { ResolvedVideoTheme } from "../../videoTheme/videoTheme.types";
import type { FilmTextFitIssue } from "./filmTextFit.types";

type EvaluateStageShotOptions = {
  plan: Storyboard;
  shot: Storyboard["shots"][number];
  shotIndex: number;
  sceneHeight: number;
  theme: ResolvedVideoTheme;
  item: string;
  scopePath: string;
};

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

function _evaluateHeadingIssues(
  options: Readonly<EvaluateStageShotOptions & { headingTitle?: string }>,
): FilmTextFitIssue[] {
  const { plan, shot, shotIndex, theme, item, scopePath, headingTitle } =
    options;
  if (
    !StageSceneGeometryValidation.SCENE_SHELL_SCENES.has(shot.scene) ||
    !headingTitle
  ) {
    return [];
  }
  return runStageGeometryCheck({
    check: () => {
      SceneHeaderLayout.fitTitle({
        title: headingTitle,
        width: plan.width,
        text: theme.semantic.text,
      });
    },
    spec: {
      item,
      scopePath,
      slotId: "heading",
      fieldPath: ["shots", shotIndex, "props", "title"],
      tokenPath: "text.stage.sceneHeading",
      role: theme.semantic.text.stage.sceneHeading,
      offendingText: headingTitle,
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
  const { plan, shot, sceneHeight } = options;
  if (plan.width < 960 || sceneHeight < 640) {
    return [];
  }
  const headingProps = StageSceneGeometryValidation.getShotHeadingProps(shot);
  const headingIssues = _evaluateHeadingIssues({
    ...options,
    headingTitle: headingProps.title,
  });
  const bounds = SceneGeometry.sceneBounds({
    width: plan.width,
    height: sceneHeight,
    hasHeading: Boolean(headingProps.title || headingProps.kicker),
  });
  const bodyOptions = { ...options, bounds };
  return [
    ...headingIssues,
    ...evaluateGraphFamilyShot(bodyOptions),
    ...evaluateMediaShot(bodyOptions),
    ...evaluateTypographyOrMetricShot(bodyOptions),
    ..._evaluateTitleShot(bodyOptions),
    ...evaluateBarOrWindowShot(bodyOptions),
  ];
}
