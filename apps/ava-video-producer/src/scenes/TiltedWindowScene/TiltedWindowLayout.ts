import { TextLayout, type FittedTextLines } from "../layout/TextLayout";
import { HEADLINE_BOX } from "./windowTilt";
import type { ResolvedVideoSemantic } from "../../videoTheme/videoTheme.types";

function _fitHeadline({
  lines,
  width,
  height,
  text,
}: Readonly<{
  lines: string[];
  width: number;
  height: number;
  text: ResolvedVideoSemantic["text"];
}>): FittedTextLines {
  return TextLayout.fitTextLines({
    lines,
    width: width * HEADLINE_BOX.width,
    height: height * 0.3,
    requested: Math.round(height * 0.066),
    minimum: 32,
    role: text.stage.windowHeadline,
  });
}

/**
 * Tilted window text fits. `WindowHeadlines` draws with them, and
 * `evaluateBarOrWindowShot` runs them as the headline checks, so a headline
 * cannot be drawn one way and checked another.
 */
export const TiltedWindowLayout = {
  /** Fits one headline into the column beside the window. */
  fitHeadline: _fitHeadline,
};
