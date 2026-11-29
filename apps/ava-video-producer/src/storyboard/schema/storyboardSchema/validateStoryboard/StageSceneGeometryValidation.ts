import { GraphLayout } from "../../../../scenes/layout/GraphLayout";
import { TextLayout } from "../../../../scenes/layout/TextLayout";
import { HEADLINE_BOX } from "../../../../scenes/TiltedWindowScene/windowTilt";
import type { Rect } from "../../../../scenes/layout/SceneGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { StoryboardShot } from "./storyboardValidation.types";

type GraphNode = Parameters<typeof GraphLayout.graphNodeRect>[0]["node"];
type BarComparisonShot = Extract<StoryboardShot, { scene: "bar-comparison" }>;
type TiltedWindowShot = Extract<StoryboardShot, { scene: "tilted-window" }>;

const SCENE_SHELL_SCENES = new Set([
  "graph",
  "flowchart",
  "metric",
  "typography",
  "bar-comparison",
  "brand-lockup",
  "stock",
]);

function _getShotHeadingProps(shot: Readonly<StoryboardShot>): {
  title?: string;
  kicker?: string;
} {
  const { props } = shot;
  return {
    title:
      "title" in props && typeof props.title === "string"
        ? props.title
        : undefined,
    kicker:
      "kicker" in props && typeof props.kicker === "string"
        ? props.kicker
        : undefined,
  };
}

function _checkThemedHeadingGeometry({
  title,
  width,
  theme,
}: Readonly<{
  title: string | undefined;
  width: number;
  theme: Readonly<ResolvedVideoTheme>;
}>): void {
  if (!title) {
    return;
  }
  const heading = theme.semantic.text.stage.sceneHeading;
  TextLayout.fitTextLines({
    lines: [title],
    width: width * 0.88,
    height: 74,
    requested: heading.fontSize,
    minimum: 32,
    role: heading,
    fixedTrackingPx: (heading.letterSpacing ?? 0) * heading.fontSize,
  });
}

function _checkGraphNode({
  node,
  bounds,
  theme,
}: Readonly<{
  node: GraphNode;
  bounds: Rect;
  theme: Readonly<ResolvedVideoTheme>;
}>): void {
  const { cardTitle } = theme.semantic.text.stage;
  GraphLayout.graphNodeRect({
    node,
    bounds,
    roles: { label: cardTitle, detail: cardTitle },
  });
}

function _checkGraphEdge({
  label,
  theme,
}: Readonly<{
  label: string;
  theme: Readonly<ResolvedVideoTheme>;
}>): void {
  const edgeFontSize = Number.parseFloat(theme.mantine.fontSizes.xl);
  TextLayout.measureTextWidth({
    text: label,
    fontSize: edgeFontSize,
    role: theme.semantic.text.stage.sceneBody,
  });
}

function _checkThemedGraphGeometry({
  nodes,
  edges,
  bounds,
  theme,
}: Readonly<{
  nodes: readonly GraphNode[];
  edges: ReadonlyArray<{ label?: string }>;
  bounds: Rect;
  theme: Readonly<ResolvedVideoTheme>;
}>): void {
  nodes.forEach((node) => {
    _checkGraphNode({ node, bounds, theme });
  });
  edges.forEach((edge) => {
    if (edge.label) {
      _checkGraphEdge({ label: edge.label, theme });
    }
  });
}

function _checkMediaTitle({
  title,
  width,
  theme,
}: Readonly<{
  title: string;
  width: number;
  theme: Readonly<ResolvedVideoTheme>;
}>): void {
  TextLayout.fitTextLines({
    lines: [title],
    width: width * 0.57,
    height: 54,
    requested: 36,
    minimum: 28,
    role: theme.semantic.text.stage.cardTitle,
  });
}

function _checkMediaKicker({
  kicker,
  width,
  theme,
}: Readonly<{
  kicker: string;
  width: number;
  theme: Readonly<ResolvedVideoTheme>;
}>): void {
  TextLayout.fitTextLines({
    lines: [kicker],
    width: width * 0.38,
    height: 54,
    requested: 24,
    minimum: 18,
    role: theme.semantic.text.stage.cardTitle,
  });
}

