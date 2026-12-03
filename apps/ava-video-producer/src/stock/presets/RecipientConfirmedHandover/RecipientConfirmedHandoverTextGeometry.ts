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
import type { StockSlotLineBox } from "../../primitives/getStockSlotLineBounds";

/** Stock preset identity for Recipient Confirmed Handover text slots. */
export const HANDOVER_ITEM = "recipient-confirmed-handover";

/** Half of the literal 1 px SVG stroke used on plain borders and cards. */
export const HANDOVER_UNIT_HALF_STROKE = 0.5;

/** Scaled stroke halves and corner radii resolved from the active theme. */
export type HandoverThemeMetrics = {
  defaultHalf: number;
  emphasisHalf: number;
  outlineHalf: number;
  armHalf: number;
  personStrokeHalf: number;
  receiptRadius: number;
};

/** Unit card coordinate and travel progress at one loop frame. */
export type HandoverUnitPose = {
  contentIndex: number;
  unitIndex: number;
  x: number;
  y: number;
  travel: number;
};

/** Recipient body, hand, units, and receipt counts at one loop frame. */
export type HandoverFramePose = {
  frame: number;
  recipientX: number;
  recipientY: number;
  handX: number;
  handY: number;
  units: readonly HandoverUnitPose[];
  receivedCounts: readonly number[];
  ackVisible: boolean;
};

type HandoverDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
  motionKinds: ReadonlyArray<"travel" | "entrance" | "reveal">;
  motionNeighbor: TextSlotIdentity;
};

type HandoverSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

/** Returns scaled stroke halves and receipt corner radius from the theme. */
export function getHandoverThemeMetrics(
  theme: ResolvedVideoTheme,
): HandoverThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  return {
    defaultHalf: scales.stroke(theme.semantic.stroke.default) / 2,
    emphasisHalf: scales.stroke(theme.semantic.stroke.emphasis) / 2,
    outlineHalf: scales.stroke(theme.semantic.stroke.outline) / 2,
    armHalf: scales.stroke(2.5) / 2,
    personStrokeHalf: scales.stroke(2.5) / 2,
    receiptRadius: scales.corner(5),
  };
}

/** Creates a non-text neighbor identity for handover geometry diagnostics. */
export function createHandoverNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: HANDOVER_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Builds the native `text.graphic.secondary` role without unused props. */
export function getHandoverNativeSecondaryRole(
  theme: ResolvedVideoTheme,
): ResolvedTypeStyle {
  const secondary = theme.semantic.text.graphic.secondary;
  return {
    ...secondary,
    fontStyle: undefined,
    letterSpacing: undefined,
    textTransform: undefined,
    fontVariantNumeric: undefined,
    strokeWidth: undefined,
    alpha: 1,
  };
}

/** Measures non-empty 2D line bands for wrapped and single-line slots. */
export function getHandoverSlotBands(slot: TextSlot): StockSlotLineBox[] {
  if (slot.policy === "single-line") {
    const paint = getStockTextPaint(slot);
    return paint ? [paint] : [];
  }
  return getStockSlotLineBounds(slot);
}

/** Returns rough-profile or uncertified motion easing diagnostics. */
export function getHandoverSlotDiagnostic(
  options: Readonly<HandoverDiagnosticOptions>,
): HandoverSlotDiagnostic | undefined {
  const { theme, boxNeighbor, shapeNeighbor, motionKinds, motionNeighbor } =
    options;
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
  return getUncertifiedMotionEasingFromTheme({
    theme,
    kinds: motionKinds,
    neighbors: [motionNeighbor],
  });
}
