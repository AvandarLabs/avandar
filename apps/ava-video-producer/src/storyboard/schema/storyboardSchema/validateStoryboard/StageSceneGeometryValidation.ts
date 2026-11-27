import { GraphLayout } from "../../../../scenes/layout/GraphLayout";
import { TextLayout } from "../../../../scenes/layout/TextLayout";
import { HEADLINE_BOX } from "../../../../scenes/TiltedWindowScene/windowTilt";
import type { Rect } from "../../../../scenes/layout/SceneGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { StoryboardShot } from "./storyboardValidation.types";

type HeadingGeometryOptions = {
  title: string | undefined;
  width: number;
  theme: Readonly<ResolvedVideoTheme>;
};

type GraphGeometryOptions = {
  nodes: ReadonlyArray<Parameters<typeof GraphLayout.graphNodeRect>[0]["node"]>;
  edges: ReadonlyArray<{ label?: string }>;
  bounds: Rect;
  theme: Readonly<ResolvedVideoTheme>;
};

type MediaCalloutPillOptions = {
  label: string;
  boundsWidth: number;
  theme: Readonly<ResolvedVideoTheme>;
};

type MediaGeometryOptions = {
  shot: Extract<StoryboardShot, { scene: "media" }>;
  width: number;
  theme: Readonly<ResolvedVideoTheme>;
};

type BarComparisonGeometryOptions = {
  shot: Extract<StoryboardShot, { scene: "bar-comparison" }>;
  bounds: Rect;
  theme: Readonly<ResolvedVideoTheme>;
};

type TiltedWindowGeometryOptions = {
  shot: Extract<StoryboardShot, { scene: "tilted-window" }>;
  width: number;
  height: number;
  theme: Readonly<ResolvedVideoTheme>;
};

type BarAndWindowGeometryOptions = {
  shot: Extract<
    StoryboardShot,
    { scene: "bar-comparison" | "tilted-window" | "brand-lockup" }
  >;
  width: number;
  height: number;
  bounds: Rect;
  theme: Readonly<ResolvedVideoTheme>;
};

function _checkThemedHeadingGeometry({
  title,
  width,
  theme,
}: Readonly<HeadingGeometryOptions>): void {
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

function _checkThemedGraphGeometry({
  nodes,
  edges,
  bounds,
  theme,
}: Readonly<GraphGeometryOptions>): void {
  const cardTitle = theme.semantic.text.stage.cardTitle;
  const edgeFontSize = Number.parseFloat(theme.mantine.fontSizes.xl);
  nodes.forEach((node) => {
    GraphLayout.graphNodeRect({
      node,
      bounds,
      roles: { label: cardTitle, detail: cardTitle },
    });
  });
  edges.forEach((edge) => {
    if (edge.label) {
      TextLayout.measureTextWidth({
        text: edge.label,
        fontSize: edgeFontSize,
        role: theme.semantic.text.stage.sceneBody,
      });
    }
  });
}

function _checkMediaCalloutPill({
  label,
  boundsWidth,
  theme,
}: Readonly<MediaCalloutPillOptions>): void {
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
}: Readonly<MediaGeometryOptions>): void {
  const { cardTitle } = theme.semantic.text.stage;
  if (shot.props.title) {
    TextLayout.fitTextLines({
      lines: [shot.props.title],
      width: width * 0.57,
      height: 54,
      requested: 36,
      minimum: 28,
      role: cardTitle,
    });
  }
  if (shot.props.kicker) {
    TextLayout.fitTextLines({
      lines: [shot.props.kicker],
      width: width * 0.38,
      height: 54,
      requested: 24,
      minimum: 18,
      role: cardTitle,
    });
  }
  (shot.props.callouts ?? []).forEach((callout) => {
    _checkMediaCalloutPill({
      label: callout.label,
      boundsWidth: width - 48,
      theme,
    });
  });
}

function _checkBarComparisonGeometry({
  shot,
  bounds,
  theme,
}: Readonly<BarComparisonGeometryOptions>): void {
  const gap = bounds.width * 0.06;
  const panelWidth =
    (bounds.width - gap * (shot.props.panels.length - 1)) /
    shot.props.panels.length;
  shot.props.panels.forEach((panel) => {
    const heroText = `${TextLayout.formatMetric({
      value: panel.value,
      precision: panel.precision ?? 0,
    })}${panel.unit ?? ""}`;
    TextLayout.fitTextLines({
      lines: [heroText],
      width: panelWidth,
      height: bounds.height * 0.3,
      requested: 150,
      minimum: 40,
      role: { ...theme.semantic.text.stage.heroFigure, lineHeight: undefined },
    });
  });
}

function _checkTiltedWindowGeometry({
  shot,
  width,
  height,
  theme,
}: Readonly<TiltedWindowGeometryOptions>): void {
  const role = theme.semantic.text.stage.windowHeadline;
  if (shot.props.headlines) {
    shot.props.headlines.forEach((headline) => {
      TextLayout.fitTextLines({
        lines: headline.lines,
        width: width * HEADLINE_BOX.width,
        height: height * 0.3,
        requested: Math.round(height * 0.066),
        minimum: 32,
        role,
      });
    });
  }
  if (shot.props.pair) {
    shot.props.pair.forEach((column) => {
      TextLayout.getCounterRangeEnvelope({
        from: column.counter.from ?? 0,
        to: column.counter.to,
        precision: column.counter.precision ?? 1,
        unit: column.counter.unit,
        fontSize: height * 0.1,
        role,
      });
    });
  }
}

function _checkThemedBarAndWindowGeometry({
  shot,
  width,
  height,
  bounds,
  theme,
}: Readonly<BarAndWindowGeometryOptions>): void {
  if (shot.scene === "brand-lockup") {
    if (shot.props.wordmark) {
      const markHeight = shot.props.logo.height ?? Math.round(height * 0.167);
      TextLayout.measureTextWidth({
        text: shot.props.wordmark,
        fontSize: markHeight * 0.72,
        role: theme.semantic.text.stage.wordmark,
        defaultLineHeight: 1,
        classicScale: 1.05,
      });
    }
    return;
  }
  if (shot.scene === "bar-comparison") {
    _checkBarComparisonGeometry({ shot, bounds, theme });
    return;
  }
  _checkTiltedWindowGeometry({ shot, width, height, theme });
}

/** Preflight validators for themed stage scene copy and box geometry. */
export const StageSceneGeometryValidation = {
  /** Checks themed heading text fit inside the shared scene header width. */
  checkHeading: _checkThemedHeadingGeometry,
  /** Checks themed graph or flowchart node labels, details, and edge pills. */
  checkGraph: _checkThemedGraphGeometry,
  /** Checks themed media scene headings, subtitles, and callout pills. */
  checkMedia: _checkThemedMediaGeometry,
  /** Checks themed bar-comparison, brand-lockup, and tilted-window geometry. */
  checkBarAndWindow: _checkThemedBarAndWindowGeometry,
};