function _checkMediaCalloutPill({
  label,
  boundsWidth,
  theme,
}: Readonly<{
  label: string;
  boundsWidth: number;
  theme: Readonly<ResolvedVideoTheme>;
}>): void {
  const { caption } = theme.semantic.text.stage;
  const captionLineHeight = caption.lineHeight ?? 1;
  const rawWidth =
    TextLayout.measureTextWidth({
      text: label,
      fontSize: 22,
      role: caption,
      defaultLineHeight: captionLineHeight,
    }) + 32;
  const labelWidth = Math.min(
    boundsWidth - 32,
    Math.max(160, Math.min(460, rawWidth)),
  );
  TextLayout.fitTextLines({
    lines: [label],
    width: labelWidth - 32,
    height: 72,
    requested: 22,
    minimum: 18,
    role: caption,
    defaultLineHeight: captionLineHeight,
  });
}

function _checkThemedMediaGeometry({
  shot,
  width,
  theme,
}: Readonly<{
  shot: Extract<StoryboardShot, { scene: "media" }>;
  width: number;
  theme: Readonly<ResolvedVideoTheme>;
}>): void {
  if (shot.props.title) {
    _checkMediaTitle({ title: shot.props.title, width, theme });
  }
  if (shot.props.kicker) {
    _checkMediaKicker({ kicker: shot.props.kicker, width, theme });
  }
  (shot.props.callouts ?? []).forEach((callout) => {
    _checkMediaCalloutPill({
      label: callout.label,
      boundsWidth: width - 48,
      theme,
    });
  });
}

function _getBarPanelWidth({
  boundsWidth,
  panelCount,
}: Readonly<{ boundsWidth: number; panelCount: number }>): number {
  const gap = boundsWidth * 0.06;
  return (boundsWidth - gap * (panelCount - 1)) / panelCount;
}

function _formatBarPanelHero(
  panel: Readonly<BarComparisonShot["props"]["panels"][number]>,
): string {
  return `${TextLayout.formatMetric({
    value: panel.value,
    precision: panel.precision ?? 0,
  })}${panel.unit ?? ""}`;
}

function _checkBarComparisonPanel({
  heroText,
  panelWidth,
  boundsHeight,
  theme,
}: Readonly<{
  heroText: string;
  panelWidth: number;
  boundsHeight: number;
  theme: Readonly<ResolvedVideoTheme>;
}>): void {
  TextLayout.fitTextLines({
    lines: [heroText],
    width: panelWidth,
    height: boundsHeight * 0.3,
    requested: 150,
    minimum: 40,
    role: theme.semantic.text.stage.heroFigure,
  });
}

function _checkTiltedHeadline({
  lines,
  width,
  height,
  theme,
}: Readonly<{
  lines: readonly string[];
  width: number;
  height: number;
  theme: Readonly<ResolvedVideoTheme>;
}>): void {
  TextLayout.fitTextLines({
    lines: [...lines],
    width: width * HEADLINE_BOX.width,
    height: height * 0.3,
    requested: Math.round(height * 0.066),
    minimum: 32,
    role: theme.semantic.text.stage.windowHeadline,
  });
}

function _checkTiltedPair({
  counter,
  height,
  theme,
}: Readonly<{
  counter: Readonly<
    NonNullable<TiltedWindowShot["props"]["pair"]>[number]["counter"]
  >;
  height: number;
  theme: Readonly<ResolvedVideoTheme>;
}>): void {
  TextLayout.getCounterRangeEnvelope({
    from: counter.from ?? 0,
    to: counter.to,
    precision: counter.precision ?? 1,
    unit: counter.unit,
    fontSize: height * 0.1,
    role: theme.semantic.text.stage.windowHeadline,
  });
}

function _checkBrandWordmark({
  wordmark,
  logoHeight,
  height,
  theme,
}: Readonly<{
  wordmark: string;
  logoHeight: number | undefined;
  height: number;
  theme: Readonly<ResolvedVideoTheme>;
}>): void {
  const markHeight = logoHeight ?? Math.round(height * 0.167);
  TextLayout.measureTextWidth({
    text: wordmark,
    fontSize: markHeight * 0.72,
    role: theme.semantic.text.stage.wordmark,
    defaultLineHeight: 1,
    classicScale: 1.05,
  });
}

