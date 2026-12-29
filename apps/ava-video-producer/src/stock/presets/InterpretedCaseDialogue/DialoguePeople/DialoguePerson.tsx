import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { PersonGlyph } from "../../../primitives/PersonGlyph/PersonGlyph";
import { DIALOGUE_SEATS } from "./DialoguePeople.constants";
import { RaisedArms } from "./RaisedArms";
import type { ReactNode } from "react";

type Props = {
  person: keyof typeof DIALOGUE_SEATS;
  label: string;
  /** How far the arms are up, from 0 to 1. */
  raised: number;
  color: string;
};

const SIZE = 60;
/** Names end a little over the lower edge of the picture. */
const LABEL = { y: 554, width: 262, bottom: 597 };
const FONT_SIZE = 12;

/** One seated person over their name. The worker faces the participant. */
export function DialoguePerson({
  person,
  label,
  raised,
  color,
}: Readonly<Props>): ReactNode {
  const { x, y } = DIALOGUE_SEATS[person];
  const facing = person === "worker" ? -1 : 1;
  const gesturingArms = person === "interpreter" ? "both" : "right";
  return (
    <g>
      <g transform={`translate(${x} ${y}) scale(${facing} 1)`}>
        <PersonGlyph
          x={0}
          y={0}
          size={SIZE}
          posture="seated"
          color={color}
          omittedArms={raised === 0 ? undefined : gesturingArms}
        />
      </g>
      <RaisedArms {...{ person, raised, color }} />
      <LabelInRoom
        {...{ ...LABEL, x }}
        text={label}
        fontSize={FONT_SIZE}
        maxLines={3}
        anchor="middle"
        fit={{ slotId: `people.${person}`, fieldPath: ["people", person] }}
      />
    </g>
  );
}
