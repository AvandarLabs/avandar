import { assert } from "@avandar/utils";
import { BarComparisonLayout } from "../../scenes/BarComparisonScene/BarComparisonLayout";
import { BrandLockupLayout } from "../../scenes/BrandLockupScene/BrandLockupLayout";
import { getColumnRoomFromCamera } from "../../scenes/TiltedWindowScene/getColumnRoomFromCamera";
import { TiltedWindowLayout } from "../../scenes/TiltedWindowScene/TiltedWindowLayout";
import { WindowChapterLayout } from "../../scenes/TiltedWindowScene/WindowChapterLayout";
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
  const { panelWidth } = BarComparisonLayout.getPanelColumns({
    boundsWidth: bounds.width,
    panelCount: shot.props.panels.length,
  });
  const { heroFigure } = theme.semantic.text.stage;
  return shot.props.panels.flatMap((panel, panelIndex) => {
    const heroText = BarComparisonLayout.getHeroTextFromPanel(panel);
    return runStageGeometryCheck({
      check: () => {
        BarComparisonLayout.fitHero({
          heroText,
          rect: { width: panelWidth, height: bounds.height },
          text: theme.semantic.text,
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

/** How wide text may be in the column beside a shot's tilted window. */
function _getColumnRoom({
  plan,
  shot,
  sceneHeight,
  theme,
}: Readonly<
  Pick<StageBodyCheckOptions, "plan" | "sceneHeight" | "theme"> & {
    shot: Extract<StageBodyCheckOptions["shot"], { scene: "tilted-window" }>;
  }
>): number {
  return getColumnRoomFromCamera({
    camera: shot.props.camera,
    windowBox: shot.props.windowBox,
    width: plan.width,
    height: sceneHeight,
    tilt: theme.components.WindowTilt,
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
        TiltedWindowLayout.fitHeadline({
          lines: headline.lines,
          width: plan.width,
          height: sceneHeight,
          text: theme.semantic.text,
          room: _getColumnRoom({ plan, shot, sceneHeight, theme }),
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
  const { plan, shot, shotIndex, sceneHeight, theme, item, scopePath } =
    options;
  if (
    shot.scene !== "tilted-window" ||
    !TiltedWindowLayout.hasPairMetrics(shot.props)
  ) {
    return [];
  }
  const role = theme.semantic.text.stage.windowHeadline;
  return (shot.props.pair ?? []).flatMap((column, columnIndex) => {
    return runStageGeometryCheck({
      check: () => {
        assert(
          TiltedWindowLayout.fitCounter({
            counter: column.counter,
            side: columnIndex,
            width: plan.width,
            height: sceneHeight,
            text: theme.semantic.text,
          }).fits,
          "Counter cannot fit legibly in its window; shorten the range, reduce the precision or shorten the unit",
        );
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

function _evaluateTiltedChapter(
  options: Readonly<StageBodyCheckOptions>,
): FilmTextFitIssue[] {
  const { plan, shot, shotIndex, sceneHeight, theme, item, scopePath } =
    options;
  if (shot.scene !== "tilted-window" || !shot.props.chapter) {
    return [];
  }
  const { chapter } = shot.props;
  return runStageGeometryCheck({
    check: () => {
      assert(
        WindowChapterLayout.fitChapter({
          chapter,
          room: _getColumnRoom({ plan, shot, sceneHeight, theme }),
          height: sceneHeight,
          text: theme.semantic.text,
        }).fits,
        "Chapter cannot fit legibly beside the window; shorten it",
      );
    },
    spec: {
      item,
      scopePath,
      slotId: "tilted-window.chapter",
      fieldPath: ["shots", shotIndex, "props", "chapter"],
      tokenPath: "text.stage.windowHeadline",
      role: theme.semantic.text.stage.windowHeadline,
      offendingText: chapter,
    },
  });
}

/**
 * Checks bar-comparison panels, brand-lockup wordmark, and tilted-window
 * headlines, chapters and visible counters under their exact stage roles.
 */
export function evaluateBarOrWindowShot(
  options: Readonly<StageBodyCheckOptions>,
): FilmTextFitIssue[] {
  const { plan, shot, shotIndex, sceneHeight, theme, item, scopePath } =
    options;
  if (shot.scene === "brand-lockup" && shot.props.wordmark) {
    const wordmarkRole = theme.semantic.text.stage.wordmark;
    const wordmarkText = shot.props.wordmark;
    return runStageGeometryCheck({
      check: () => {
        BrandLockupLayout.getGeometry({
          logo: shot.props.logo,
          wordmark: wordmarkText,
          cta: shot.props.cta,
          width: plan.width,
          height: sceneHeight,
          text: theme.semantic.text,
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
    ..._evaluateTiltedChapter(options),
  ];
}
