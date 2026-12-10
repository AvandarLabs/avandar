import { TextLayout, type FittedTextLines } from "../layout/TextLayout";
import type { ResolvedVideoSemantic } from "../../videoTheme/videoTheme.types";
import type { Rect } from "../layout/SceneGeometry";

/** Largest font size a `caption` typography shot uses. */
const CAPTION_FONT_SIZE = 28;
/** Smallest font size a `caption` may shrink to while fitting. */
const CAPTION_MIN_FONT_SIZE = 18;
/** Default icon height above the lines, in pixels. */
const ICON_SIZE = 160;

/** The fitted lines, the icon height they leave room for, and the size. */
type TypographyLinesFit = {
  fitted: FittedTextLines;
  iconSize: number;
  isCaption: boolean;
};

function _fitLines({
  lines,
  size,
  fontSize,
  icon,
  bounds,
  text,
}: Readonly<{
  lines: string[];
  size: "display" | "caption" | undefined;
  fontSize: number | undefined;
  icon: Readonly<{ size?: number }> | undefined;
  bounds: Readonly<Pick<Rect, "width" | "height">>;
  text: ResolvedVideoSemantic["text"];
}>): TypographyLinesFit {
  const iconSize = icon ? (icon.size ?? ICON_SIZE) : 0;
  const isCaption = size === "caption";
  const role = isCaption
    ? text.stage.sceneBody
    : { ...text.stage.sceneHeading, lineHeight: undefined };
  const fitted = TextLayout.fitTextLines({
    lines,
    width: bounds.width,
    height: bounds.height - 56 - (icon ? iconSize + 48 : 0),
    requested: isCaption ? CAPTION_FONT_SIZE : (fontSize ?? 92),
    minimum: isCaption ? CAPTION_MIN_FONT_SIZE : undefined,
    role,
  });
  return { fitted, iconSize, isCaption };
}

/**
 * Fits a typography shot's lines below its icon. `TypographyScene` draws with
 * it and `evaluateTypographyOrMetricShot` runs it as the lines check, so the
 * statement drawn is the one its preflight accepted.
 */
export const TypographyLayout = {
  /** Fits the lines into the bounds left under the icon, if any. */
  fitLines: _fitLines,
};
