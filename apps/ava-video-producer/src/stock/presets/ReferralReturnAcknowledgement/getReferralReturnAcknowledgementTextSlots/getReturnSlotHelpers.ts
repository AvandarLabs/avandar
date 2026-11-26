import {
  getStockSlotLineBounds,
  type StockSlotLineBox,
} from "../../../primitives/getStockSlotLineBounds";
import { getStockLabelSlot } from "../../../primitives/stockTextSlots";
import {
  REFERRAL_RETURN_ITEM,
  RETURN_UNIT_HALF_STROKE,
  type ReturnMotionKind,
  type ReturnObstacle,
} from "../ReferralReturnAcknowledgementTextGeometry";
import { getReturnPolylinePolygons } from "./getReturnPolylinePolygons";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";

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

/** Exact stroked polyline and miter obstacles for both service arches. */
export const RETURN_BRACKET_OBSTACLES: readonly ReturnObstacle[] = [
  ...getReturnPolylinePolygons({
    points: [
      { x: 70, y: 138 },
      { x: 70, y: 74 },
      { x: 325, y: 74 },
      { x: 325, y: 138 },
    ],
    halfStroke: RETURN_UNIT_HALF_STROKE,
    kind: "shape",
    motions: [],
  }),
  ...getReturnPolylinePolygons({
    points: [
      { x: 570, y: 138 },
      { x: 570, y: 74 },
      { x: 890, y: 74 },
      { x: 890, y: 138 },
    ],
    halfStroke: RETURN_UNIT_HALF_STROKE,
    kind: "shape",
    motions: [],
  }),
];

/** Creates a wrapped slot with exact word-break settings. */
export function createReturnBaseSlot(
  seed: Readonly<ReturnBaseSlotSeed>,
  theme: ResolvedVideoTheme,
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
  };
}

/** Returns true when a slot and all envelope texts are blank/whitespace. */
export function isBlankReturnSlot(slot: Readonly<WrappedTextSlot>): boolean {
  const texts = [slot.text, ...(slot.envelopeTexts ?? [])];
  return texts.every((text) => {
    return text.trim().length === 0;
  });
}

/** Measures per-line stroked bands across primary and envelope texts. */
export function getReturnSlotLineBands(
  slot: Readonly<WrappedTextSlot>,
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

/** Returns the exact stroked obstacle of a size-32 `PersonGlyph`. */
export function getReturnPersonObstacle(
  x: number,
  y: number,
  isWalking: boolean,
  personHalf: number,
  motions: readonly ReturnMotionKind[],
): ReturnObstacle {
  const leftSpan = isWalking ? 8 : 20 / 3;
  const bottomSpan = isWalking ? 46 / 3 : 50 / 3;
  return {
    shape: "box",
    box: {
      xMin: x - leftSpan - personHalf,
      xMax: x + 20 / 3 + personHalf,
      yMin: y - 14 - personHalf,
      yMax: y + bottomSpan + personHalf,
    },
    kind: "static",
    motions,
  };
}

/** Returns the exact stroked obstacle of a lane `ReferralSlip` rect. */
export function getReturnSlipObstacle(
  x: number,
  y: number,
  motions: readonly ReturnMotionKind[],
): ReturnObstacle {
  return {
    shape: "box",
    box: {
      xMin: x - 32 - RETURN_UNIT_HALF_STROKE,
      xMax: x - 15 + RETURN_UNIT_HALF_STROKE,
      yMin: y - 13 - RETURN_UNIT_HALF_STROKE,
      yMax: y + 11 + RETURN_UNIT_HALF_STROKE,
    },
    kind: "box",
    motions,
  };
}

/** Returns the stroked obstacle of a horizontal lane divider path. */
export function getReturnDividerObstacle(
  laneY: number,
  showLedger: boolean,
): ReturnObstacle {
  const dividerY = laneY + (showLedger ? 30 : 44);
  return {
    shape: "box",
    box: {
      xMin: 90,
      xMax: 880,
      yMin: dividerY - RETURN_UNIT_HALF_STROKE,
      yMax: dividerY + RETURN_UNIT_HALF_STROKE,
    },
    kind: "shape",
    motions: [],
  };
}

/** Shifts any return obstacle horizontally by `-deltaX` into slot coords. */
export function shiftReturnObstacleX(
  obstacle: ReturnObstacle,
  deltaX: number,
): ReturnObstacle {
  if (obstacle.shape === "box") {
    return {
      ...obstacle,
      box: {
        xMin: obstacle.box.xMin - deltaX,
        xMax: obstacle.box.xMax - deltaX,
        yMin: obstacle.box.yMin,
        yMax: obstacle.box.yMax,
      },
    };
  }
  if (obstacle.shape === "polygon") {
    return {
      ...obstacle,
      points: obstacle.points.map((point) => {
        return { x: point.x - deltaX, y: point.y };
      }),
    };
  }
  return { ...obstacle, cx: obstacle.cx - deltaX };
}
