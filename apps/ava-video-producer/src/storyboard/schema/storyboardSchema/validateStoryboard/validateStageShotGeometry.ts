import { GraphLayout } from "../../../../scenes/layout/GraphLayout";
import { SceneGeometry } from "../../../../scenes/layout/SceneGeometry";
import { TextLayout } from "../../../../scenes/layout/TextLayout";
import { parseStockInput } from "../../../../stock/contracts/parseStockInput/parseStockInput";
import { StageSceneGeometryValidation } from "./StageSceneGeometryValidation";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StoryboardIssue,
  StoryboardPlan,
  StoryboardShot,
} from "./storyboardValidation.types";

type ShotGeometryOptions = {
  plan: Readonly<StoryboardPlan>;
  shot: StoryboardShot;
  sceneHeight: number | undefined;
  theme: Readonly<ResolvedVideoTheme> | undefined;
  issue: StoryboardIssue;
};

type ThemedSceneGeometryOptions = {
  plan: Readonly<StoryboardPlan>;
  shot: StoryboardShot;
  sceneHeight: number;
  theme: Readonly<ResolvedVideoTheme>;
};

type DispatchOptions = {
  plan: Readonly<StoryboardPlan>;
  shot: StoryboardShot;
  sceneHeight: number;
  bounds: ReturnType<typeof SceneGeometry.sceneBounds>;
  theme: Readonly<ResolvedVideoTheme>;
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

function _checkTypographyGeometry({
  shot,
  bounds,
  theme,
}: Readonly<{
  shot: Extract<StoryboardShot, { scene: "typography" }>;
  bounds: ReturnType<typeof SceneGeometry.sceneBounds>;
  theme: Readonly<ResolvedVideoTheme>;
}>): void {
  const stage = theme.semantic.text.stage;
  const isCaption = shot.props.size === "caption";
  const iconSize = shot.props.icon ? (shot.props.icon.size ?? 160) : 0;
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
}

function _checkMetricAndTitleGeometry({
  shot,
  bounds,
  theme,
}: Readonly<{
  shot: Extract<StoryboardShot, { scene: "metric" | "title" }>;
  bounds: ReturnType<typeof SceneGeometry.sceneBounds>;
  theme: Readonly<ResolvedVideoTheme>;
}>): void {
  const stage = theme.semantic.text.stage;
  if (shot.scene === "metric") {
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
    return;
  }
  TextLayout.measureTextRun({
    text: shot.props.name,
    fontSize: stage.title.fontSize,
    role: stage.title,
  });
  TextLayout.measureTextRun({
    text: shot.props.kicker,
    fontSize: stage.kicker.fontSize,
    role: stage.kicker,
  });
}

function _dispatchThemedShot(options: Readonly<DispatchOptions>): void {
  const { plan, shot, sceneHeight, bounds, theme } = options;
  if (shot.scene === "graph") {
    StageSceneGeometryValidation.checkGraph({ ...shot.props, bounds, theme });
    return;
  }
  if (shot.scene === "flowchart") {
    const nodes = GraphLayout.flowNodes(shot.props.steps);
    const edges = shot.props.connectors;
    StageSceneGeometryValidation.checkGraph({ nodes, edges, bounds, theme });
    return;
  }
  if (shot.scene === "media") {
    StageSceneGeometryValidation.checkMedia({ shot, width: plan.width, theme });
    return;
  }
  if (shot.scene === "typography") {
    _checkTypographyGeometry({ shot, bounds, theme });
    return;
  }
  if (shot.scene === "metric" || shot.scene === "title") {
    _checkMetricAndTitleGeometry({ shot, bounds, theme });
    return;
  }
  if (
    shot.scene === "bar-comparison" ||
    shot.scene === "tilted-window" ||
    shot.scene === "brand-lockup"
  ) {
    StageSceneGeometryValidation.checkBarAndWindow({
      shot,
      width: plan.width,
      height: sceneHeight,
      bounds,
      theme,
    });
  }
}

function _checkThemedSceneGeometry({
  plan,
  shot,
  sceneHeight,
  theme,
}: Readonly<ThemedSceneGeometryOptions>): void {
  const props = shot.props as { title?: string; kicker?: string };
  if (SCENE_SHELL_SCENES.has(shot.scene)) {
    StageSceneGeometryValidation.checkHeading({
      title: props.title,
      width: plan.width,
      theme,
    });
  }
  const bounds = SceneGeometry.sceneBounds({
    width: plan.width,
    height: sceneHeight,
    hasHeading: Boolean(props.title || props.kicker),
  });
  _dispatchThemedShot({ plan, shot, sceneHeight, bounds, theme });
}

/**
 * Validates shot-level stock and themed stage text geometry in the effective
 * theme while preserving classic validation when `theme` is omitted.
 */
export function validateStageShotGeometry({
  plan,
  shot,
  sceneHeight,
  theme,
  issue,
}: Readonly<ShotGeometryOptions>): void {
  if (shot.scene === "stock") {
    try {
      parseStockInput({
        preset: shot.props.preset,
        rawInput: shot.props.input,
        theme: theme as ResolvedVideoTheme | undefined,
      });
    } catch (error) {
      issue(
        `${shot.id}: ${error instanceof Error ? error.message : "Invalid stock input"}`,
      );
      return;
    }
  }
  if (
    !theme ||
    sceneHeight === undefined ||
    plan.width < 960 ||
    sceneHeight < 640
  ) {
    return;
  }
  try {
    _checkThemedSceneGeometry({ plan, shot, sceneHeight, theme });
  } catch (error) {
    issue(
      `${shot.id}: ${error instanceof Error ? error.message : "Stage text cannot fit legibly"}`,
    );
  }
}
