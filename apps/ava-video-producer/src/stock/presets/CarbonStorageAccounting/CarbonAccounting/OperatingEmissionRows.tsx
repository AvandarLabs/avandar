import { CARBON_PLACES } from "../carbonPlaces.constants";
import { useLabelStacks } from "../useLabelStacks/useLabelStacks";
import { OperatingEmissionRow } from "./OperatingEmissionRow";
import type { Input } from "../CarbonStorageAccounting.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number };

const { rows } = CARBON_PLACES;
const NAME_WIDTH = 170;
const AMOUNT_WIDTH = 190;
/** What the labels of a row may take, down to the line under them. */
const ROW_HEIGHT = 32;

/** Every operation, all in letters of one size. */
export function OperatingEmissionRows({
  input,
  frame,
}: Readonly<Props>): ReactNode {
  const { operatingEmissions, copy } = input;
  const rooms = useLabelStacks(
    operatingEmissions.flatMap(({ label, tonnesCO2e }, index) => {
      const y = rows.y + index * rows.step;
      const place = { y, bottom: y + ROW_HEIGHT };
      const amount = [[String(tonnesCO2e)], [copy.accountingUnit]];
      return [
        { ...place, rows: [[label]], width: NAME_WIDTH },
        { ...place, rows: amount, width: AMOUNT_WIDTH },
      ];
    }),
  );
  return operatingEmissions.map(({ id }, index) => {
    const [[name], [amount, unit]] = rooms.slice(2 * index);
    return (
      <OperatingEmissionRow
        key={id}
        {...{ input, index, frame }}
        rooms={{ name, amount, unit }}
      />
    );
  });
}
