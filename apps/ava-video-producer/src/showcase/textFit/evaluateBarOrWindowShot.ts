import { TextLayout } from "../../scenes/layout/TextLayout";
import { HEADLINE_BOX } from "../../scenes/TiltedWindowScene/windowTilt";
import {
  runStageGeometryCheck,
  type StageBodyCheckOptions,
} from "./stageSceneCheckHelpers";
import type { FilmTextFitIssue } from "./filmTextFit.types";

function _evaluateBarComparisonShot(
  options: Readonly<StageBodyCheckOptions>,
): FilmTextFitIssue[] {
  const { shot, shotIndex, bounds, theme, item, scopePath } = options;
  if (shot.scene !== "bar-comparison") {
    return [];
  }
  const gap = bounds.width * 0.06;
  const panelWidth =
    (bounds.width - gap * (shot.props.panels.length - 1)) /
    shot.props.panels.length;
  const { heroFigure } = theme.semantic.text.stage;
  return shot.props.panels.flatMap((panel, panelIndex) => {
    const heroText = `${TextLayout.formatMetric({
      value: panel.value,
      precision: panel.precision ?? 0,
    })}${panel.unit ?? ""}`;
    return runStageGeometryCheck({
      check: () => {
        TextLayout.fitTextLines({
          lines: [heroText],
          width: panelWidth,
          height: bounds.height * 0.3,
          requested: 150,
          minimum: 40,
          role: heroFigure,
        });
      },
      spec: {
        item,
        scopePath,
        slotId: `bar-comparison.panel.${panelIndex}`,
        fieldPath: ["shots", shotIndex, "props", "panels", panelIndex, "value"],
        tokenPath: "text.stage.heroFigure",
        role: heroFigure,
        offendingText: heroText,
      },
    });
  });
}

function _evaluateTiltedHeadlines(
  options: Readonly<StageBodyCheckOptions>,
): FilmTextFitIssue[] {
  const { plan, shot, shotIndex, sceneHeight, theme, item, scopePath } =
    options;
  if (shot.scene !== "tilted-window") {
    return [];
  }
  const role = theme.semantic.text.stage.windowHeadline;
  return (shot.props.headlines ?? []).flatMap((headline, headlineIndex) => {
    return runStageGeometryCheck({
      check: () => {
        TextLayout.fitTextLines({
          lines: headline.lines,
          width: plan.width * HEADLINE_BOX.width,
          height: sceneHeight * 0.3,
          requested: Math.round(sceneHeight * 0.066),
          minimum: 32,
          role,
        });
      },
      spec: {
        item,
        scopePath,
        slotId: `tilted-window.headline.${headlineIndex}`,
        fieldPath: [
          "shots",
          shotIndex,
          "props",
          "headlines",
          headlineIndex,
          "lines",
        ],
        tokenPath: "text.stage.windowHeadline",
        role,
        offendingText: headline.lines.join(" "),
      },
    });
  });
}

function _evaluateTiltedPairs(
  options: Readonly<StageBodyCheckOptions>,
): FilmTextFitIssue[] {
  const { shot, shotIndex, sceneHeight, theme, item, scopePath } = options;
  if (shot.scene !== "tilted-window") {
    return [];
  }
  const role = theme.semantic.text.stage.windowHeadline;
  return (shot.props.pair ?? []).flatMap((column, columnIndex) => {
    return runStageGeometryCheck({
      check: () => {
        TextLayout.getCounterRangeEnvelope({
          from: column.counter.from ?? 0,
          to: column.counter.to,
          precision: column.counter.precision ?? 1,
          unit: column.counter.unit,
          fontSize: sceneHeight * 0.1,
          role,
        });
      },
      spec: {
        item,
        scopePath,
        slotId: `tilted-window.pair.${columnIndex}`,
        fieldPath: [
          "shots",
          shotIndex,
          "props",
          "pair",
          columnIndex,
          "counter",
        ],
        tokenPath: "text.stage.windowHeadline",
        role,
      },
    });
  });
}

/**
 * Checks bar-comparison panels, brand-lockup wordmark, and tilted-window
 * headlines and counters under their exact stage roles.
 */
export function evaluateBarOrWindowShot(
  options: Readonly<StageBodyCheckOptions>,
): FilmTextFitIssue[] {
  const { shot, shotIndex, sceneHeight, theme, item, scopePath } = options;
  if (shot.scene === "brand-lockup" && shot.props.wordmark) {
    const markHeight =
      shot.props.logo.height ?? Math.round(sceneHeight * 0.167);
    const wordmarkRole = theme.semantic.text.stage.wordmark;
    const wordmarkText = shot.props.wordmark;
    return runStageGeometryCheck({
      check: () => {
        TextLayout.measureTextWidth({
          text: wordmarkText,
          fontSize: markHeight * 0.72,
          role: wordmarkRole,
          defaultLineHeight: 1,
          classicScale: 1.05,
        });
      },
      spec: {
        item,
        scopePath,
        slotId: "brand-lockup.wordmark",
        fieldPath: ["shots", shotIndex, "props", "wordmark"],
        tokenPath: "text.stage.wordmark",
        role: wordmarkRole,
        offendingText: wordmarkText,
      },
    });
  }
  return [
    ..._evaluateBarComparisonShot(options),
    ..._evaluateTiltedHeadlines(options),
    ..._evaluateTiltedPairs(options),
  ];
}
