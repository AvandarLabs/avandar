import { getMaterialTotalsFromInput } from "./materialBalanceHelpers";
import { ZoneTotal } from "./ZoneTotal";
import type { Input } from "./ComponentMaterialReturn.schema";
import type { MaterialBoard, MaterialZoneName } from "./materialBoardHelpers";
import type { MaterialType } from "./useMaterialType";
import type { ReactNode } from "react";
import { propLte } from "@avandar/utils";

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
        const shown = totals[zone].filter(propLte("cue", frame));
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
