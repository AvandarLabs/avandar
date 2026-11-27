import { TextLayout } from "../../scenes/layout/TextLayout";
import {
  runStageGeometryCheck,
  type StageBodyCheckOptions,
} from "./stageSceneCheckHelpers";
import type { FilmTextFitIssue } from "./filmTextFit.types";

function _checkMediaCalloutPill(
  options: Readonly<{
    label: string;
    boundsWidth: number;
    theme: StageBodyCheckOptions["theme"];
  }>,
): void {
  const { caption } = options.theme.semantic.text.stage;
  const captionLineHeight = caption.lineHeight ?? 1;
  const rawWidth =
    TextLayout.measureTextWidth({
      text: options.label,
      fontSize: 22,
      role: caption,
      defaultLineHeight: captionLineHeight,
    }) + 32;
  const labelWidth = Math.min(
    options.boundsWidth - 32,
    Math.max(160, Math.min(460, rawWidth)),
  );
  TextLayout.fitTextLines({
    lines: [options.label],
    width: labelWidth - 32,
    height: 72,
    requested: 22,
    minimum: 18,
    role: caption,
    defaultLineHeight: captionLineHeight,
  });
}

function _evaluateMediaTitle(
  options: Readonly<StageBodyCheckOptions>,
): FilmTextFitIssue[] {
  const { plan, shot, shotIndex, theme, item, scopePath } = options;
  if (shot.scene !== "media" || !shot.props.title) {
    return [];
  }
  const { cardTitle } = theme.semantic.text.stage;
  const titleText = shot.props.title;
  return runStageGeometryCheck({
    check: () => {
      TextLayout.fitTextLines({
        lines: [titleText],
        width: plan.width * 0.57,
        height: 54,
        requested: 36,
        minimum: 28,
        role: cardTitle,
      });
    },
    spec: {
      item,
      scopePath,
      slotId: "media.title",
      fieldPath: ["shots", shotIndex, "props", "title"],
      tokenPath: "text.stage.cardTitle",
      role: cardTitle,
      offendingText: titleText,
    },
  });
}

function _evaluateMediaKicker(
  options: Readonly<StageBodyCheckOptions>,
): FilmTextFitIssue[] {
  const { plan, shot, shotIndex, theme, item, scopePath } = options;
  if (shot.scene !== "media" || !shot.props.kicker) {
    return [];
  }
  const { cardTitle } = theme.semantic.text.stage;
  const kickerText = shot.props.kicker;
  return runStageGeometryCheck({
    check: () => {
      TextLayout.fitTextLines({
        lines: [kickerText],
        width: plan.width * 0.38,
        height: 54,
        requested: 24,
        minimum: 18,
        role: cardTitle,
      });
    },
    spec: {
      item,
      scopePath,
      slotId: "media.kicker",
      fieldPath: ["shots", shotIndex, "props", "kicker"],
      tokenPath: "text.stage.cardTitle",
      role: cardTitle,
      offendingText: kickerText,
    },
  });
}

function _evaluateMediaCallouts(
  options: Readonly<StageBodyCheckOptions>,
): FilmTextFitIssue[] {
  const { plan, shot, shotIndex, theme, item, scopePath } = options;
  if (shot.scene !== "media") {
    return [];
  }
  const { caption } = theme.semantic.text.stage;
  return (shot.props.callouts ?? []).flatMap((callout, calloutIndex) => {
    return runStageGeometryCheck({
      check: () => {
        _checkMediaCalloutPill({
          label: callout.label,
          boundsWidth: plan.width - 48,
          theme,
        });
      },
      spec: {
        item,
        scopePath,
        slotId: `media.callout.${callout.id}`,
        fieldPath: [
          "shots",
          shotIndex,
          "props",
          "callouts",
          calloutIndex,
          "label",
        ],
        tokenPath: "text.stage.caption",
        role: caption,
        offendingText: callout.label,
      },
    });
  });
}

/**
 * Checks media title, kicker, and each callout pill under its actual stage
 * role, reporting per-field and per-callout diagnostics.
 */
export function evaluateMediaShot(
  options: Readonly<StageBodyCheckOptions>,
): FilmTextFitIssue[] {
  return [
    ..._evaluateMediaTitle(options),
    ..._evaluateMediaKicker(options),
    ..._evaluateMediaCallouts(options),
  ];
}
