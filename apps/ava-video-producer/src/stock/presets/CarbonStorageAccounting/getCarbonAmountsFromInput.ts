import { prop } from "@avandar/utils";
import { getDecimalSum } from "../../numeric/getDecimalSum/getDecimalSum";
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
  const retained = getDecimalSum([captured, -released]);
  const emissions = getDecimalSum(operatingEmissions.map(prop("tonnesCO2e")));
  const net = getDecimalSum([retained, -emissions]);
  return { captured, released, retained, emissions, net };
}
