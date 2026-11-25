import { getTextBoundsFromRun } from "../../../textMetrics/getTextBoundsFromRun";
import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getStockTextLayoutFromSlot } from "../../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getStockSlotLineBounds } from "../../primitives/getStockSlotLineBounds";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import { getStockTextPaint } from "../../primitives/stockTextSlots";
import { SpliceModuleShared } from "./SpliceModule/SpliceModuleShared/SpliceModuleShared";
import type {
  ResolvedTypeStyle,
  ResolvedVideoTheme,
} from "../../../videoTheme/videoTheme.types";
import type {
  TextSlot,
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";

/** Stock preset identity for Pipeline Step Splice slots. */
export const SPLICE_ITEM = "pipeline-step-splice";
/** Half of the default 1 px stroke on the preview panel and divider. */
export const SPLICE_UNIT_HALF_STROKE = 0.5;
/** Width of every pipeline step module card. */
export const SPLICE_STEP_WIDTH = 140;
/** Height of every pipeline step module card. */
export const SPLICE_STEP_HEIGHT = 110;
/** Starting y coordinate of the parked inserted step card. */
export const SPLICE_INSERT_START_Y = 154;
/** Settled y coordinate of the pipeline step row. */
export const SPLICE_ROW_Y = 290;
/** The cue the original steps start to separate on. */
export const SEPARATE_CUE = 38;
/** Frames the original steps take to open the gap. */
export const SEPARATE_FRAMES = 30;
const SPLICE_PANEL_CORNER = 5;

/** Scaled stroke halves and corner radii for pipeline splice geometry. */
export type SpliceThemeMetrics = {
  defaultHalf: number;
  hairlineHalf: number;
  emphasisHalf: number;
  stepRadius: number;
  panelRadius: number;
};

type SpliceSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

type SpliceDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
  motionKind?: "travel" | "entrance";
  motionNeighbor?: TextSlotIdentity;
};

/** Returns scaled stroke halves and corner radii from the resolved theme. */
export function getSpliceThemeMetrics(
  theme: ResolvedVideoTheme,
): SpliceThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  return {
    defaultHalf: scales.stroke(theme.semantic.stroke.default) / 2,
    hairlineHalf: scales.stroke(theme.semantic.stroke.hairline) / 2,
    emphasisHalf: scales.stroke(theme.semantic.stroke.emphasis) / 2,
    stepRadius: scales.corner(SpliceModuleShared.STEP_CORNER),
    panelRadius: scales.corner(SPLICE_PANEL_CORNER),
  };
}

/** Creates a non-text neighbor identity for splice diagnostics. */
export function createSpliceNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: SPLICE_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Returns rough-box, rough-shape, or motion diagnostics for one slot. */
export function getSpliceSlotDiagnostic({
  theme,
  boxNeighbor,
  shapeNeighbor,
  motionKind,
  motionNeighbor,
}: Readonly<SpliceDiagnosticOptions>): SpliceSlotDiagnostic | undefined {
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
  if (!motionKind || !motionNeighbor) {
    return undefined;
  }
  return getUncertifiedMotionEasingFromTheme({
    theme,
    kinds: [motionKind],
    neighbors: [motionNeighbor],
  });
}

/** Builds the native `text.graphic.value` role without unused style props. */
export function getSpliceNativeValueRole(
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

/** Measures non-empty 2D line bands for single-line and wrapped slots. */
export function getSpliceVerticalBands(
  slot: TextSlot,
): Array<{ xMin: number; xMax: number; yMin: number; yMax: number }> {
  if (slot.policy === "single-line") {
    const paint = getStockTextPaint(slot);
    return paint ? [paint] : [];
  }
  if (!slot.anchor || slot.anchor === "start") {
    return getStockSlotLineBounds(slot);
  }
  const measured = getStockTextLayoutFromSlot({
    ...slot,
    availableBounds: undefined,
    unsupportedGeometry: undefined,
    unsupportedNeighbors: undefined,
  });
  if (
    !measured.ok ||
    measured.value.profile === "classic" ||
    measured.value.layout.lines.length === 0
  ) {
    return [];
  }
  const firstBaseline = measured.value.layout.lines[0].baseline;
  const textStroke = (slot.role.strokeWidth ?? 0) / 2;
  return measured.value.layout.lines
    .filter((line) => {
      return line.run.graphemes.length > 0;
    })
    .map((line) => {
      const bounds = getTextBoundsFromRun({
        run: line.run,
        anchor: slot.anchor ?? "start",
        baseline: slot.y + line.baseline - firstBaseline,
      });
      return {
        xMin: slot.x + bounds.xMin - textStroke,
        xMax: slot.x + bounds.xMax + textStroke,
        yMin: bounds.yMin - textStroke,
        yMax: bounds.yMax + textStroke,
      };
    });
}
