import { TextLayout } from "../../../../scenes/layout/TextLayout";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { StoryboardShot } from "./storyboardValidation.types";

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

/**
 * Preflight validators for themed media scene titles, kickers, and callouts.
 */
export const StageMediaGeometryValidation = {
  /** Checks themed media title fit in the upper header width. */
  checkMediaTitle: _checkMediaTitle,
  /** Checks themed media kicker fit in the upper kicker width. */
  checkMediaKicker: _checkMediaKicker,
  /** Checks one themed media callout pill against its clamped width. */
  checkMediaCalloutPill: _checkMediaCalloutPill,
  /** Checks themed media scene headings, subtitles, and callout pills. */
  checkMedia: _checkThemedMediaGeometry,
};
