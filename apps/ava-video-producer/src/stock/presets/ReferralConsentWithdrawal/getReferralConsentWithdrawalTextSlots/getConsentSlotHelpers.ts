import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import {
  getStockSlotLineBounds,
  type StockSlotLineBox,
} from "../../../primitives/getStockSlotLineBounds";
import { getStockLabelSlot } from "../../../primitives/stockTextSlots";
import {
  REFERRAL_CONSENT_ITEM,
  type ConsentSegment,
  type ConsentSlotDiagnostic,
} from "../ReferralConsentWithdrawalTextGeometry";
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

const PHONE_HANDSET_NORMAL_LENGTH = Math.hypot(16, 13);

/** Seed fields for one wrapped Referral Consent Withdrawal label slot. */
export type ConsentBaseSlotSeed = {
  fieldPath: ReadonlyArray<string | number>;
  text: string;
  envelopeTexts?: readonly string[];
  x: number;
  y: number;
  width: number;
  fontSize: FitTextSize;
  maxLines: number;
};

/** Rounded container box fields for computing horizontal corner inset. */
export type ConsentContainerBox = {
  width: number;
  height: number;
  radius: number;
  stroke: number;
  top: number;
};

/** Creates a normalized wrapped slot with optional geometry diagnostics. */
export function createConsentBaseSlot(
  seed: Readonly<ConsentBaseSlotSeed>,
  theme: ResolvedVideoTheme,
  diagnostic: ConsentSlotDiagnostic | undefined,
): WrappedTextSlot {
  const base = getStockLabelSlot(
    theme,
    REFERRAL_CONSENT_ITEM,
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
    ...(seed.envelopeTexts ? { envelopeTexts: seed.envelopeTexts } : {}),
    ...(diagnostic ?? {}),
  };
}

/** Measures per-line stroked bands across primary and envelope texts. */
export function getConsentSlotLineBands(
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

/** Returns the maximum rounded-corner inset across every witness text. */
export function getConsentSlotMaxInset(
  slot: WrappedTextSlot,
  box: Readonly<ConsentContainerBox>,
): number {
  const texts = [...new Set([slot.text, ...(slot.envelopeTexts ?? [])])];
  return texts.reduce((maximum, text) => {
    const inset = getRoundedRectInsetFromTextSlot({
      slot: { ...slot, text, envelopeTexts: undefined },
      width: box.width,
      height: box.height,
      radius: box.radius,
      stroke: box.stroke,
      top: box.top,
    });
    return Math.max(maximum, inset);
  }, 0);
}

/** Converts a rectangle into four directional edges for obstacle clearance. */
export function consentRectangleToEdges(
  rectangle: Readonly<StockTextRectangle>,
): StockBoundsEdges {
  return {
    left: rectangle.x,
    top: rectangle.y,
    right: rectangle.x + rectangle.width,
    bottom: rectangle.y + rectangle.height,
  };
}

/**
 * Returns the exact stroked bounding box of the idle phone handset arc
 * `M858 145 Q874 132 890 145` including butt-cap normal expansion.
 */
export function getPhoneHandsetObstacle(halfStroke: number): StockObstacleBox {
  const normalX = (13 / PHONE_HANDSET_NORMAL_LENGTH) * halfStroke;
  const normalY = (16 / PHONE_HANDSET_NORMAL_LENGTH) * halfStroke;
  return {
    xMin: 858 - normalX,
    xMax: 890 + normalX,
    yMin: 138.5 - halfStroke,
    yMax: 145 + normalY,
  };
}

/**
 * Clips a round-capped line segment capsule to one text line's vertical band,
 * returning its exact horizontal span inside that band or `undefined`.
 */
export function getStrokedSegmentObstacleForBand(
  segment: ConsentSegment,
  halfStroke: number,
  band: Readonly<StockSlotLineBox>,
): StockObstacleBox | undefined {
  const minY = Math.min(segment.y1, segment.y2) - halfStroke;
  const maxY = Math.max(segment.y1, segment.y2) + halfStroke;
  if (band.yMax <= minY || band.yMin >= maxY) {
    return undefined;
  }
  const deltaY = segment.y2 - segment.y1;
  const deltaX = segment.x2 - segment.x1;
  const rawLow =
    deltaY === 0 ? 0 : (band.yMin - halfStroke - segment.y1) / deltaY;
  const rawHigh =
    deltaY === 0 ? 1 : (band.yMax + halfStroke - segment.y1) / deltaY;
  const tLow = Math.max(0, Math.min(1, Math.min(rawLow, rawHigh)));
  const tHigh = Math.max(0, Math.min(1, Math.max(rawLow, rawHigh)));
  const xLow = segment.x1 + deltaX * tLow;
  const xHigh = segment.x1 + deltaX * tHigh;
  return {
    xMin: Math.min(xLow, xHigh) - halfStroke,
    xMax: Math.max(xLow, xHigh) + halfStroke,
    yMin: Math.max(minY, band.yMin),
    yMax: Math.min(maxY, band.yMax),
  };
}
