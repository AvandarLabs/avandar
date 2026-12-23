import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { Input } from "./BenefitShortfallCorrection.schema";

/** The last resting frame before a move and the frame it is finished on. */
export type PaymentSpan = { from: number; to: number };

/** When every unit of every payment lands. */
export type PaymentSchedule = {
  /** The units received first, all together, on their way into their wells. */
  receipt: PaymentSpan;
  /** The same units fading in as they set out. */
  appearance: PaymentSpan;
  /** Each payment's correction units, in the order of their wells. */
  corrections: PaymentSpan[][];
  /** Each payment's hand going back once its first unit is in. */
  withdrawals: Array<PaymentSpan | undefined>;
};

type ScheduleMotion = Pick<
  VideoMotion,
  "scale" | "scaleStagger" | "reveal" | "depart"
>;

/** The first units show on the frame after `from`, and so does a correction. */
const RECEIPT = { from: 35, length: 25, latestEnd: 60 };
const CORRECTION = { from: 65, length: 33, step: 4, latestEnd: 105 };
/** The share of the correction's time its units may set out over. */
const MAX_SPREAD = 0.5;
/** Every hand is out of sight by here, however slowly the theme departs. */
const LAST_HAND = 111;

/** The units received first, and how they fade in on the way. */
function _getReceipt(
  motion: ScheduleMotion,
): Pick<PaymentSchedule, "receipt" | "appearance"> {
  const { from, length, latestEnd } = RECEIPT;
  const to = Math.min(latestEnd, Math.round(from + motion.scale(length)));
  return {
    receipt: { from, to },
    appearance: { from, to: Math.min(to, from + motion.reveal.duration) },
  };
}

/** How far apart units set out, and how long each one is on its way. */
function _getCorrectionPace({
  motion,
  numUnits,
}: Readonly<{
  motion: ScheduleMotion;
  numUnits: number;
}>): { step: number; length: number } {
  const time = CORRECTION.latestEnd - CORRECTION.from;
  const numSteps = Math.max(1, numUnits - 1);
  const step = Math.min(
    motion.scaleStagger(CORRECTION.step),
    (time * MAX_SPREAD) / numSteps,
  );
  return {
    step,
    length: Math.min(
      motion.scale(CORRECTION.length),
      time - step * (numUnits - 1),
    ),
  };
}

/**
 * The frame every unit lands on under one theme's motion. Units received
 * first show from frame 36 and are in by 60. Corrections set out one after
 * another from frame 66 and are all in by 105, however many there are and
 * however slow the tempo. A landing is always on a whole frame, so the frame
 * that changes the marks and the amounts is the first to show the unit in its
 * well. It is written down here once, and every mark, amount and gesture that
 * answers it reads it from `getPaymentScene`.
 */
export function getPaymentScheduleFromMotion({
  motion,
  payments,
}: Readonly<{
  motion: ScheduleMotion;
  payments: Input["payments"];
}>): PaymentSchedule {
  const numUnits = payments.reduce((total, { correctionUnits }) => {
    return total + correctionUnits;
  }, 0);
  const { step, length } = _getCorrectionPace({ motion, numUnits });
  const corrections = payments.map(({ correctionUnits }, row) => {
    const numBefore = payments
      .slice(0, row)
      .reduce((total, { correctionUnits: earlier }) => {
        return total + earlier;
      }, 0);
    return Array.from({ length: correctionUnits }, (_, unit) => {
      const from = CORRECTION.from + (numBefore + unit) * step;
      return { from, to: Math.round(from + length) };
    });
  });
  return {
    ..._getReceipt(motion),
    corrections,
    withdrawals: corrections.map((spans) => {
      const from = spans[0]?.to;
      return from === undefined
        ? undefined
        : { from, to: Math.min(LAST_HAND, from + motion.depart.duration) };
    }),
  };
}
