import type { Input } from "./CarbonStorageAccounting.schema";

type CarbonAmounts = {
  captured: number;
  released: number;
  retained: number;
  /** All operations of the period together. */
  emissions: number;
  net: number;
};

/** Every amount of the picture, for the plant and the account alike. */
export function getCarbonAmountsFromInput({
  capture: { capturedTonnesCO2: captured, releasedTonnesCO2: released },
  operatingEmissions,
}: Readonly<Input>): CarbonAmounts {
  const retained = captured - released;
  const emissions = operatingEmissions.reduce((sum, { tonnesCO2e }) => {
    return sum + tonnesCO2e;
  }, 0);
  return { captured, released, retained, emissions, net: retained - emissions };
}
