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

/** Stock preset identity for Convoy Route Detour text slots. */
export const CONVOY_ITEM = "convoy-route-detour";

/** Half of the literal 1 px SVG stroke used on the depot silhouette. */
export const CONVOY_UNIT_HALF_STROKE = 0.5;

/** Scaled stroke halves resolved from the active video theme. */
export type ConvoyThemeMetrics = {
  defaultHalf: number;
  emphasisHalf: number;
  heavyHalf: number;
  detourMaxHalf: number;
  obstructionXHalf: number;
  personStrokeHalf: number;
};

/** Vehicle, route visibility, and gate reveal state at one loop frame. */
export type ConvoyFramePose = {
  frame: number;
  vehicleX: number;
  vehicleY: number;
  heading: number;
  gateReveal: number;
  routeVisible: readonly boolean[];
  detourHalf: number;
};

type ConvoySlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

/** Returns scaled stroke halves for roads, obstruction, gate, and vehicle. */
export function getConvoyThemeMetrics(
  theme: ResolvedVideoTheme,
): ConvoyThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  return {
    defaultHalf: scales.stroke(theme.semantic.stroke.default) / 2,
    emphasisHalf: scales.stroke(theme.semantic.stroke.emphasis) / 2,
    heavyHalf: scales.stroke(theme.semantic.stroke.heavy) / 2,
    detourMaxHalf: scales.stroke(5) / 2,
    obstructionXHalf: scales.stroke(5) / 2,
    personStrokeHalf: scales.stroke(2.5) / 2,
  };
}

/** Creates a non-text neighbor identity for convoy geometry diagnostics. */
export function createConvoyNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: CONVOY_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Builds the native `text.graphic.value` role without unused style props. */
export function getConvoyNativeValueRole(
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

/** Measures non-empty 2D line bands for wrapped and single-line slots. */
export function getConvoySlotBands(slot: TextSlot): StockSlotLineBox[] {
  if (slot.policy === "single-line") {
    const paint = getStockTextPaint(slot);
    return paint ? [paint] : [];
  }
  return getStockSlotLineBounds(slot);
}

/** Returns rough-shape or uncertified travel/reveal motion diagnostics. */
export function getConvoySlotDiagnostic(
  theme: ResolvedVideoTheme,
): ConvoySlotDiagnostic | undefined {
  if (theme.semantic.sketch.shape.roughness > 0) {
    return {
      unsupportedGeometry: "rough-shape",
      unsupportedNeighbors: [
        createConvoyNeighbor("convoy.map", "sketch.shape"),
      ],
    };
  }
  return getUncertifiedMotionEasingFromTheme({
    theme,
    kinds: ["travel", "reveal"],
    neighbors: [createConvoyNeighbor("convoy.journey", "motion.travel.easing")],
  });
}
