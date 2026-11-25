import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getStockSlotLineBounds } from "../../primitives/getStockSlotLineBounds";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import { getStockTextPaint } from "../../primitives/stockTextSlots";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextSlot,
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./TermLimitedRevenueShare.schema";

/** Stock preset identity for Term Limited Revenue Share text slots. */
export const REVENUE_SHARE_ITEM = "term-limited-revenue-share";
/** Half of the literal 1 px stroke on strip frames, ruler, and turn arc. */
export const REVENUE_UNIT_HALF_STROKE = 0.5;
/** Width of each period receipt strip in authored viewBox coordinates. */
export const REVENUE_STRIP_WIDTH = 340;
/** Radius of the amount color indicator dots beneath each period strip. */
export const REVENUE_DOT_RADIUS = 4;

/** Scaled stroke half-widths for the term handle and closing outlet bar. */
export type RevenueThemeMetrics = {
  heavyHalf: number;
  outletHalf: number;
};

/** Axis-aligned 2D rectangle used for line-band and shape-clearance checks. */
export type RevenueBox = {
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
};

/** Physical origin coordinates for one period or the term handle. */
export type RevenueOrigin = {
  x: number;
  y: number;
};

type RevenueEdges = {
  left: number;
  top: number;
  right: number;
  bottom: number;
};

type RevenueDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
  motionNeighbor?: TextSlotIdentity;
};

type RevenueSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

const ARC_SAMPLES = Array.from({ length: 17 }, (_unused, index) => {
  return index / 16;
});
const ROTATION_SAMPLES = Array.from({ length: 19 }, (_unused, index) => {
  return (index * Math.PI) / 36;
});
const OUTLET_HEIGHT_SAMPLES = [0, 7, 14, 21, 28] as const;

/** Returns the authored translation origin for one period strip group. */
export function getRevenuePeriodOrigin(
  arrangementLayout: Input["arrangementLayout"],
  index: number,
): RevenueOrigin {
  return {
    x: arrangementLayout === "stacked" ? 80 : 80 + index * 460,
    y: arrangementLayout === "stacked" ? 155 + index * 145 : 195,
  };
}

/** Returns the authored origin of the rotating term handle and outlet bar. */
export function getRevenueTermOrigin(
  arrangementLayout: Input["arrangementLayout"],
): RevenueOrigin {
  return {
    x: arrangementLayout === "stacked" ? 590 : 460,
    y: arrangementLayout === "stacked" ? 240 : 355,
  };
}

/** Computes exact minor-unit operating, distribution, and retained amounts. */
export function getRevenuePeriodAmounts(
  period: Readonly<Input["periods"][number]>,
  rateBasisPoints: number,
): { distribution: number; retained: number; amounts: number[] } {
  const distribution = period.distributionActive
    ? (period.receiptsMinor * rateBasisPoints) / 10000
    : 0;
  const retained =
    period.receiptsMinor - period.operatingOutflowMinor - distribution;
  return {
    distribution,
    retained,
    amounts: [period.operatingOutflowMinor, distribution, retained],
  };
}

/** Formats one minor-unit amount string matching `RevenueAmount` display. */
export function buildRevenueAmountLabel(
  amount: number,
  minorUnitsPerUnit: Input["money"]["minorUnitsPerUnit"],
): string {
  return (amount / minorUnitsPerUnit).toFixed(
    minorUnitsPerUnit === 100 ? 2 : 0,
  );
}

/** Returns scaled stroke half-widths for term-turn and outlet graphics. */
export function getRevenueThemeMetrics(
  theme: ResolvedVideoTheme,
): RevenueThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  return {
    heavyHalf: scales.stroke(theme.semantic.stroke.heavy) / 2,
    outletHalf: scales.stroke(5) / 2,
  };
}

