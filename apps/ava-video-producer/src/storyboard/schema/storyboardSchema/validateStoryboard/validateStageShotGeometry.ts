import { GraphLayout } from "../../../../scenes/layout/GraphLayout";
import { SceneGeometry } from "../../../../scenes/layout/SceneGeometry";
import { TextLayout } from "../../../../scenes/layout/TextLayout";
import { parseStockInput } from "../../../../stock/contracts/parseStockInput/parseStockInput";
import { makeResolvedVideoThemeFromSource } from "../../../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeThemePatchFromStockColors } from "../../../../videoTheme/makeThemePatchFromStockColors/makeThemePatchFromStockColors";
import { getScopedVideoThemeSource } from "../../../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { StageSceneGeometryValidation } from "./StageSceneGeometryValidation";
import type {
  ResolvedVideoTheme,
  VideoThemeSource,
} from "../../../../videoTheme/videoTheme.types";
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
  shotSource?: VideoThemeSource;
  issue: StoryboardIssue;
};

type DispatchOptions = {
  plan: Readonly<StoryboardPlan>;
  shot: StoryboardShot;
  sceneHeight: number;
  bounds: ReturnType<typeof SceneGeometry.sceneBounds>;
  theme: Readonly<ResolvedVideoTheme>;
};

function _checkTitleGeometry({
  shot,
  theme,
}: Readonly<{
  shot: Extract<StoryboardShot, { scene: "title" }>;
  theme: Readonly<ResolvedVideoTheme>;
}>): void {
  const stage = theme.semantic.text.stage;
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
    StageSceneGeometryValidation.checkTypography({ shot, bounds, theme });
    return;
  }
  if (shot.scene === "metric") {
    StageSceneGeometryValidation.checkMetric({ shot, bounds, theme });
    return;
  }
  if (shot.scene === "title") {
    _checkTitleGeometry({ shot, theme });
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
}: Readonly<{
  plan: Readonly<StoryboardPlan>;
  shot: StoryboardShot;
  sceneHeight: number;
  theme: Readonly<ResolvedVideoTheme>;
}>): void {
  const headingProps = StageSceneGeometryValidation.getShotHeadingProps(shot);
  if (StageSceneGeometryValidation.SCENE_SHELL_SCENES.has(shot.scene)) {
    StageSceneGeometryValidation.checkHeading({
      title: headingProps.title,
      width: plan.width,
      theme,
    });
  }
  const bounds = SceneGeometry.sceneBounds({
    width: plan.width,
    height: sceneHeight,
    hasHeading: Boolean(headingProps.title || headingProps.kicker),
  });
  _dispatchThemedShot({ plan, shot, sceneHeight, bounds, theme });
}

function _getEffectiveStockTheme(
  options: Readonly<{
    shot: Extract<StoryboardShot, { scene: "stock" }>;
    theme: Readonly<ResolvedVideoTheme> | undefined;
    shotSource: VideoThemeSource | undefined;
  }>,
): Readonly<ResolvedVideoTheme> | undefined {
  const { shot, theme, shotSource } = options;
  if (!shotSource) {
    return theme;
  }
  const stockPatches =
    shot.props.accent || shot.props.background
      ? [
          makeThemePatchFromStockColors({
            accent: shot.props.accent,
            background: shot.props.background,
          }),
        ]
      : [];
  return makeResolvedVideoThemeFromSource(
    getScopedVideoThemeSource({
      outer: shotSource,
      inner: { overrideIds: [shot.props.preset], patches: stockPatches },
    }),
  );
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
  shotSource,
  issue,
}: Readonly<ShotGeometryOptions>): void {
  if (shot.scene === "stock") {
    try {
      parseStockInput({
        preset: shot.props.preset,
        rawInput: shot.props.input,
        theme: _getEffectiveStockTheme({ shot, theme, shotSource }),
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
