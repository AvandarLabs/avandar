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

/** Stock preset identity for Cell Normalization slots. */
export const CELL_NORMALIZATION_ITEM = "cell-normalization";
/** Half of the default 1 px stroke on row frames and edit brackets. */
export const CELL_UNIT_HALF_STROKE = 0.5;
/** Extra letter spacing in px before a changed value starts replacing. */
export const CELL_BEFORE_SPACING = 1;
const CELL_ROW_CORNER = 3;

/** Scaled rail stroke half and row corner radius for cleanup geometry. */
export type CellThemeMetrics = {
  railHalf: number;
  rowRadius: number;
};

type CellSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

type CellDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
  motionNeighbor?: TextSlotIdentity;
};

/** Substitutes visible whitespace markers when `showWhitespace` is enabled. */
export function buildCellLiteralPresentation(
  value: string,
  showWhitespace: boolean,
): string {
  return showWhitespace
    ? value.replace(/[ \t\n\r]/g, (character) => {
        return (
          { " ": "·", "\t": "⇥", "\n": "↵", "\r": "␍" }[character] ?? character
        );
      })
    : value;
}

/** Returns scaled rail half-stroke and row corner radius from the theme. */
export function getCellThemeMetrics(
  theme: ResolvedVideoTheme,
): CellThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  return {
    railHalf: scales.stroke(theme.semantic.stroke.hairline) / 2,
    rowRadius: scales.corner(CELL_ROW_CORNER),
  };
}

/** Creates a non-text neighbor identity for Cell Normalization diagnostics. */
export function createCellNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: CELL_NORMALIZATION_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Returns rough-box, rough-shape, or travel diagnostics for one slot. */
export function getCellSlotDiagnostic({
  theme,
  boxNeighbor,
  shapeNeighbor,
  motionNeighbor,
}: Readonly<CellDiagnosticOptions>): CellSlotDiagnostic | undefined {
  if (boxNeighbor && theme.semantic.sketch.box.roughness > 0) {
    return {
      unsupportedGeometry: "rough-box",
      unsupportedNeighbors: [boxNeighbor],
    };
  }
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

/** Builds the native `text.graphic.value` role with explicit pixel tracking. */
export function getCellNativeValueRole(
  theme: ResolvedVideoTheme,
  extraTrackingPx: number,
): ResolvedTypeStyle {
  const valueRole = theme.semantic.text.graphic.value;
  return {
    ...valueRole,
    fontStyle: undefined,
    letterSpacing:
      extraTrackingPx === 0 ? undefined : extraTrackingPx / valueRole.fontSize,
    textTransform: undefined,
    fontVariantNumeric: undefined,
    strokeWidth: undefined,
    alpha: 1,
  };
}

/** Measures non-empty 2D line bands for both single-line and wrapped slots. */
export function getCellSlotVerticalBands(
  slot: TextSlot,
): Array<{ xMin: number; xMax: number; yMin: number; yMax: number }> {
  if (slot.policy === "single-line") {
    const paint = getStockTextPaint(slot);
    return paint ? [paint] : [];
  }
  return getStockSlotLineBounds(slot);
}
