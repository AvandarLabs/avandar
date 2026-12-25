import { propEq } from "@avandar/utils";
import { getMaterialMovesFromInput } from "./getMaterialMovesFromInput";
import { MATERIAL_CUES } from "./materialCues.constants";
import type { Input } from "./ComponentMaterialReturn.schema";
import type { MaterialZoneName } from "./getMaterialBoardFromInput";
import type { MaterialDestination } from "./getMaterialItemsFromInput";
import type { MaterialMove } from "./getMaterialMovesFromInput";

/** The mass of each zone once everything is in its place. */
type MaterialBalance = Record<MaterialZoneName, number>;

/** What a zone holds from one frame on. */
type MaterialTotal = { cue: number; massKg: number };

/** Digits that are kept, so that sums carry no binary rounding noise. */
const NUM_DIGITS = 12;

/** A mass as it is written, for a part or for a sum of parts. */
export function getWrittenMass(massKg: number): number {
  return Number(massKg.toPrecision(NUM_DIGITS));
}

function _getSum(items: ReadonlyArray<{ massKg: number }>): number {
  return getWrittenMass(
    items.reduce((sum, { massKg }) => {
      return sum + massKg;
    }, 0),
  );
}

/** What the parts in one zone add up to after each of its contacts. */
function _getDestinationTotals({
  moves,
  zone,
}: Readonly<{
  moves: readonly MaterialMove[];
  zone: MaterialDestination;
}>): MaterialTotal[] {
  const landed = moves.filter(propEq("destination", zone));
  return landed.length === 0
    ? [{ cue: MATERIAL_CUES.close, massKg: 0 }]
    : landed.map(({ land }, index) => {
        return { cue: land, massKg: _getSum(landed.slice(0, index + 1)) };
      });
}

/**
 * Every total each zone shows, in the order they come. Both inputs are known
 * from the start. A destination counts a part when that part lands in it, and
 * one that stays empty has its zero when all parts are in place.
 */
export function getMaterialTotalsFromInput(
  input: Readonly<Input>,
): Record<MaterialZoneName, MaterialTotal[]> {
  const moves = getMaterialMovesFromInput(input);
  return {
    returned: [{ cue: 0, massKg: _getSum(input.parts) }],
    replacement: [{ cue: 0, massKg: _getSum(input.replacementInputs) }],
    assembled: _getDestinationTotals({ moves, zone: "assembled" }),
    recycle: _getDestinationTotals({ moves, zone: "recycle" }),
    residue: _getDestinationTotals({ moves, zone: "residue" }),
  };
}

/** Exact authored mass totals of both inputs and all three destinations. */
export function getMaterialBalanceFromInput(
  input: Readonly<Input>,
): MaterialBalance {
  const totals = getMaterialTotalsFromInput(input);
  const getLast = (zone: MaterialZoneName): number => {
    return totals[zone][totals[zone].length - 1].massKg;
  };
  return {
    returned: getLast("returned"),
    replacement: getLast("replacement"),
    assembled: getLast("assembled"),
    recycle: getLast("recycle"),
    residue: getLast("residue"),
  };
}
