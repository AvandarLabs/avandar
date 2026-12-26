import { prop } from "@avandar/utils";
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

/** A number as a count of its last decimal place. */
type Decimal = { count: bigint; numDecimals: number };

/**
 * Share of the capacity a plain sum may be off by and still be drawn. Noise
 * this small moves the fill by far less than a pixel can show.
 */
const DRAWN_NOISE = 1e-9;

/** Reads a number the way it is written, such as 0.05 as 5 hundredths. */
function _getDecimalFromNumber(value: number): Decimal {
  const [digits, exponent = "0"] = String(value).split("e");
  const [whole, decimals = ""] = digits.split(".");
  return {
    count: BigInt(whole + decimals),
    numDecimals: decimals.length - Number(exponent),
  };
}

/** Adds numbers as they are written, so no digit is lost at any size. */
function _getWrittenSum(amounts: readonly number[]): number {
  const terms = amounts.map(_getDecimalFromNumber);
  const numDecimals = Math.max(...terms.map(prop("numDecimals")));
  const totalUnits = terms.reduce((sum, term) => {
    return sum + term.count * 10n ** BigInt(numDecimals - term.numDecimals);
  }, 0n);
  return Number(`${totalUnits}e-${numDecimals}`);
}

/** What the battery holds after some amounts went in and out of it. */
function _getStored({
  amounts,
  capacityKwh,
}: Readonly<{ amounts: readonly number[]; capacityKwh: number }>): {
  drawn: number;
  written: number;
} {
  const plain = amounts.reduce((sum, amount) => {
    return sum + amount;
  });
  // The schema checks the plain sum, so the written one can be a hair outside.
  const written = Math.min(capacityKwh, Math.max(0, _getWrittenSum(amounts)));
  const isNoise = Math.abs(plain - written) <= DRAWN_NOISE * capacityKwh;
  return { drawn: isNoise ? plain : written, written };
}

/**
 * What the battery holds before, between and after the two steps of a cycle.
 * Read by `getBatteryLedgerFromFrame`, so the fill and the equation cannot
 * disagree, however small the battery is next to the energy that passes it.
 */
export function getEnergyBalanceFromInput({
  battery: { capacityKwh, initialStoredKwh },
  cycle: { chargeInputKwh, chargeLossKwh, deliveredKwh, dischargeLossKwh },
}: Readonly<Input>): EnergyBalance {
  const charge = [initialStoredKwh, chargeInputKwh, -chargeLossKwh];
  const peak = _getStored({ amounts: charge, capacityKwh });
  const final = _getStored({
    amounts: [...charge, -deliveredKwh, -dischargeLossKwh],
    capacityKwh,
  });
  return {
    initial: initialStoredKwh,
    peak: peak.drawn,
    final: final.drawn,
    writtenFinal: final.written,
  };
}
