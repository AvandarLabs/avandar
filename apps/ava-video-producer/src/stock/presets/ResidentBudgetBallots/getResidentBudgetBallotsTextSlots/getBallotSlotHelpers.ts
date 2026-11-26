import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import {
  getStockSlotLineBounds,
  type StockSlotLineBox,
} from "../../../primitives/getStockSlotLineBounds";
import { getStockLabelSlot } from "../../../primitives/stockTextSlots";
import {
  BALLOT_UNIT_HALF_STROKE,
  getSvgMiterOutset,
  RESIDENT_BALLOTS_ITEM,
  type BallotFramePose,
  type BallotSlotDiagnostic,
  type BallotThemeMetrics,
} from "../ResidentBudgetBallotsTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type {
  StockBoundsEdges,
  StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";

/** Seed fields for one wrapped Resident Budget Ballots label slot. */
export type BallotBaseSlotSeed = {
  fieldPath: ReadonlyArray<string | number>;
  text: string;
  x: number;
  y: number;
  width: number;
  fontSize: FitTextSize;
  maxLines: number;
};

/** Creates a normalized wrapped slot with optional geometry diagnostics. */
export function createBallotBaseSlot(
  seed: Readonly<BallotBaseSlotSeed>,
  theme: ResolvedVideoTheme,
  diagnostic: BallotSlotDiagnostic | undefined,
): WrappedTextSlot {
  const base = getStockLabelSlot(
    theme,
    RESIDENT_BALLOTS_ITEM,
    seed.fieldPath,
    seed.text,
    seed.x,
    seed.y,
    seed.width,
    seed.fontSize,
    seed.maxLines,
  );
  return {
    ...base,
    ...(diagnostic ?? {}),
  };
}

/** Measures per-line stroked bands for a wrapped ballot label slot. */
export function getBallotSlotLineBands(
  slot: WrappedTextSlot,
): StockSlotLineBox[] {
  return getStockSlotLineBounds(slot);
}

/** Returns the horizontal rounded-corner inset for a ballot paper slot. */
export function getBallotPaperInset(
  slot: WrappedTextSlot,
  box: Readonly<{ width: number; height: number; radius: number; top: number }>,
): number {
  return getRoundedRectInsetFromTextSlot({
    slot,
    width: box.width,
    height: box.height,
    radius: box.radius,
    stroke: BALLOT_UNIT_HALF_STROKE,
    top: box.top,
  });
}

/** Converts a rectangle into four directional edges for obstacle clearance. */
export function ballotRectangleToEdges(
  rectangle: Readonly<StockTextRectangle>,
): StockBoundsEdges {
  return {
    left: rectangle.x,
    top: rectangle.y,
    right: rectangle.x + rectangle.width,
    bottom: rectangle.y + rectangle.height,
  };
}

/** Returns exact stroked bounds for `ProjectSymbol` (bench, books, garden). */
export function getProjectSymbolObstacle(
  symbol: "bench" | "books" | "garden",
  x: number,
  y: number,
  halfStroke: number,
): StockObstacleBox {
  if (symbol === "bench") {
    return {
      xMin: x - 22,
      xMax: x + 22,
      yMin: y - 15 - halfStroke,
      yMax: y + 16,
    };
  }
  if (symbol === "books") {
    const tiltMiter = getSvgMiterOutset({
      inX: 10,
      inY: -3,
      outX: 7,
      outY: 26,
      halfStroke,
    });
    return {
      xMin: x - 20 - halfStroke,
      xMax: x + 27 + tiltMiter,
      yMin: y - 18 - halfStroke,
      yMax: y + 16 + tiltMiter,
    };
  }
  const leafMiter = getSvgMiterOutset({
    inX: 9,
    inY: -15,
    outX: 16,
    outY: 0,
    halfStroke,
  });
  return {
    xMin: x - 20,
    xMax: x + 25 + halfStroke,
    yMin: y - 15 - leafMiter,
    yMax: y + 18 + halfStroke,
  };
}

/** Returns stroked obstacle boxes for `BallotBox` while `boxOpacity > 0`. */
export function getBallotBoxObstacles(
  pose: Readonly<BallotFramePose>,
  metrics: Readonly<BallotThemeMetrics>,
): StockObstacleBox[] {
  if (pose.boxOpacity <= 0) {
    return [];
  }
  const lidMiter = getSvgMiterOutset({
    inX: 120,
    inY: -pose.boxLift,
    outX: 0,
    outY: 14,
    halfStroke: BALLOT_UNIT_HALF_STROKE,
  });
  return [
    {
      xMin: 420 - BALLOT_UNIT_HALF_STROKE,
      xMax: 540 + BALLOT_UNIT_HALF_STROKE,
      yMin: 250 - BALLOT_UNIT_HALF_STROKE,
      yMax: 314 + BALLOT_UNIT_HALF_STROKE,
    },
    {
      xMin: 420 - lidMiter,
      xMax: 540 + lidMiter,
      yMin: 250 - pose.boxLift - lidMiter,
      yMax: 264 + lidMiter,
    },
    {
      xMin: 440 - metrics.heavyHalf,
      xMax: 520 + metrics.heavyHalf,
      yMin: 257 - (pose.boxLift * 5) / 6 - metrics.heavyHalf,
      yMax: 257 - pose.boxLift / 6 + metrics.heavyHalf,
    },
  ];
}

/** Returns resident `PersonGlyph` and `PrivacyScreen` obstacles at one pose. */
export function getBallotResidentObstacles(
  pose: Readonly<BallotFramePose>,
  metrics: Readonly<BallotThemeMetrics>,
): StockObstacleBox[] {
  const { personHalf } = metrics;
  const scale = 28 / 48;
  return pose.papers.flatMap((paper) => {
    const personX = paper.sourceX - 10;
    const personBox: StockObstacleBox = {
      xMin: personX - 10 * scale - personHalf,
      xMax: personX + 10 * scale + personHalf,
      yMin: 136 - 21 * scale - personHalf,
      yMax: 136 + 25 * scale + personHalf,
    };
    const screenBox: StockObstacleBox[] = paper.hasPrivacyScreen
      ? [
          {
            xMin: paper.sourceX - 2 - BALLOT_UNIT_HALF_STROKE,
            xMax: paper.sourceX + 40 + BALLOT_UNIT_HALF_STROKE,
            yMin: 118 - BALLOT_UNIT_HALF_STROKE,
            yMax: 164 + BALLOT_UNIT_HALF_STROKE,
          },
        ]
      : [];
    return [personBox, ...screenBox];
  });
}
