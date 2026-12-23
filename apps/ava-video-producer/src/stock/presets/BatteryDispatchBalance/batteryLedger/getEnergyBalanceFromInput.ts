import type { Input } from "../BatteryDispatchBalance.schema";

/** Energy in the battery at the three moments the cycle rests, in kWh. */
export type EnergyBalance = {
  initial: number;
  /** After the charge, before anything leaves. */
  peak: number;
  final: number;
  /** `final` as it is written, without the noise of adding binary fractions. */
  writtenFinal: number;
};

/** The most decimals `Number.prototype.toFixed` accepts. */
const MAX_DECIMALS = 100;

function _getNumDecimals(value: number): number {
  const [digits, exponent = "0"] = String(value).split("e");
  const [, decimals = ""] = digits.split(".");
  return Math.max(0, decimals.length - Number(exponent));
}

/**
 * What the battery holds before, between and after the two steps of a cycle.
 * Read by `getBatteryLedgerFromFrame`, so the fill and the equation cannot
 * disagree.
 */
export function getEnergyBalanceFromInput({
  battery,
  cycle,
}: Readonly<Input>): EnergyBalance {
  const { chargeInputKwh, chargeLossKwh, deliveredKwh, dischargeLossKwh } =
    cycle;
  const initial = battery.initialStoredKwh;
  const peak = initial + chargeInputKwh - chargeLossKwh;
  const final = peak - deliveredKwh - dischargeLossKwh;
  // A sum has no more decimals than its longest term.
  const numDecimals = Math.max(
    ...[initial, ...Object.values(cycle)].map(_getNumDecimals),
  );
  return {
    initial,
    peak,
    final,
    writtenFinal: Number(final.toFixed(Math.min(MAX_DECIMALS, numDecimals))),
  };
}
