import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { getAmountText } from "../SeedLabel/getAmountText";
import { PlaceName } from "./PlaceName";
import { SEED_ROWS, type SeedRows } from "./useSeedRows";
import type { SeedPlace } from "../getSeedTransfersFromBalances";
import type { Input } from "../SavedSeedSeasonReturn.schema";
import type { ReactNode } from "react";

type Props = {
  accent: string;
  input: Input;
  place: SeedPlace;
  x: number;
  /** What lies there, or nothing while no amount is known. */
  hundredths: number | undefined;
  /** Which name the place has now, if it has one. */
  field: keyof Input["balanceLabels"] | undefined;
  rows: SeedRows;
};

/** The amount in one place, and under it the name of the place with its key. */
export function PlaceLabel({
  accent,
  input: { balanceLabels, crop, showQuantities },
  place,
  x,
  hundredths,
  field,
  rows,
}: Readonly<Props>): ReactNode {
  const { fontSize, y } = rows.amount;
  return (
    <g data-place-labels={place}>
      {showQuantities && hundredths !== undefined ? (
        <LabelInRoom
          {...SEED_ROWS.amount}
          {...{ x, fontSize, y }}
          text={getAmountText({ hundredths, unit: crop.unitLabel })}
          fit={{
            slotId: `amounts.${place}`,
            fieldPath: ["crop", "unitLabel"],
          }}
        />
      ) : undefined}
      {field ? (
        <PlaceName
          {...{ accent, place, field, x }}
          text={balanceLabels[field]}
          row={rows.name}
          hasSeed={(hundredths ?? 0) > 0}
        />
      ) : undefined}
    </g>
  );
}