function _checkBarComparisonPanels({
  panels,
  bounds,
  theme,
}: Readonly<{
  panels: Extract<
    StoryboardShot,
    { scene: "bar-comparison" }
  >["props"]["panels"];
  bounds: Rect;
  theme: Readonly<ResolvedVideoTheme>;
}>): void {
  const panelWidth = _getBarPanelWidth({
    boundsWidth: bounds.width,
    panelCount: panels.length,
  });
  panels.forEach((panel) => {
    _checkBarComparisonPanel({
      heroText: _formatBarPanelHero(panel),
      panelWidth,
      boundsHeight: bounds.height,
      theme,
    });
  });
}

function _checkThemedBarAndWindowGeometry({
  shot,
  width,
  height,
  bounds,
  theme,
}: Readonly<{
  shot: Extract<
    StoryboardShot,
    { scene: "bar-comparison" | "tilted-window" | "brand-lockup" }
  >;
  width: number;
  height: number;
  bounds: Rect;
  theme: Readonly<ResolvedVideoTheme>;
}>): void {
  if (shot.scene === "brand-lockup") {
    if (shot.props.wordmark) {
      _checkBrandWordmark({
        wordmark: shot.props.wordmark,
        logoHeight: shot.props.logo.height,
        height,
        theme,
      });
    }
    return;
  }
  if (shot.scene === "bar-comparison") {
    _checkBarComparisonPanels({ panels: shot.props.panels, bounds, theme });
    return;
  }
  (shot.props.headlines ?? []).forEach((headline) => {
    _checkTiltedHeadline({ lines: headline.lines, width, height, theme });
  });
  (shot.props.pair ?? []).forEach((column) => {
    _checkTiltedPair({ counter: column.counter, height, theme });
  });
}

function _checkTypographyGeometry({
  shot,
  bounds,
  theme,
}: Readonly<{
  shot: Extract<StoryboardShot, { scene: "typography" }>;
  bounds: Rect;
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

function _checkMetricGeometry({
  shot,
  bounds,
  theme,
}: Readonly<{
  shot: Extract<StoryboardShot, { scene: "metric" }>;
  bounds: Rect;
  theme: Readonly<ResolvedVideoTheme>;
}>): void {
  const stage = theme.semantic.text.stage;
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
}

/** Preflight validators for themed stage scene copy and box geometry. */
export const StageSceneGeometryValidation = {
  /** Scene kinds that render the shared shell heading band. */
  SCENE_SHELL_SCENES,
  /** Extracts optional string heading fields from any storyboard shot. */
  getShotHeadingProps: _getShotHeadingProps,
  /** Checks themed heading text fit inside the shared scene header width. */
  checkHeading: _checkThemedHeadingGeometry,
  /** Checks one graph or flowchart node label and detail inside its box. */
  checkGraphNode: _checkGraphNode,
  /** Checks one graph or flowchart edge label at the scene body scale. */
  checkGraphEdge: _checkGraphEdge,
  /** Checks themed graph or flowchart node labels, details, and edge pills. */
  checkGraph: _checkThemedGraphGeometry,
  /** Checks themed media title fit in the upper header width. */
  checkMediaTitle: _checkMediaTitle,
  /** Checks themed media kicker fit in the upper kicker width. */
  checkMediaKicker: _checkMediaKicker,
  /** Checks one themed media callout pill against its clamped width. */
  checkMediaCalloutPill: _checkMediaCalloutPill,
  /** Checks themed media scene headings, subtitles, and callout pills. */
  checkMedia: _checkThemedMediaGeometry,
  /** Computes one bar-comparison panel width inside `boundsWidth`. */
  getBarPanelWidth: _getBarPanelWidth,
  /** Formats one bar-comparison panel's hero figure string. */
  formatBarPanelHero: _formatBarPanelHero,
  /** Checks one bar-comparison hero figure inside its panel box. */
  checkBarComparisonPanel: _checkBarComparisonPanel,
  /** Checks one tilted-window headline column against `HEADLINE_BOX`. */
  checkTiltedHeadline: _checkTiltedHeadline,
  /** Checks one tilted-window counter pair over its full numeric range. */
  checkTiltedPair: _checkTiltedPair,
  /** Checks a brand-lockup wordmark at the logo height scale. */
  checkBrandWordmark: _checkBrandWordmark,
  /** Checks themed bar-comparison, brand-lockup, and tilted-window geometry. */
  checkBarAndWindow: _checkThemedBarAndWindowGeometry,
  /** Checks themed typography scene lines inside `bounds`. */
  checkTypography: _checkTypographyGeometry,
  /** Checks themed metric scene figure, label, unit, and detail stack. */
  checkMetric: _checkMetricGeometry,
};
