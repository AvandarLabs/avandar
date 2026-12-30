import {
  fitClassicStageTextLines,
  getClassicStageTextUnits,
  wrapClassicStageText,
} from "./classicStageTextHelpers";
import {
  getClassicStockWidthFromText,
  wrapClassicStockText,
  wrapClassicStockTextWithoutLineLimit,
} from "./classicStockTextHelpers";
import { getClassicWidthFromText } from "./getClassicWidthFromText";

/** Frozen classic measurement policies for legacy stock and stage layouts. */
export const ClassicTextMetrics = {
  /** Bounds Arial or Courier advances with per-code-point pixel rounding. */
  width: getClassicWidthFromText,
  /** Wraps stock labels with the classic size steps and grapheme floors. */
  wrapStockText: wrapClassicStockText,
  /** Bounds stock labels using their frozen whole-grapheme floors. */
  stockWidth: getClassicStockWidthFromText,
  /** Returns complete stock lines for numeric overflow diagnostics. */
  wrapStockTextWithoutLineLimit: wrapClassicStockTextWithoutLineLimit,
  /** Estimates stage text width using the separate classic stage policy. */
  stageTextUnits: getClassicStageTextUnits,
  /** Wraps stage words using classic estimated units. */
  wrapStageText: wrapClassicStageText,
  /** Fits stage lines at one-pixel steps with classic line height. */
  fitStageTextLines: fitClassicStageTextLines,
};
