/**
 * Scene-specific stage text-fit checks mirroring `StageSceneGeometryValidation`
 * with structured slot, field, and token-path diagnostics.
 */
import { GraphLayout } from "../../scenes/layout/GraphLayout";
import { TextLayout } from "../../scenes/layout/TextLayout";
import { StageSceneGeometryValidation } from "../../storyboard/schema/storyboardSchema/validateStoryboard/StageSceneGeometryValidation";
import type { SceneGeometry } from "../../scenes/layout/SceneGeometry";
import type { Storyboard } from "../../storyboard/schema/schema";
import type {
  ResolvedTypeStyle,
  ResolvedVideoTheme,
} from "../../videoTheme/videoTheme.types";
import type { FilmTextFitIssue } from "./filmTextFit.types";

/** Inputs for evaluating one shot's stage-level scene text fit. */
export type StageBodyCheckOptions = {
  plan: Readonly<Storyboard>;
  shot: Storyboard["shots"][number];
  shotIndex: number;
  sceneHeight: number;
  bounds: ReturnType<typeof SceneGeometry.sceneBounds>;
  theme: Readonly<ResolvedVideoTheme>;
  item: string;
  scopePath: string;
};

/** Metadata describing one stage text check for failure attribution. */
export type StageCheckSpec = {
  item: string;
  scopePath: string;
  slotId: string;
  fieldPath: ReadonlyArray<string | number>;
  tokenPath: string;
  role: Readonly<ResolvedTypeStyle>;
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
        fieldPath: spec.fieldPath,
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

function _evaluateMetricShot(
  options: Readonly<StageBodyCheckOptions>,
): FilmTextFitIssue[] {
  const { shot, shotIndex, bounds, theme, item, scopePath } = options;
  if (shot.scene !== "metric") {
    return [];
  }
  const stage = theme.semantic.text.stage;
  return runStageGeometryCheck({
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
      slotId: "metric",
      fieldPath: ["shots", shotIndex, "props", "label"],
      tokenPath: "text.stage.figure",
      role: stage.figure,
    },
  });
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
    },
  });
}

/** Checks graph and flowchart stage scenes for text overflow. */
export function evaluateGraphFamilyShot(
  options: Readonly<StageBodyCheckOptions>,
): FilmTextFitIssue[] {
  const { shot, shotIndex, bounds, theme, item, scopePath } = options;
  if (shot.scene !== "graph" && shot.scene !== "flowchart") {
    return [];
  }
  const nodes =
    shot.scene === "graph"
      ? shot.props.nodes
      : GraphLayout.flowNodes(shot.props.steps);
  const edges =
    shot.scene === "graph" ? shot.props.edges : shot.props.connectors;
  return runStageGeometryCheck({
    check: () => {
      StageSceneGeometryValidation.checkGraph({ nodes, edges, bounds, theme });
    },
    spec: {
      item,
      scopePath,
      slotId: shot.scene,
      fieldPath: [
        "shots",
        shotIndex,
        "props",
        shot.scene === "graph" ? "nodes" : "steps",
      ],
      tokenPath: "text.stage.cardTitle",
      role: theme.semantic.text.stage.cardTitle,
    },
  });
}

/** Checks typography and metric stage scenes for text overflow. */
export function evaluateTypographyOrMetricShot(
  options: Readonly<StageBodyCheckOptions>,
): FilmTextFitIssue[] {
  return [..._evaluateTypographyShot(options), ..._evaluateMetricShot(options)];
}
