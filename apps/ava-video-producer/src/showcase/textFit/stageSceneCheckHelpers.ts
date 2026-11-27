/**
 * Shared stage geometry check runner plus typography and metric per-field
 * text-fit evaluators with exact slot and token-path attribution.
 */
import { TextLayout } from "../../scenes/layout/TextLayout";
import type { SceneGeometry } from "../../scenes/layout/SceneGeometry";
import type { Storyboard } from "../../storyboard/schema/schema";
import type {
  ResolvedTypeStyle,
  ResolvedVideoTheme,
} from "../../videoTheme/videoTheme.types";
import type { FilmTextFitIssue } from "./filmTextFit.types";

/** Inputs for evaluating one shot's stage-level scene text fit. */
export type StageBodyCheckOptions = {
  plan: Storyboard;
  shot: Storyboard["shots"][number];
  shotIndex: number;
  sceneHeight: number;
  bounds: ReturnType<typeof SceneGeometry.sceneBounds>;
  theme: ResolvedVideoTheme;
  item: string;
  scopePath: string;
};

type StageCheckSpec = {
  item: string;
  scopePath: string;
  slotId: string;
  fieldPath: Array<string | number>;
  tokenPath: string;
  role: ResolvedTypeStyle;
  offendingText?: string;
};

/** Runs one stage geometry check and converts thrown errors into an issue. */
export function runStageGeometryCheck(
  options: Readonly<{ check: () => void; spec: Readonly<StageCheckSpec> }>,
): FilmTextFitIssue[] {
  const { check, spec } = options;
  try {
    check();
    return [];
  } catch (error) {
    return [
      {
        item: spec.item,
        scopePath: spec.scopePath,
        slotId: spec.slotId,
        field: spec.fieldPath.join("."),
        fieldPath: [...spec.fieldPath],
        tokenPath: spec.tokenPath,
        fontId: spec.role.fontId,
        instanceId: String(spec.role.fontWeight),
        reason: "stage-fit",
        message:
          error instanceof Error
            ? error.message
            : "Stage text cannot fit legibly",
        ...(spec.offendingText === undefined
          ? {}
          : { offendingText: spec.offendingText }),
      },
    ];
  }
}

function _diagnoseMetricLabel(
  options: Readonly<StageBodyCheckOptions>,
): FilmTextFitIssue[] {
  const { shot, shotIndex, bounds, theme, item, scopePath } = options;
  if (shot.scene !== "metric") {
    return [];
  }
  const { caption } = theme.semantic.text.stage;
  return runStageGeometryCheck({
    check: () => {
      TextLayout.fitTextLines({
        lines: [shot.props.label],
        width: bounds.width - 162,
        height: 106,
        requested: 28,
        minimum: 28,
        role: caption,
        defaultLineHeight: 1.22,
      });
    },
    spec: {
      item,
      scopePath,
      slotId: "metric.label",
      fieldPath: ["shots", shotIndex, "props", "label"],
      tokenPath: "text.stage.caption",
      role: caption,
      offendingText: shot.props.label,
    },
  });
}

function _diagnoseMetricDetail(
  options: Readonly<StageBodyCheckOptions>,
): FilmTextFitIssue[] {
  const { shot, shotIndex, bounds, theme, item, scopePath } = options;
  if (shot.scene !== "metric" || !shot.props.detail) {
    return [];
  }
  const { sceneBody } = theme.semantic.text.stage;
  const detailText = shot.props.detail;
  return runStageGeometryCheck({
    check: () => {
      TextLayout.fitTextLines({
        lines: [detailText],
        width: bounds.width - 162,
        height: 110,
        requested: 20,
        minimum: 20,
        role: sceneBody,
        defaultLineHeight: 1.3,
      });
    },
    spec: {
      item,
      scopePath,
      slotId: "metric.detail",
      fieldPath: ["shots", shotIndex, "props", "detail"],
      tokenPath: "text.stage.sceneBody",
      role: sceneBody,
      offendingText: detailText,
    },
  });
}

function _evaluateMetricShot(
  options: Readonly<StageBodyCheckOptions>,
): FilmTextFitIssue[] {
  const { shot, shotIndex, bounds, theme, item, scopePath } = options;
  if (shot.scene !== "metric") {
    return [];
  }
  const stage = theme.semantic.text.stage;
  const stackIssues = runStageGeometryCheck({
    check: () => {
      TextLayout.fitMetricContent({
        ...shot.props,
        width: bounds.width,
        height: bounds.height,
        roles: {
          figure: stage.figure,
          label: stage.caption,
          unit: stage.sceneBody,
          detail: stage.sceneBody,
        },
      });
    },
    spec: {
      item,
      scopePath,
      slotId: "metric.value",
      fieldPath: ["shots", shotIndex, "props", "value"],
      tokenPath: "text.stage.figure",
      role: stage.figure,
    },
  });
  if (stackIssues.length === 0) {
    return [];
  }
  const subfieldIssues = [
    ..._diagnoseMetricLabel(options),
    ..._diagnoseMetricDetail(options),
  ];
  return subfieldIssues.length > 0 ? subfieldIssues : stackIssues;
}

function _evaluateTypographyShot(
  options: Readonly<StageBodyCheckOptions>,
): FilmTextFitIssue[] {
  const { shot, shotIndex, bounds, theme, item, scopePath } = options;
  if (shot.scene !== "typography") {
    return [];
  }
  const stage = theme.semantic.text.stage;
  const isCaption = shot.props.size === "caption";
  const iconSize = shot.props.icon ? (shot.props.icon.size ?? 160) : 0;
  return runStageGeometryCheck({
    check: () => {
      TextLayout.fitTextLines({
        lines: shot.props.lines,
        width: bounds.width,
        height: bounds.height - 56 - (shot.props.icon ? iconSize + 48 : 0),
        requested: isCaption ? 28 : (shot.props.fontSize ?? 92),
        minimum: isCaption ? 18 : undefined,
        role: isCaption
          ? stage.sceneBody
          : { ...stage.sceneHeading, lineHeight: undefined },
      });
    },
    spec: {
      item,
      scopePath,
      slotId: "typography.lines",
      fieldPath: ["shots", shotIndex, "props", "lines"],
      tokenPath: isCaption ? "text.stage.sceneBody" : "text.stage.sceneHeading",
      role: isCaption ? stage.sceneBody : stage.sceneHeading,
      offendingText: shot.props.lines.join(" "),
    },
  });
}

/** Checks typography and metric stage scenes for text overflow. */
export function evaluateTypographyOrMetricShot(
  options: Readonly<StageBodyCheckOptions>,
): FilmTextFitIssue[] {
  return [..._evaluateTypographyShot(options), ..._evaluateMetricShot(options)];
}
