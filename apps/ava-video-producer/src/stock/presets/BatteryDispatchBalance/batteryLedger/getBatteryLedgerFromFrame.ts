import { propGt } from "@avandar/utils";
import { interpolateFiniteRange } from "../../../numeric/interpolateFiniteRange/interpolateFiniteRange";
import { getForwardProgress } from "../../../primitives/getForwardProgress/getForwardProgress";
import { getLandingEasingFromCurve } from "../../../primitives/getLandingEasingFromCurve/getLandingEasingFromCurve";
import {
  getBatteryScheduleFromMotion,
  type BatterySpan,
} from "./getBatteryScheduleFromMotion";
import {
  getEnergyBalanceFromInput,
  type EnergyBalance,
} from "./getEnergyBalanceFromInput";
import type { VideoMotion } from "../../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { Input } from "../BatteryDispatchBalance.schema";

/** Where a time window stands: ahead, under way or over. */
export type WindowState = "waiting" | "active" | "done";

/** The four ways energy moves in a cycle. */
export type BatteryLegKey =
  | "charge"
  | "chargeLoss"
  | "delivery"
  | "dischargeLoss";

/** One way energy moves, as far as it has come. */
export type BatteryLeg = {
  key: BatteryLegKey;
  /** Energy the whole cycle sends this way, always more than zero. */
  amountKwh: number;
  /** Share of it that has moved, from 0 to 1. */
  progress: number;
  /** The state of the window this leg belongs to. */
  state: WindowState;
};

/** One amount of the equation and the sign that follows it. */
export type BatteryTerm = {
  labelField: keyof Input["copy"];
  /** Tells the two stored amounts apart. */
  qualifier?: "initial" | "final";
  valuePath: string[];
  valueKwh: number;
  operator?: "+" | "=";
};

/** Everything one frame shows of the energy and where it is. */
export type BatteryLedger = {
  storedKwh: number;
  /** Height of the stored energy, of `FULL_HEIGHT` at full capacity. */
  fillHeight: number;
  windows: { charge: WindowState; dispatch: WindowState };
  /** The legs that carry energy in this cycle. An empty one is left out. */
  legs: BatteryLeg[];
  /** How far the operator's hand is toward the button, from 0 to 1. */
  reach: number;
  isPressed: boolean;
  terms: BatteryTerm[];
  /** Whether the cycle is over and its amounts can be written down. */
  isSettled: boolean;
};

/** Height of the fill in a battery that holds all it can. */
export const FULL_HEIGHT = 150;

/** Where a window stands. One that moves no energy is never active. */
function _getWindowState({
  frame,
  opensAt,
  closesAt,
  amountKwh,
}: Readonly<{
  frame: number;
  opensAt: number;
  /** The first moment the window is over. */
  closesAt: number;
  /** All energy the cycle moves in this window. */
  amountKwh: number;
}>): WindowState {
  if (frame < opensAt) {
    return "waiting";
  }
  return amountKwh > 0 && frame < closesAt ? "active" : "done";
}

/** Every amount the equation names. */
type EquationAmounts = Input["cycle"] &
  Pick<EnergyBalance, "initial" | "writtenFinal">;

/** The equation in reading order: stored amounts on both sides, all losses. */
const TERMS: ReadonlyArray<
  Omit<BatteryTerm, "valueKwh"> & { amount: keyof EquationAmounts }
> = [
  {
    labelField: "stored",
    qualifier: "initial",
    valuePath: ["battery", "initialStoredKwh"],
    amount: "initial",
    operator: "+",
  },
  {
    labelField: "input",
    valuePath: ["cycle", "chargeInputKwh"],
    amount: "chargeInputKwh",
    operator: "=",
  },
  {
    labelField: "stored",
    qualifier: "final",
    valuePath: ["cycle"],
    amount: "writtenFinal",
    operator: "+",
  },
  {
    labelField: "delivered",
    valuePath: ["cycle", "deliveredKwh"],
    amount: "deliveredKwh",
    operator: "+",
  },
  {
    labelField: "chargeLoss",
    valuePath: ["cycle", "chargeLossKwh"],
    amount: "chargeLossKwh",
    operator: "+",
  },
  {
    labelField: "dischargeLoss",
    valuePath: ["cycle", "dischargeLossKwh"],
    amount: "dischargeLossKwh",
  },
];

