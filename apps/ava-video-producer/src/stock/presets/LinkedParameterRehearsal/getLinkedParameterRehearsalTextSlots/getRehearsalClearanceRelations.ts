import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../LinkedParameterRehearsal.schema";

const PHASE_IDS = [
  "phaseLabels.baseline",
  "phaseLabels.trial",
  "phaseLabels.restored",
] as const;

function _getRulerIds(prefix: string): string[] {
  return [
    `${prefix}.label`,
    `${prefix}.min`,
    `${prefix}.max`,
    `${prefix}.unit`,
    `${prefix}.value`,
  ];
}

function _getVerticalBands(input: Readonly<Input>): string[][] {
  const outputBands = input.outputs.flatMap((_output, index) => {
    const rulerBand = _getRulerIds(`outputs.${index}`);
    return input.showRules
      ? [rulerBand, [`outputs.${index}.rule`]]
      : [rulerBand];
  });
  return [
    ["contextLabel"],
    [...PHASE_IDS],
    _getRulerIds("source"),
    ...outputBands,
  ];
}

function _getRowInternalRelations(
  prefix: string,
  above: readonly string[],
  below: readonly string[],
): StockTextNeighbors[] {
  const labelId = `${prefix}.label`;
  const minimumId = `${prefix}.min`;
  const maximumId = `${prefix}.max`;
  const unitId = `${prefix}.unit`;
  const valueId = `${prefix}.value`;
  return [
    {
      slotId: labelId,
      above,
      below,
      right: [minimumId, maximumId, unitId, valueId],
    },
    {
      slotId: minimumId,
      above,
      below,
      left: [labelId],
      right: [maximumId, unitId, valueId],
    },
    {
      slotId: maximumId,
      above,
      below,
      left: [labelId, minimumId],
      right: [unitId, valueId],
    },
    {
      slotId: unitId,
      above,
      below: [valueId, ...below],
      left: [labelId, minimumId, maximumId],
    },
    {
      slotId: valueId,
      above: [...above, unitId],
      below,
      left: [labelId, minimumId, maximumId],
    },
  ];
}

/**
 * Returns symmetric transitive vertical and horizontal clearance relations
 * across headers, rulers, and optional rule rows.
 */
export function getRehearsalClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const bands = _getVerticalBands(input);
  return bands.flatMap((band, bandIndex) => {
    const above = bands.slice(0, bandIndex).flat();
    const below = bands.slice(bandIndex + 1).flat();
    if (bandIndex === 0) {
      return [{ slotId: "contextLabel", below }];
    }
    if (bandIndex === 1) {
      return PHASE_IDS.map((slotId) => {
        return { slotId, above, below };
      });
    }
    if (band.length === 1) {
      return [{ slotId: band[0], above, below }];
    }
    const prefix = band[0].slice(0, -".label".length);
    return _getRowInternalRelations(prefix, above, below);
  });
}
