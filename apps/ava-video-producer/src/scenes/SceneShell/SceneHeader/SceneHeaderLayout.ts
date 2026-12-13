import { TextLayout, type FittedTextLines } from "../../layout/TextLayout";
import type { ResolvedVideoSemantic } from "../../../videoTheme/videoTheme.types";

/**
 * The scene title's box and its smallest fitted size. `SceneHeaderLayout`
 * reads it on every fit, so a change here moves the drawn heading and the
 * stage text fit report's heading verdict together.
 */
export const SCENE_TITLE_FIT = {
  /** Title width, as a fraction of the canvas width. */
  widthFraction: 0.88,
  /** Title box height, in pixels. */
  height: 74,
  /** The smallest fitted scene title, in pixels. */
  minFontSize: 32,
};

function _fitTitle({
  title,
  width,
  text,
}: Readonly<{
  title: string;
  width: number;
  text: ResolvedVideoSemantic["text"];
}>): FittedTextLines {
  const heading = text.stage.sceneHeading;
  return TextLayout.fitTextLines({
    lines: [title],
    width: width * SCENE_TITLE_FIT.widthFraction,
    height: SCENE_TITLE_FIT.height,
    requested: heading.fontSize,
    minimum: SCENE_TITLE_FIT.minFontSize,
    role: heading,
    fixedTrackingPx: (heading.letterSpacing ?? 0) * heading.fontSize,
  });
}

/**
 * Fits the shared scene heading. `SceneHeader` draws the title at the size
 * it returns, and `evaluateStageShotTextFit` runs it as the heading check, so
 * the drawing and its preflight cannot disagree.
 */
export const SceneHeaderLayout = {
  /** Fits a scene title into the header box, throwing when no size fits. */
  fitTitle: _fitTitle,
};
