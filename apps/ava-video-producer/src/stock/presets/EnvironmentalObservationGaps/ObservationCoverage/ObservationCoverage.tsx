import { propEq, propNotEq } from "@avandar/utils";
import { useLabelStacks } from "../../../primitives/useLabelStacks/useLabelStacks";
import { ObservationArea } from "./ObservationArea";
import type { LabelStack } from "../../../primitives/useLabelStacks/getLabelStackRooms/getLabelStackRooms";
import type { Input } from "../EnvironmentalObservationGaps.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
  accent: string;
  patternId: string;
};
type Role = "observed" | "missing";

/** Two groups under the map: a sample, its name, an amount and the unit. */
const GROUP = { x: 32, step: 466, y: 426, bottom: 462 };
const WIDTHS = { name: 195, amount: 116, unit: 106 };
/** Multiplying decimal numbers leaves noise in the digits after these. */
const NUM_DIGITS = 12;

function _getAreasFromInput({
  cells,
  metric,
}: Readonly<Input>): Record<Role, number> {
  const numMissing = cells.filter(propEq("value", null)).length;
  const numObserved = cells.filter(propNotEq("value", null)).length;
  return {
    observed: numObserved * metric.cellAreaHa,
    missing: numMissing * metric.cellAreaHa,
  };
}

function _getTextFromArea(area: number): string {
  return String(Number(area.toPrecision(NUM_DIGITS)));
}

/** The name, the amount and the unit of one kind of area, side by side. */
function _getStacks({
  copy,
  role,
  area,
}: Readonly<{ copy: Input["copy"]; role: Role; area: number }>): LabelStack[] {
  const { y, bottom } = GROUP;
  return [
    { y, bottom, rows: [[copy[role]]], width: WIDTHS.name },
    { y, bottom, rows: [[_getTextFromArea(area)]], width: WIDTHS.amount },
    { y, bottom, rows: [[copy.areaUnit]], width: WIDTHS.unit },
  ];
}

/**
 * The key of the map and how much area each part of it covers. The areas count
 * whole cells and never a visit.
 */
export function ObservationCoverage({
  input,
  ...paint
}: Readonly<Props>): ReactNode {
  const { copy, showCoverageTotals } = input;
  const areas = _getAreasFromInput(input);
  const roles: Role[] = showCoverageTotals
    ? ["observed", "missing"]
    : ["missing"];
  const rooms = useLabelStacks(
    roles.flatMap((role) => {
      return _getStacks({ copy, role, area: areas[role] });
    }),
  ).flat();
  const data = {
    "data-coverage": true,
    "data-observed-area": areas.observed,
    "data-missing-area": areas.missing,
  };
  return (
    <g {...(showCoverageTotals ? data : {})}>
      {roles.map((role, index) => {
        const [name, amount, unit] = rooms.slice(3 * index);
        return (
          <ObservationArea
            key={role}
            {...{ ...paint, role, copy }}
            x={GROUP.x + index * GROUP.step}
            rooms={{ name, amount, unit }}
            amount={
              showCoverageTotals ? _getTextFromArea(areas[role]) : undefined
            }
          />
        );
      })}
    </g>
  );
}
