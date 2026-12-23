import { Motion } from "../../../motion";
import { getForwardProgress } from "../../primitives/getForwardProgress/getForwardProgress";
import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { PAYMENT_LAYOUT } from "./BenefitShortfallCorrection.constants";
import {
  getPaymentScheduleFromMotion,
  type PaymentSchedule,
} from "./getPaymentScheduleFromMotion";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { Input } from "./BenefitShortfallCorrection.schema";

/** One stated position with whatever is on its way to it or in it. */
export type PaymentUnitState = {
  x: number;
  /** The unit on its way here or in its place. Undefined until it sets out. */
  token:
    | { kind: "original" | "correction"; y: number; opacity: number }
    | undefined;
  /** Whether it is known by now that no unit is in this position. */
  isMissing: boolean;
};

/** One payment on one frame. */
export type PaymentRowState = {
  payment: Input["payments"][number];
  /** The middle of its row. */
  y: number;
  units: PaymentUnitState[];
  /** Where the hand is that brings the first correction unit. */
  hand: { x: number; y: number } | undefined;
};

/** Units counted over every payment. Undefined until they are known. */
export type PaymentTotals = {
  stated: number;
  received: number | undefined;
  correction: number | undefined;
  unresolved: number | undefined;
};

/** Everything the payments show on one frame. */
export type PaymentScene = { rows: PaymentRowState[]; totals: PaymentTotals };

type SceneMotion = Pick<
  VideoMotion,
  "scale" | "scaleStagger" | "travel" | "reveal" | "depart"
>;
type Options = {
  frame: number;
  payments: Input["payments"];
  motion: SceneMotion;
};

/** How far above its well a unit received first shows up. */
const RECEIPT_DROP = 28;
/** What a unit received first shows at least, however slow the reveal. */
const FAINTEST = 0.2;
/** How much of a unit's way goes at an even pace. The theme eases the rest. */
const EVEN_SHARE = 0.8;
/** How much of a correction unit is out of its envelope when it sets out. */
const PEEK = 6;
/** From a well down to its correction unit as that sets out. */
const RISE = PAYMENT_LAYOUT.envelope.top + PAYMENT_LAYOUT.tokenRadius - PEEK;
/** How far a hand goes back, which hides all of it behind the envelope. */
const RETREAT = 64;

type RowOptions = Options & { schedule: PaymentSchedule; row: number };

function _keepPace(progress: number): number {
  return progress;
}

/**
 * How far a unit is on its way. A curve that slows down to nothing would have
 * it look settled frames before it lands, while its mark is still there. So a
 * unit keeps up most of its pace until the very frame it is counted on.
 */
function _getTravel({
  frame,
  motion,
  span,
}: Readonly<{
  frame: number;
  motion: SceneMotion;
  span: { from: number; to: number };
}>): number {
  const { easing } = motion.travel;
  return Motion.mix({
    t: EVEN_SHARE,
    from: getSteadyProgress({ frame, ...span, easing }),
    to: getForwardProgress({ frame, ...span, easing: _keepPace }),
  });
}

function _getOriginalToken({
  frame,
  motion,
  schedule,
  y,
}: Readonly<Omit<RowOptions, "payments" | "row"> & { y: number }>) {
  const { receipt, appearance } = schedule;
  const fallen = _getTravel({ frame, motion, span: receipt });
  const shown = getSteadyProgress({
    frame,
    ...appearance,
    easing: motion.reveal.easing,
  });
  return {
    kind: "original" as const,
    y: Motion.mix({ t: fallen, from: y - RECEIPT_DROP, to: y }),
    opacity: frame > appearance.from ? Math.max(FAINTEST, shown) : 0,
  };
}

function _getUnits(
  options: Readonly<RowOptions & { y: number }>,
): PaymentUnitState[] {
  const { frame, motion, payments, schedule, row, y } = options;
  const { statedUnits, receivedUnits } = payments[row];
  const { wellX, wellStep } = PAYMENT_LAYOUT;
  const isReceiptIn = frame >= schedule.receipt.to;
  return Array.from({ length: statedUnits }, (_, unit) => {
    const x = wellX + unit * wellStep;
    if (unit < receivedUnits) {
      return { x, token: _getOriginalToken(options), isMissing: false };
    }
    const span = schedule.corrections[row][unit - receivedUnits];
    const risen = span ? _getTravel({ frame, motion, span }) : 0;
    return {
      x,
      token:
        span && frame > span.from
          ? {
              kind: "correction" as const,
              y: Motion.mix({ t: risen, from: y + RISE, to: y }),
              opacity: 1,
            }
          : undefined,
      isMissing: isReceiptIn && risen < 1,
    };
  });
}

function _getHand({
  frame,
  motion,
  schedule,
  row,
  y,
  unit,
}: Readonly<
  Omit<RowOptions, "payments"> & {
    y: number;
    /** The first unit of the correction. */
    unit: PaymentUnitState | undefined;
  }
>): PaymentRowState["hand"] {
  const span = schedule.withdrawals[row];
  if (!span || !unit?.token) {
    return undefined;
  }
  const withdrawn = getSteadyProgress({
    frame,
    ...span,
    easing: motion.depart.easing,
  });
  return withdrawn === 1
    ? undefined
    : { x: unit.x, y: unit.token.y + RETREAT * withdrawn };
}

function _getTotals({
  payments,
  rows,
  isReceiptIn,
}: Readonly<{
  payments: Input["payments"];
  rows: readonly PaymentRowState[];
  isReceiptIn: boolean;
}>): PaymentTotals {
  const sum = (
    getUnits: (payment: Input["payments"][number]) => number,
  ): number => {
    return payments.reduce((total, payment) => {
      return total + getUnits(payment);
    }, 0);
  };
  const stated = sum((payment) => {
    return payment.statedUnits;
  });
  const received = sum((payment) => {
    return payment.receivedUnits;
  });
  const unresolved = rows
    .flatMap(({ units }) => {
      return units;
    })
    .filter(({ isMissing }) => {
      return isMissing;
    }).length;
  return isReceiptIn
    ? {
        stated,
        received,
        correction: stated - received - unresolved,
        unresolved,
      }
    : {
        stated,
        received: undefined,
        correction: undefined,
        unresolved: undefined,
      };
}

/**
 * The payments on one frame, for `BenefitShortfallCorrection`. A position
 * counts as missing until the very frame its unit lands on, and the printed
 * amounts are counted from the positions. So the marks and the amounts can
 * never disagree with what lies in the wells.
 */
export function getPaymentScene({
  frame,
  payments,
  motion,
}: Readonly<Options>): PaymentScene {
  const schedule = getPaymentScheduleFromMotion({ motion, payments });
  const { single, paired } = PAYMENT_LAYOUT.rowY;
  const rows = payments.map((payment, row) => {
    const y = (payments.length === 1 ? single : paired)[row];
    const place = { frame, motion, schedule, row, y };
    const units = _getUnits({ ...place, payments });
    const hand = _getHand({ ...place, unit: units[payment.receivedUnits] });
    return { payment, y, units, hand };
  });
  return {
    rows,
    totals: _getTotals({
      payments,
      rows,
      isReceiptIn: frame >= schedule.receipt.to,
    }),
  };
}
