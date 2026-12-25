import { PersonGlyph } from "../../primitives/PersonGlyph/PersonGlyph";
import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { RETURN_PLACES } from "./returnPlaces.constants";
import type { RoomyType } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { ReturnScene } from "./useReturnScene";
import type { ReactNode } from "react";

type Props = Pick<ReturnScene, "hand" | "teacherX"> & {
  name: string;
  type: RoomyType;
};

const { size, y } = RETURN_PLACES.teacher;
const NAME = { beside: 24, y: 344, width: 84, maxLines: 5, bottom: 396 };

/** The teacher with their name beside them, and a hand for the next task. */
export function ReturningTeacher({
  hand,
  name,
  teacherX,
  type,
}: Readonly<Props>): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const arm = `M${teacherX} ${y} L${hand.x} ${hand.y}`;
  return (
    <>
      <g data-teacher="true" transform={`translate(${teacherX} ${y})`}>
        <PersonGlyph
          x={0}
          y={0}
          {...{ size }}
          color={color.accentAlt}
          omittedArms="left"
        />
      </g>
      <g data-teacher-hand="true">
        <SteadyShape
          shape={{ kind: "path", d: arm }}
          profile={sketch.shape}
          stroke={color.accentAlt}
          strokeWidth={useCappedStroke("emphasis")}
          strokeLinecap="round"
        />
      </g>
      <circle
        data-teacher-palm
        cx={hand.x}
        cy={hand.y}
        r={3}
        fill={color.accentAlt}
      />
      <RoomyLabel
        {...{ ...NAME, type }}
        x={teacherX + NAME.beside}
        text={name}
        fit={{ slotId: "people.teacher", fieldPath: ["people", "teacher"] }}
      />
    </>
  );
}