/** Measures non-empty 2D line bands for single-line and wrapped slots. */
export function getRevenueLineBands(slot: TextSlot): RevenueBox[] {
  if (slot.policy === "single-line") {
    const paint = getStockTextPaint(slot);
    return paint ? [paint] : [];
  }
  return getStockSlotLineBounds(slot);
}

/** Returns whether two open 1D coordinate intervals overlap. */
export function doRevenueIntervalsOverlap(
  firstMin: number,
  firstMax: number,
  secondMin: number,
  secondMax: number,
): boolean {
  return firstMin < secondMax && secondMin < firstMax;
}

/** Creates a non-text neighbor identity for revenue-share diagnostics. */
export function createRevenueNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: REVENUE_SHARE_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Clamps a rectangle from four explicit edges with a 0.01 px minimum span. */
export function createRevenueBounds(
  edges: Readonly<RevenueEdges>,
): StockTextRectangle {
  return {
    x: edges.left,
    y: edges.top,
    width: Math.max(0.01, edges.right - edges.left),
    height: Math.max(0.01, edges.bottom - edges.top),
  };
}

/** Returns rough-box, rough-shape, or uncertified travel easing diagnostics. */
export function getRevenueSlotDiagnostic(
  options: Readonly<RevenueDiagnosticOptions>,
): RevenueSlotDiagnostic | undefined {
  const { theme, boxNeighbor, shapeNeighbor, motionNeighbor } = options;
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

function _getArcSampleBoxes(origin: Readonly<RevenueOrigin>): RevenueBox[] {
  return ROTATION_SAMPLES.flatMap((angle) => {
    const cosine = Math.cos(angle);
    const sine = Math.sin(angle);
    const points = ARC_SAMPLES.map((step) => {
      const rest = 1 - step;
      const localX =
        rest * rest * -16 + 2 * rest * step * 24 + step * step * 24;
      const localY =
        rest * rest * -18 + 2 * rest * step * -18 + step * step * 12;
      return {
        x: origin.x + localX * cosine - localY * sine,
        y: origin.y + localX * sine + localY * cosine,
      };
    });
    return points.slice(1).map((endPoint, index) => {
      const startPoint = points[index];
      return {
        xMin: Math.min(startPoint.x, endPoint.x) - REVENUE_UNIT_HALF_STROKE,
        xMax: Math.max(startPoint.x, endPoint.x) + REVENUE_UNIT_HALF_STROKE,
        yMin: Math.min(startPoint.y, endPoint.y) - REVENUE_UNIT_HALF_STROKE,
        yMax: Math.max(startPoint.y, endPoint.y) + REVENUE_UNIT_HALF_STROKE,
      };
    });
  });
}

function _getOutletSampleBoxes(
  origin: Readonly<RevenueOrigin>,
  outletHalf: number,
): RevenueBox[] {
  return OUTLET_HEIGHT_SAMPLES.map((height) => {
    const length = Math.hypot(30, height);
    const normalX = (outletHalf * height) / length;
    const normalY = (outletHalf * 30) / length;
    return {
      xMin: origin.x - 15 - normalX,
      xMax: origin.x + 15 + normalX,
      yMin: origin.y + 32 - height - normalY,
      yMax: origin.y + 32 + normalY,
    };
  });
}

/**
 * Returns 2D stroked bounding boxes for the rotating term handle cross, arc,
 * and closing outlet line across `turning in [0, 1]`.
 */
export function getRevenueTermShapeBoxes(
  origin: Readonly<RevenueOrigin>,
  metrics: Readonly<RevenueThemeMetrics>,
): RevenueBox[] {
  const crossExtent = Math.hypot(18, metrics.heavyHalf);
  const crossBox: RevenueBox = {
    xMin: origin.x - crossExtent,
    xMax: origin.x + crossExtent,
    yMin: origin.y - crossExtent,
    yMax: origin.y + crossExtent,
  };
  return [
    crossBox,
    ..._getArcSampleBoxes(origin),
    ..._getOutletSampleBoxes(origin, metrics.outletHalf),
  ];
}
