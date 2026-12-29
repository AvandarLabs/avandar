import { propEq } from "@avandar/utils";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SessionTotal } from "./SessionTotal";
import type { Input } from "./VaccinationSessionBalance.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number; totalsAt: number };

const OUTCOMES = ["administered", "remaining", "discarded"] as const;
const EQUATION_X = 32;
const PEOPLE_X = 596;
const ROW_RIGHT = 942;
const TOTALS_GAP = 10;

/** Room for an equation: its digits, then its three signs and spacing. */
function _getEquationRoom(equation: string): number {
  return 18 * (equation.match(/\d/g) ?? []).length + 112;
}

/**
 * The conservation equation and the number of distinct people, kept apart
 * because one person may receive several units. `VaccinationSessionBalance`
 * draws both, and nothing here is painted before `totalsAt`.
 */
export function SessionTotals({
  input,
  frame,
  totalsAt,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const unitCounts = OUTCOMES.map((outcome) => {
    return input.units.filter(propEq("outcome", outcome)).length;
  });
  const equation = `${input.units.length} = ${unitCounts.join(" + ")}`;
  return (
    // A ramp is still 0 on its own cue, so cue one frame ahead of the first
    // painted frame.
    <g opacity={motion.reveal(frame, totalsAt - 1)}>
      {input.showEquation ? (
        <g data-equation={unitCounts.join("+")}>
          <SessionTotal
            slotId="doseEquation"
            field="units"
            x={EQUATION_X}
            value={equation}
            copyField="unit"
            caption={input.copy.unit}
            valueRoom={_getEquationRoom(equation)}
            right={input.showPeopleTotal ? PEOPLE_X - TOTALS_GAP : ROW_RIGHT}
          />
        </g>
      ) : undefined}
      {input.showPeopleTotal ? (
        <g data-people-total={input.recipients.length}>
          <SessionTotal
            slotId="peopleTotal"
            field="recipients"
            x={PEOPLE_X}
            value={input.recipients.length}
            copyField="people"
            caption={input.copy.people}
            valueRoom={30}
            right={ROW_RIGHT}
          />
        </g>
      ) : undefined}
    </g>
  );
}
