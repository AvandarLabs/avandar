import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getStockSlotLineBounds } from "../../primitives/getStockSlotLineBounds";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import { getStockTextPaint } from "../../primitives/stockTextSlots";
import type {
  ResolvedTypeStyle,
  ResolvedVideoTheme,
} from "../../../videoTheme/videoTheme.types";
import type {
  TextSlot,
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";

/** Stock preset identity for Chart Focus Edit slots. */
export const CHART_FOCUS_ITEM = "chart-focus-edit";
/** Half of the default 1 px stroke on minor grid and before-guide lines. */
export const CHART_UNIT_HALF_STROKE = 0.5;
/** Left plot axis x coordinate. */
export const CHART_PLOT_LEFT = 344;
/** Right plot axis x coordinate. */
export const CHART_PLOT_RIGHT = 744;
/** Top plot axis y coordinate. */
export const CHART_PLOT_TOP = 146;
/** Bottom plot axis y coordinate. */
export const CHART_PLOT_BOTTOM = 534;
/** First category bar top y coordinate. */
export const CHART_ROW_START_Y = 174;
/** Vertical spacing between adjacent category bars. */
export const CHART_ROW_STEP_Y = 72;
/** Height of every quantitative category bar. */
export const CHART_BAR_HEIGHT = 20;
/** Starting x pose of category labels before direct-label travel. */
export const CHART_LABEL_START_X = 20;
/** Settled x pose of category labels after direct-label travel. */
export const CHART_LABEL_END_X = 156;

/** Scaled axis hairline half-stroke read from the resolved theme. */
export type ChartFocusThemeMetrics = {
  hairlineHalf: number;
};

type ChartSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

type ChartDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  shapeNeighbor?: TextSlotIdentity;
  motionNeighbor?: TextSlotIdentity;
};

/** Returns scaled axis hairline half-stroke from the resolved theme. */
export function getChartFocusThemeMetrics(
  theme: ResolvedVideoTheme,
): ChartFocusThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  return {
    hairlineHalf: scales.stroke(theme.semantic.stroke.hairline) / 2,
  };
}

/** Creates a non-text neighbor identity for Chart Focus Edit diagnostics. */
export function createChartFocusNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: CHART_FOCUS_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Returns rough-shape or travel-easing diagnostics for one chart slot. */
export function getChartFocusSlotDiagnostic({
  theme,
  shapeNeighbor,
  motionNeighbor,
}: Readonly<ChartDiagnosticOptions>): ChartSlotDiagnostic | undefined {
  if (shapeNeighbor && theme.semantic.sketch.shape.roughness > 0) {
    return {
      unsupportedGeometry: "rough-shape",
      unsupportedNeighbors: [shapeNeighbor],
    };
  }
  if (!motionNeighbor) {
    return undefined;
  }
  return getUncertifiedMotionEasingFromTheme({
    theme,
    kinds: ["travel"],
    neighbors: [motionNeighbor],
  });
}

/** Builds the native `text.graphic.value` role without unused style props. */
export function getChartFocusNativeValueRole(
  theme: ResolvedVideoTheme,
): ResolvedTypeStyle {
  const valueRole = theme.semantic.text.graphic.value;
  return {
    ...valueRole,
    fontStyle: undefined,
    letterSpacing: undefined,
    textTransform: undefined,
    fontVariantNumeric: undefined,
    strokeWidth: undefined,
    alpha: 1,
  };
}

/** Measures non-empty 2D line bands for single-line and wrapped chart slots. */
export function getChartFocusVerticalBands(
  slot: TextSlot,
): Array<{ xMin: number; xMax: number; yMin: number; yMax: number }> {
  if (slot.policy === "single-line") {
    const paint = getStockTextPaint(slot);
    return paint ? [paint] : [];
  }
  return getStockSlotLineBounds(slot);
}
