import { propEq } from "@avandar/utils";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SceneLabel } from "./SceneLabel";
import { SessionTotalValue } from "./SessionTotalValue";
import type { Input } from "./VaccinationSessionBalance.schema";
import type { ReactNode } from "react";

const OUTCOMES = ["administered", "remaining", "discarded"] as const;
type Props = { input: Input; frame: number };
/**
 * The conservation equation and unique-person count are separate quantities.
 */
export function SessionTotals({ input, frame }: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const unitCounts = OUTCOMES.map((outcome) => {
    return input.units.filter(propEq("outcome", outcome)).length;
  });
  return (
    <g opacity={motion.reveal(frame, 112)}>
      {input.showEquation ? (
        <g data-equation={unitCounts.join("+")}>
          <SceneLabel
            fit={{ slotId: "copy.unit", fieldPath: ["copy", "unit"] }}
            text={input.copy.unit}
            x={32}
            y={495}
            width={400}
          />
          <SessionTotalValue
            slotId="doseEquation"
            field="units"
            x={32}
            value={`${input.units.length} = ${unitCounts.join(" + ")}`}
          />
        </g>
      ) : undefined}
      {input.showPeopleTotal ? (
        <g data-people-total={input.recipients.length}>
          <SceneLabel
            fit={{ slotId: "copy.people", fieldPath: ["copy", "people"] }}
            text={input.copy.people}
            x={540}
            y={495}
            width={385}
          />
          <SessionTotalValue
            slotId="peopleTotal"
            field="recipients"
            x={540}
            value={input.recipients.length}
          />
        </g>
      ) : undefined}
    </g>
  );
}
