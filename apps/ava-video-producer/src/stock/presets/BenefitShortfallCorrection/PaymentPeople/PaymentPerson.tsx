import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { PersonGlyph } from "../../../primitives/PersonGlyph/PersonGlyph";
import type { Input } from "../BenefitShortfallCorrection.schema";
import type { ReactNode } from "react";

type Props = {
  role: keyof Input["people"];
  label: string;
  x: number;
  color: string;
};

const PERSON_Y = 88;
const NAME_SIZE = 14;
/** Where names end, clear of the marks in the key under them. */
const NAME_BOTTOM = 124;

/** Someone the payments are about, with their name beside them. */
export function PaymentPerson({
  role,
  label,
  x,
  color,
}: Readonly<Props>): ReactNode {
  return (
    <g>
      <PersonGlyph x={x} y={PERSON_Y} color={color} role={role} />
      <LabelInRoom
        text={label}
        x={x + 32}
        y={PERSON_Y - 4}
        width={330}
        fontSize={NAME_SIZE}
        maxLines={3}
        bottom={NAME_BOTTOM}
        fit={{ slotId: `people.${role}`, fieldPath: ["people", role] }}
      />
    </g>
  );
}
