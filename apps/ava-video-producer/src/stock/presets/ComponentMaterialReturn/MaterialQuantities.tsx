import { getMaterialTotalsFromInput } from "./getMaterialBalanceFromInput";
import { ZoneTotal } from "./ZoneTotal";
import type { Input } from "./ComponentMaterialReturn.schema";
import type {
  MaterialBoard,
  MaterialZoneName,
} from "./getMaterialBoardFromInput";
import type { MaterialType } from "./useMaterialType";
import type { ReactNode } from "react";

type Props = {
  board: MaterialBoard;
  input: Input;
  frame: number;
  type: MaterialType;
};

const ZONES: readonly MaterialZoneName[] = [
  "residue",
  "recycle",
  "returned",
  "assembled",
  "replacement",
];

/**
 * The mass of each zone. A destination counts a part when that part lands, and
 * its new total takes the place of the one before at once.
 */
export function MaterialQuantities({
  board,
  input,
  frame,
  type,
}: Readonly<Props>): ReactNode {
  const totals = getMaterialTotalsFromInput(input);
  return (
    <g>
      {ZONES.map((zone) => {
        const shown = totals[zone].filter(({ cue }) => {
          return frame >= cue;
        });
        const total = shown.at(-1);
        return total ? (
          <ZoneTotal
            key={zone}
            {...{ ...total, board, zone, frame, type }}
            isUpdate={shown.length > 1}
            unit={input.copy.unit}
          />
        ) : undefined;
      })}
    </g>
  );
}
