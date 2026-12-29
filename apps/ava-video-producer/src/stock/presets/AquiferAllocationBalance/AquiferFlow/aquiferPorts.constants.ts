import { AQUIFER_PLACES } from "../aquiferPlaces.constants";
import type { Input } from "../AquiferAllocationBalance.schema";

/** One flow across the border of the tank, with its name and amount. */
export type AquiferPort = {
  owner: "recharge" | "approved" | "natural";
  /** The number that also stands at the approved share of the request. */
  number: number;
  valueField: keyof Input["flows"];
  labelField: "recharge" | "approved" | "naturalOutflow";
  /** What the amount does to the storage. */
  sign: "+" | "-";
  /** Where its line starts and ends, in the direction of the water. */
  from: number;
  to: number;
  y: number;
  keyX: number;
  label: { x: number; y: number; width: number; bottom: number };
  amountY: number;
};

const { left, right } = AQUIFER_PLACES.tank;
const OUTSIDE = { x: 748, width: 180 };

/** The recharge on the left of the tank, and both outflows on its right. */
export const AQUIFER_PORTS: readonly AquiferPort[] = [
  {
    owner: "recharge",
    number: 1,
    valueField: "rechargeM3",
    labelField: "recharge",
    sign: "+",
    ...{ from: 60, to: left, y: 260, keyX: 42 },
    label: { x: 32, y: 204, width: 200, bottom: 246 },
    amountY: 288,
  },
  {
    owner: "approved",
    number: 2,
    valueField: "approvedWithdrawalM3",
    labelField: "approved",
    sign: "-",
    ...{ from: right, to: 850, y: 216, keyX: 868 },
    label: { ...OUTSIDE, y: 160, bottom: 202 },
    amountY: 244,
  },
  {
    owner: "natural",
    number: 3,
    valueField: "naturalOutflowM3",
    labelField: "naturalOutflow",
    sign: "-",
    ...{ from: right, to: 850, y: 340, keyX: 868 },
    label: { ...OUTSIDE, y: 284, bottom: 326 },
    amountY: 368,
  },
];

/** The well that lifts the approved water from the ground to its port. */
export const WELL_PATH = `M 620 372 V ${AQUIFER_PORTS[1].y} H ${right}`;
