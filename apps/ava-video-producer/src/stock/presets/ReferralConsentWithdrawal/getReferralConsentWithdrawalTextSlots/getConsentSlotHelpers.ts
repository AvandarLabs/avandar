import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import {
  getStockSlotLineBounds,
  type StockSlotLineBox,
} from "../../../primitives/getStockSlotLineBounds";
import { getStockLabelSlot } from "../../../primitives/stockTextSlots";
import { REFERRAL_CONSENT_ITEM } from "../ReferralConsentWithdrawalTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { ConsentObstacle } from "./clearConsentObstacleBands";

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

/** Creates a normalized wrapped slot without premature geometry diagnostics. */
export function createConsentBaseSlot(
  seed: Readonly<ConsentBaseSlotSeed>,
  theme: ResolvedVideoTheme,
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
  };
}

/** Returns true when a slot and all its envelope texts are blank/whitespace. */
export function isBlankConsentSlot(slot: Readonly<WrappedTextSlot>): boolean {
  const texts = [slot.text, ...(slot.envelopeTexts ?? [])];
  return texts.every((text) => {
    return text.trim().length === 0;
  });
}

/** Measures per-line stroked bands across primary and envelope texts. */
export function getConsentSlotLineBands(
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

/** Returns the maximum rounded-corner inset across every witness text. */
export function getConsentSlotMaxInset(
  slot: Readonly<WrappedTextSlot>,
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

/**
 * Returns the exact stroked obstacle of the idle phone handset arc
 * `M858 145 Q874 132 890 145` including butt-cap normal expansion.
 */
export function getPhoneHandsetObstacle(halfStroke: number): ConsentObstacle {
  const normalX = (13 / PHONE_HANDSET_NORMAL_LENGTH) * halfStroke;
  const normalY = (16 / PHONE_HANDSET_NORMAL_LENGTH) * halfStroke;
  return {
    shape: "box",
    box: {
      xMin: 858 - normalX,
      xMax: 890 + normalX,
      yMin: 138.5 - halfStroke,
      yMax: 145 + normalY,
    },
    kind: "shape",
    motions: [],
  };
}

/** Returns the inner safe rectangle of a rounded consent container box. */
export function getConsentBoxInnerRect(
  slot: Readonly<WrappedTextSlot>,
  leftEdge: number,
  box: Readonly<ConsentContainerBox>,
): StockTextRectangle {
  const inset = getConsentSlotMaxInset(slot, box);
  return {
    x: leftEdge + box.stroke + inset,
    y: box.top + box.stroke,
    width: Math.max(0.01, box.width - 2 * (box.stroke + inset)),
    height: Math.max(0.01, box.height - 2 * box.stroke),
  };
}

/** Clamps a slot's bounds to at least 0.01 px and merges optional fields. */
export function finalizeConsentSlot(
  slot: Readonly<WrappedTextSlot>,
  bounds: Readonly<StockTextRectangle>,
  diagnostic?: Readonly<Pick<WrappedTextSlot, "unsupportedGeometry">>,
): WrappedTextSlot {
  return {
    ...slot,
    availableBounds: getIntersectedStockBounds(bounds, bounds),
    ...(diagnostic ?? {}),
  };
}

/** Shifts a consent obstacle by `(-deltaX, -deltaY)` to slot coords. */
export function shiftConsentObstacle(
  obstacle: Readonly<ConsentObstacle>,
  deltaX: number,
  deltaY: number,
): ConsentObstacle {
  if (obstacle.shape === "box") {
    return {
      ...obstacle,
      box: {
        xMin: obstacle.box.xMin - deltaX,
        xMax: obstacle.box.xMax - deltaX,
        yMin: obstacle.box.yMin - deltaY,
        yMax: obstacle.box.yMax - deltaY,
      },
    };
  }
  if (obstacle.shape === "polygon") {
    return {
      ...obstacle,
      points: obstacle.points.map((point) => {
        return { x: point.x - deltaX, y: point.y - deltaY };
      }),
    };
  }
  return {
    ...obstacle,
    cx: obstacle.cx - deltaX,
    cy: obstacle.cy - deltaY,
  };
}
