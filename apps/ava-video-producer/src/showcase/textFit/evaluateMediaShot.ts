import { MediaLayout } from "../../scenes/MediaScene/MediaLayout";
import {
  runStageGeometryCheck,
  type StageBodyCheckOptions,
} from "./stageSceneCheckHelpers";
import type { FilmTextFitIssue } from "./filmTextFit.types";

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
      MediaLayout.fitTitle({
        title: titleText,
        width: plan.width,
        text: theme.semantic.text,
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
      MediaLayout.fitKicker({
        kicker: kickerText,
        width: plan.width,
        text: theme.semantic.text,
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
  const { plan, shot, shotIndex, sceneHeight, theme, item, scopePath } =
    options;
  if (shot.scene !== "media") {
    return [];
  }
  const { caption } = theme.semantic.text.stage;
  const mediaBounds = MediaLayout.getBounds({
    width: plan.width,
    height: sceneHeight,
    hasHeading: Boolean(shot.props.title || shot.props.kicker),
  });
  return (shot.props.callouts ?? []).flatMap((callout, calloutIndex) => {
    return runStageGeometryCheck({
      check: () => {
        MediaLayout.fitCalloutPill({
          label: callout.label,
          boundsWidth: mediaBounds.width,
          text: theme.semantic.text,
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
