import {
  getStockSlotLineBounds,
  type StockSlotLineBox,
} from "../../../primitives/getStockSlotLineBounds";
import { getStockLabelSlot } from "../../../primitives/stockTextSlots";
import {
  REFERRAL_RETURN_ITEM,
  RETURN_UNIT_HALF_STROKE,
  type ReturnSlotDiagnostic,
} from "../ReferralReturnAcknowledgementTextGeometry";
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

/** Seed fields for one wrapped Referral Return Acknowledgement slot. */
export type ReturnBaseSlotSeed = {
  fieldPath: ReadonlyArray<string | number>;
  text: string;
  envelopeTexts?: readonly string[];
  x: number;
  y: number;
  width: number;
  fontSize: FitTextSize;
  maxLines: number;
  breakLongWords: boolean;
};

/** Header bracket segment boxes for both referring and receiving arches. */
export const RETURN_BRACKET_OBSTACLES: readonly StockObstacleBox[] = [
  {
    xMin: 70 - RETURN_UNIT_HALF_STROKE,
    xMax: 70 + RETURN_UNIT_HALF_STROKE,
    yMin: 74 - RETURN_UNIT_HALF_STROKE,
    yMax: 138,
  },
  {
    xMin: 70 - RETURN_UNIT_HALF_STROKE,
    xMax: 325 + RETURN_UNIT_HALF_STROKE,
    yMin: 74 - RETURN_UNIT_HALF_STROKE,
    yMax: 74 + RETURN_UNIT_HALF_STROKE,
  },
  {
    xMin: 325 - RETURN_UNIT_HALF_STROKE,
    xMax: 325 + RETURN_UNIT_HALF_STROKE,
    yMin: 74 - RETURN_UNIT_HALF_STROKE,
    yMax: 138,
  },
  {
    xMin: 570 - RETURN_UNIT_HALF_STROKE,
    xMax: 570 + RETURN_UNIT_HALF_STROKE,
    yMin: 74 - RETURN_UNIT_HALF_STROKE,
    yMax: 138,
  },
  {
    xMin: 570 - RETURN_UNIT_HALF_STROKE,
    xMax: 890 + RETURN_UNIT_HALF_STROKE,
    yMin: 74 - RETURN_UNIT_HALF_STROKE,
    yMax: 74 + RETURN_UNIT_HALF_STROKE,
  },
  {
    xMin: 890 - RETURN_UNIT_HALF_STROKE,
    xMax: 890 + RETURN_UNIT_HALF_STROKE,
    yMin: 74 - RETURN_UNIT_HALF_STROKE,
    yMax: 138,
  },
];

/** Creates a wrapped slot with exact word-break and diagnostic settings. */
export function createReturnBaseSlot(
  seed: Readonly<ReturnBaseSlotSeed>,
  theme: ResolvedVideoTheme,
  diagnostic: ReturnSlotDiagnostic | undefined,
): WrappedTextSlot {
  const base = getStockLabelSlot(
    theme,
    REFERRAL_RETURN_ITEM,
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
    breakLongWords: seed.breakLongWords,
    ...(seed.envelopeTexts ? { envelopeTexts: seed.envelopeTexts } : {}),
    ...(diagnostic ?? {}),
  };
}

/** Measures per-line stroked bands across primary and envelope texts. */
export function getReturnSlotLineBands(
  slot: WrappedTextSlot,
): StockSlotLineBox[] {
  const texts = [...new Set([slot.text, ...(slot.envelopeTexts ?? [])])];
  return texts.flatMap((text) => {
    return getStockSlotLineBounds({
      ...slot,
      text,
      envelopeTexts: undefined,
    });
  });
}

/** Converts a rectangle into four directional edges for obstacle clearance. */
export function returnRectangleToEdges(
  rectangle: Readonly<StockTextRectangle>,
): StockBoundsEdges {
  return {
    left: rectangle.x,
    top: rectangle.y,
    right: rectangle.x + rectangle.width,
    bottom: rectangle.y + rectangle.height,
  };
}

/** Returns the exact stroked bounding box of a size-32 `PersonGlyph`. */
export function getReturnPersonObstacle(
  x: number,
  y: number,
  isWalking: boolean,
  personHalf: number,
): StockObstacleBox {
  const leftSpan = isWalking ? 8 : 20 / 3;
  const bottomSpan = isWalking ? 46 / 3 : 50 / 3;
  return {
    xMin: x - leftSpan - personHalf,
    xMax: x + 20 / 3 + personHalf,
    yMin: y - 14 - personHalf,
    yMax: y + bottomSpan + personHalf,
  };
}

/** Returns the exact stroked bounding box of a lane `ReferralSlip` rect. */
export function getReturnSlipObstacle(x: number, y: number): StockObstacleBox {
  return {
    xMin: x - 32 - RETURN_UNIT_HALF_STROKE,
    xMax: x - 15 + RETURN_UNIT_HALF_STROKE,
    yMin: y - 13 - RETURN_UNIT_HALF_STROKE,
    yMax: y + 11 + RETURN_UNIT_HALF_STROKE,
  };
}

/** Returns the stroked bounding box of a horizontal lane divider path. */
export function getReturnDividerObstacle(
  laneY: number,
  showLedger: boolean,
): StockObstacleBox {
  const dividerY = laneY + (showLedger ? 30 : 44);
  return {
    xMin: 90,
    xMax: 880,
    yMin: dividerY - RETURN_UNIT_HALF_STROKE,
    yMax: dividerY + RETURN_UNIT_HALF_STROKE,
  };
}
