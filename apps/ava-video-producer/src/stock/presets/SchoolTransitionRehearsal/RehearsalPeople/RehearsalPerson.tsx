import { PersonGlyph } from "../../../primitives/PersonGlyph/PersonGlyph";
import {
  PERSON_SCALE,
  PERSON_SIZE,
  SHOULDER_Y,
} from "../rehearsalLayout.constants";
import type { ComponentProps, ReactNode } from "react";

type Props = {
  who: "learner" | "companion";
  x: number;
  color: string;
  omittedArms: ComponentProps<typeof PersonGlyph>["omittedArms"];
};

/** One of the two people. Their heads are filled, so they stand out. */
export function RehearsalPerson({
  who,
  x,
  color,
  omittedArms,
}: Readonly<Props>): ReactNode {
  return (
    <g data-person={who}>
      <PersonGlyph
        x={x}
        y={SHOULDER_Y}
        size={PERSON_SIZE}
        {...{ color, omittedArms }}
      />
      <circle
        {...{ [`data-${who}`]: "" }}
        cx={x}
        cy={SHOULDER_Y - 14 * PERSON_SCALE}
        r={7 * PERSON_SCALE}
        fill={color}
      />
    </g>
  );
}
