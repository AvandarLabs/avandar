import { TextLayout, type FittedTextLines } from "../layout/TextLayout";
import type { ResolvedVideoSemantic } from "../../videoTheme/videoTheme.types";
import type { Rect } from "../layout/SceneGeometry";

type HeaderFitOptions = Readonly<{
  width: number;
  text: ResolvedVideoSemantic["text"];
}>;

/** A callout pill's width, height and fitted label. */
type CalloutPillFit = {
  labelWidth: number;
  labelHeight: number;
  label: FittedTextLines;
};

function _getBounds({
  width,
  height,
  hasHeading,
}: Readonly<{ width: number; height: number; hasHeading: boolean }>): Rect {
  const top = hasHeading ? 92 : 24;
  return { x: 24, y: top, width: width - 48, height: height - top - 24 };
}

function _fitTitle({
  title,
  width,
  text,
}: HeaderFitOptions & Readonly<{ title: string }>): FittedTextLines {
  return TextLayout.fitTextLines({
    lines: [title],
    width: width * 0.57,
    height: 54,
    requested: 36,
    minimum: 28,
    role: text.stage.cardTitle,
  });
}

function _fitKicker({
  kicker,
  width,
  text,
}: HeaderFitOptions & Readonly<{ kicker: string }>): FittedTextLines {
  return TextLayout.fitTextLines({
    lines: [kicker],
    width: width * 0.38,
    height: 54,
    requested: 24,
    minimum: 18,
    role: text.stage.cardTitle,
  });
}

function _fitCalloutPill({
  label,
  boundsWidth,
  text,
}: Readonly<{
  label: string;
  boundsWidth: number;
  text: ResolvedVideoSemantic["text"];
}>): CalloutPillFit {
  const caption = text.stage.caption;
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
  const fitted = TextLayout.fitTextLines({
    lines: [label],
    width: labelWidth - 32,
    height: 72,
    requested: 22,
    minimum: 18,
    role: caption,
    defaultLineHeight: captionLineHeight,
  });
  const labelHeight = fitted.layout
    ? Math.ceil(fitted.layout.height + 20)
    : fitted.lines.length * fitted.fontSize * captionLineHeight + 20;
  return { labelWidth, labelHeight, label: fitted };
}

/**
 * Media scene geometry: the media bounds, the header's title and kicker, and
 * a callout pill. `useMediaSceneState` and `MediaCallout` draw with them, and
 * `evaluateMediaShot` runs the same fits as the media checks.
 */
export const MediaLayout = {
  /** The media frame inside the canvas, lower when a header is drawn. */
  getBounds: _getBounds,
  /** Fits the header title into the upper header width. */
  fitTitle: _fitTitle,
  /** Fits the header kicker into the upper kicker width. */
  fitKicker: _fitKicker,
  /** Sizes a callout pill to its label and fits the label inside it. */
  fitCalloutPill: _fitCalloutPill,
};