function _getTerms(amounts: Readonly<EquationAmounts>): BatteryTerm[] {
  return TERMS.map(({ amount, ...term }) => {
    return { ...term, valueKwh: amounts[amount] };
  });
}

/** How far each step of the cycle has come on one frame. */
type Flow = Pick<
  BatteryLedger,
  "windows" | "reach" | "isPressed" | "isSettled"
> & {
  charged: number;
  dispatched: number;
};

function _getFlow({
  frame,
  cycle,
  motion,
}: Readonly<{
  frame: number;
  cycle: Input["cycle"];
  motion: VideoMotion;
}>): Flow {
  const { charge, reach, dispatch } = getBatteryScheduleFromMotion(motion);
  const easing = getLandingEasingFromCurve(motion.travel.easing);
  // Nothing of a step shows until a whole frame after the one it rests on.
  const getProgress = (span: BatterySpan) => {
    return frame < span.from + 1
      ? 0
      : getForwardProgress({ frame, ...span, easing });
  };
  const reached = getProgress(reach);
  return {
    charged: getProgress(charge),
    reach: reached,
    isPressed: reached === 1,
    dispatched: getProgress(dispatch),
    // A window stays open for the whole frame its last energy arrives on.
    windows: {
      charge: _getWindowState({
        frame,
        opensAt: 0,
        closesAt: charge.to + 1,
        amountKwh: cycle.chargeInputKwh,
      }),
      dispatch: _getWindowState({
        frame,
        opensAt: dispatch.from + 1,
        closesAt: dispatch.to + 1,
        amountKwh: cycle.deliveredKwh + cycle.dischargeLossKwh,
      }),
    },
    isSettled: frame >= dispatch.to + 1,
  };
}

/** The legs of a cycle that carry energy, each with its window's progress. */
function _getLegs({
  cycle,
  flow: { charged, dispatched, windows },
}: Readonly<{ cycle: Input["cycle"]; flow: Flow }>): BatteryLeg[] {
  const charge = { progress: charged, state: windows.charge };
  const dispatch = { progress: dispatched, state: windows.dispatch };
  const legs: BatteryLeg[] = [
    { key: "charge", amountKwh: cycle.chargeInputKwh, ...charge },
    { key: "chargeLoss", amountKwh: cycle.chargeLossKwh, ...charge },
    { key: "delivery", amountKwh: cycle.deliveredKwh, ...dispatch },
    { key: "dischargeLoss", amountKwh: cycle.dischargeLossKwh, ...dispatch },
  ];
  return legs.filter(propGt("amountKwh", 0));
}

/**
 * The one account of a frame: what is stored, what is on its way, which
 * window is open and what the equation says. A loss leaves in step with the
 * energy it is taken from, so stored energy, moved energy and losses add up
 * on every frame. `BatteryDispatchBalance` draws all of its parts from it.
 */
export function getBatteryLedgerFromFrame({
  frame,
  input,
  motion,
}: Readonly<{
  frame: number;
  input: Input;
  motion: VideoMotion;
}>): BatteryLedger {
  const { battery, cycle } = input;
  const flow = _getFlow({ frame, cycle, motion });
  const { charged, dispatched, windows, reach, isPressed, isSettled } = flow;
  const balance = getEnergyBalanceFromInput(input);
  const { initial, peak, final } = balance;
  const storedKwh = dispatched
    ? interpolateFiniteRange({ from: peak, to: final, progress: dispatched })
    : interpolateFiniteRange({ from: initial, to: peak, progress: charged });
  return {
    storedKwh,
    fillHeight: FULL_HEIGHT * (storedKwh / battery.capacityKwh),
    windows,
    legs: _getLegs({ cycle, flow }),
    reach,
    isPressed,
    terms: _getTerms({ ...cycle, ...balance }),
    isSettled,
  };
}
