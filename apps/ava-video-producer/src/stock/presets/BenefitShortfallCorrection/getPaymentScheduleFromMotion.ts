import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { Input } from "./BenefitShortfallCorrection.schema";

/** The last resting frame before a move and the frame it is finished on. */
export type PaymentSpan = { from: number; to: number };

/** When every unit of every payment lands. */
export type PaymentSchedule = {
  /** The units received first, all together. */
  receipt: PaymentSpan;
  /** Each payment's correction units, in the order of their wells. */
  corrections: PaymentSpan[][];
  /** Each payment's hand going back once its first unit is in. */
  withdrawals: Array<PaymentSpan | undefined>;
};

const RECEIPT = { from: 36, length: 24, latestEnd: 60 };
const CORRECTION = { from: 66, length: 32, step: 4, latestEnd: 105 };
/** The share of the correction's time its units may set out over. */
const MAX_SPREAD = 0.5;
const WITHDRAWAL = { length: 8, latestEnd: 111 };

/** How far apart units set out, and how long each one is on its way. */
function _getCorrectionPace({
  motion,
  numUnits,
}: Readonly<{
  motion: Pick<VideoMotion, "scale" | "scaleStagger">;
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
 * first are in by frame 60. Corrections set out one after another from frame
 * 66 and are all in by 105, however many there are and however slow the
 * tempo. Each landing is written down here once, and every mark, amount and
 * gesture that answers it reads it from `getPaymentScene`.
 */
export function getPaymentScheduleFromMotion({
  motion,
  payments,
}: Readonly<{
  motion: Pick<VideoMotion, "scale" | "scaleStagger">;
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
      return { from, to: from + length };
    });
  });
  return {
    receipt: {
      from: RECEIPT.from,
      to: Math.min(
        RECEIPT.latestEnd,
        RECEIPT.from + motion.scale(RECEIPT.length),
      ),
    },
    corrections,
    withdrawals: corrections.map((spans) => {
      const from = spans[0]?.to;
      return from === undefined
        ? undefined
        : {
            from,
            to: Math.min(
              WITHDRAWAL.latestEnd,
              from + motion.scale(WITHDRAWAL.length),
            ),
          };
    }),
  };
}
